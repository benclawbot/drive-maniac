#!/usr/bin/env python3
"""Offline guarded three-process erosion of the actual V59 Cascade height mesh.
Only terrain POSITION and NORMAL accessor payloads change. All authored road,
water, props and vegetation footprints are masked. No runtime simulation."""
import json, struct, hashlib, sys
from pathlib import Path
import numpy as np
from scipy.interpolate import LinearNDInterpolator, RegularGridInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
ROOT=Path(__file__).resolve().parents[1]
A=ROOT/'assets/runtime'
source=Path(sys.argv[1]) if len(sys.argv)>1 else A/'hero-course-ao.glb'
output=Path(sys.argv[2]) if len(sys.argv)>2 else A/'hero-course-erosion-v60.glb'
class GLB:
 def __init__(self,path):
  self.raw=bytearray(Path(path).read_bytes());n=struct.unpack_from('<I',self.raw,12)[0];self.doc=json.loads(self.raw[20:20+n]);self.offset=28+n
 def acc(self,i):
  a=self.doc['accessors'][i];v=self.doc['bufferViews'][a['bufferView']];dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]);w={'SCALAR':1,'VEC3':3,'VEC4':4,'VEC2':2}[a['type']]
  return np.ndarray((a['count'],w),dtype=dt,buffer=self.raw,offset=self.offset+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',dt.itemsize*w),dt.itemsize))
 def vertices(self,node):
  if 'mesh' not in node:return np.zeros((0,3))
  ps=np.concatenate([self.acc(p['attributes']['POSITION']) for p in self.doc['meshes'][node['mesh']]['primitives']])
  if 'matrix' in node:
   m=np.array(node['matrix']).reshape(4,4,order='F');return ps@m[:3,:3].T+m[:3,3]
  return Rotation.from_quat(node.get('rotation',[0,0,0,1])).apply(ps*np.array(node.get('scale',[1,1,1])))+node.get('translation',[0,0,0])
 def save(self,path):
  j=json.dumps(self.doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
  binary=self.raw[self.offset-8:];body=struct.pack('<I4s',len(j),b'JSON')+j+binary
  Path(path).write_bytes(struct.pack('<4sII',b'glTF',2,len(body)+12)+body)
base=GLB(source);midx=next(i for i,m in enumerate(base.doc['meshes']) if m.get('name')=='Extended smooth coastal terrain')
p=base.doc['meshes'][midx]['primitives'][0];pos=base.acc(p['attributes']['POSITION']);norm=base.acc(p['attributes']['NORMAL']);old=pos.copy();oldnorm=norm.copy()
step=.55;x=np.arange(old[:,0].min(),old[:,0].max()+step,step);z=np.arange(old[:,2].min(),old[:,2].max()+step,step);X,Z=np.meshgrid(x,z);points=np.column_stack((X.ravel(),Z.ravel()))
interp=LinearNDInterpolator(old[:,[0,2]],old[:,1]);h=interp(points).reshape(X.shape);bad=~np.isfinite(h)
h[bad]=old[cKDTree(old[:,[0,2]]).query(points[bad.ravel()])[1],1]
guard=bad.copy()
def protect_cloud(points_xz,r):
 global guard
 if not len(points_xz):return
 dist=cKDTree(points_xz).query(points)[0].reshape(X.shape);guard|=dist<r
route=json.load(open(ROOT/'assets/hero/hero-route.json'));r=np.array(route['road']);road=r[:,[0,1]].copy();road[:,1]*=-1
protect_cloud(road,route['width']/2+3.2)
meta=json.load(open(A/'hero-scene.json'));trees=np.array([v['p'] for q in meta['trees'].values() for v in q])
protect_cloud(trees[:,[0,2]],1.35)
fall=np.array([p for path in meta['waterfall_paths'] for p in path]);protect_cloud(fall[:,[0,2]],3.5)
# Existing shoreline, river, pool, tracks, bridge props and terrain boundary.
guard|=h<1.2;guard[:3,:]=guard[-3:,:]=guard[:,:3]=guard[:,-3:]=True
for f in ['hero-props-grounded.glb','hero-water.glb']:
 src=GLB(A/f)
 for n in src.doc['nodes']:
  name=n.get('name','');ps=src.vertices(n)
  if not len(ps):continue
  if 'shoreline froth' in name.lower():continue # water-level guard already retains the entire coast
  # Whole meadow meshes contain independently placed tufts, not a single
  # foundation; protect individual vertices instead of their enormous AABB.
  if 'Dense grass groundcover' in name or 'Dense flowering meadow patches' in name:
   protect_cloud(ps[:,[0,2]],.85);continue
  lo=ps.min(0);hi=ps.max(0)
  guard|=(X>=lo[0]-1.)&(X<=hi[0]+1.)&(Z>=lo[2]-1.)&(Z<=hi[2]+1.)
# Extra course footings/landmarks not already covered by the road mask.
for n in base.doc['nodes']:
 if n.get('mesh')==midx:continue
 ps=base.vertices(n)
 if not len(ps):continue
 lo=ps.min(0);hi=ps.max(0)
 if (hi[0]-lo[0])*(hi[2]-lo[2])<250:
  guard|=(X>=lo[0]-.9)&(X<=hi[0]+.9)&(Z>=lo[2]-.9)&(Z<=hi[2]+.9)
dist=distance_transform_edt(~guard)*step;f=np.clip((dist-.9)/3.2,0,1);mask=f*f*(3-2*f)
H=h.copy();water=np.zeros_like(H);sed=np.zeros_like(H);moves=[(1,0),(-1,0),(0,1),(0,-1)]
def shift(a,dy,dx):
 s=np.roll(a,(dy,dx),axis=(0,1))
 if dy>0:s[:dy,:]=a[:1,:]
 if dy<0:s[dy:,:]=a[-1:,:]
 if dx>0:s[:,:dx]=a[:,:1]
 if dx<0:s[:,dx:]=a[:,-1:]
 return s
# Multiple-flow-direction shallow runoff, explicit mobile sediment transport.
for i in range(36):
 water+=.025
 slopes=np.stack([np.maximum((H+water-shift(H+water,dy,dx))/step,0) for dy,dx in moves])
 total=np.sum(slopes,axis=0);out=np.minimum(water*.62,total*.022)
 flux=slopes/(total+1e-8)*out
 capacity=.48*out*np.maximum(.02,slopes.max(0))
 erode=np.minimum(.035,np.maximum(capacity-sed,0)*.6);deposit=np.minimum(sed,np.maximum(sed-capacity,0)*.36)
 H+=deposit-erode;sed+=erode-deposit
 sf=sed[None,:,:]*flux/(water[None,:,:]+1e-8)
 for (dy,dx),wf,ds in zip(moves,flux,sf):
  water+=shift(wf,-dy,-dx)-wf;sed+=shift(ds,-dy,-dx)-ds
 water*=.91
water.fill(0);H+=sed
hyd=H.copy()
# Aeolian transfer of exposed loose sediment towards leeward cells.
for i in range(32):
 up=shift(H,0,1);down=shift(H,0,-1);exposed=np.clip((H-up)/.7+.35,0,1)
 q=(.009+.017*exposed)*np.clip(1-(down-H)/1.4,0,1)
 H+=shift(q,0,1)-q
wind=H.copy()
# Thermal talus: move mass only beyond repose threshold; capped per pair.
for i in range(28):
 dH=np.zeros_like(H)
 for dy,dx in moves:
  q=np.minimum(.04,np.maximum(H-shift(H,dy,dx)-step*.82,0)*.12)
  dH+=shift(q,-dy,-dx)-q
 H+=dH
raw=np.clip(gaussian_filter(H-h,.65),-.55,.55)*mask
raw[np.abs(raw)<.008]=0
# Mask ensures every guarded point, including the bilinear footprint, remains unchanged.
dY=RegularGridInterpolator((z,x),raw,bounds_error=False,fill_value=0)(old[:,[2,0]])
dY=np.round(dY*1000)/1000
dy,dX=np.gradient(raw,step);gx=RegularGridInterpolator((z,x),dX,bounds_error=False,fill_value=0)(old[:,[2,0]])
gz=RegularGridInterpolator((z,x),dy,bounds_error=False,fill_value=0)(old[:,[2,0]])
changed=np.abs(dY)>.0001
pos[changed,1]=old[changed,1]+dY[changed]
n=oldnorm.astype(float);n[changed,0]-=n[changed,1]*gx[changed];n[changed,2]-=n[changed,1]*gz[changed]
norm[changed]=(n[changed]/np.linalg.norm(n[changed],axis=1)[:,None]).astype(np.float32)
ac=base.doc['accessors'][p['attributes']['POSITION']];ac['min']=pos.min(0).tolist();ac['max']=pos.max(0).tolist()
# Exact critical contacts sampled from actual original terrain point coordinates.
for key,pts,r in [('road',road,route['width']/2+2.0),('trees',trees[:,[0,2]],.5),('waterfall',fall[:,[0,2]],1.5)]:
 within=cKDTree(pts).query(old[:,[0,2]])[0]<r;assert not np.any(changed&within),key
assert not np.any(changed&(old[:,1]<1.05))
protectedVertices=RegularGridInterpolator((z,x),guard.astype(float),method='nearest',bounds_error=False,fill_value=1)(old[:,[2,0]])>.5
assert not np.any(changed&protectedVertices),'protected footprint displacement'
base.save(output)
post=GLB(output);orig=GLB(source)
for i,a in enumerate(orig.doc['accessors']):
 if i not in (p['attributes']['POSITION'],p['attributes']['NORMAL']):
  assert np.array_equal(orig.acc(i),post.acc(i)),('changed unrelated accessor',i)
report={'sourceSHA256':hashlib.sha256(source.read_bytes()).hexdigest(),'outputSHA256':hashlib.sha256(output.read_bytes()).hexdigest(),'meshVertices':len(old),'changedVertices':int(changed.sum()),'gridShape':list(H.shape),'gridSpacing':step,'hydraulicPasses':36,'windPasses':32,'thermalPasses':28,'maxAbsDisplacement':float(np.max(abs(dY))),'rmsDisplacement':float(np.sqrt(np.mean(dY*dY))),'protectedGrid':int(guard.sum()),'protectedVerticesExact':int(protectedVertices.sum()),'roadTreeCoastAndWaterfallContactsExact':True,'untouchedOtherAccessors':len(orig.doc['accessors'])-2,'output':output.name}
print(json.dumps(report,indent=2));assert changed.sum()>100
