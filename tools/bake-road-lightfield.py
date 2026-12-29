"""Offline route-space sky occlusion and sunlight penumbra from actual course geometry.
The source GLB remains immutable. Run: blender -b -t 4 -P tools/bake-road-lightfield.py
RGB PNG: sky visibility, soft sunlight visibility, reserved (255). No runtime rays.
"""
from pathlib import Path
import json, struct, zlib, binascii, math, hashlib
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1]
WIDTH,HEIGHT=1024,32
track=json.loads((ROOT/'assets/hero/hero-route.json').read_text())
s=np.asarray(track['road'],float)[:,[0,2,1]];s[:,2]*=-1
nx=np.asarray(track['normal'],float)[:,[0,1]];nx[:,1]*=-1
bank=np.array(track['bank'],float);N=len(s);half=track['width']*.5
seed_i=np.arange(-101,102)%N;seed_j=(seed_i+1)%N
aa=s[seed_i][:,[0,2]];bb=s[seed_j][:,[0,2]];ab=bb-aa;den=np.sum(ab*ab,axis=1)
def elevation(p):
 p%=N
 if 13<=p<=79:return 1.55*(1-(p-13)/(79-13))**2
 if 960<=p<=994:
  t=(p-960)/(994-960);e=.23;k=2.1/(1-e*.5)
  return k*(t*t/(2*e) if t<e else t-e*.5)
 return 0
def ramp_section(p):return 13<=p<=79 or 960<=p<=994
def gap(p):return p>994 or p<13
def pose(p,lat):
 i=math.floor(p);u=p-i;i%=N;j=(i+1)%N;a=s[i]*(1-u)+s[j]*u;n=nx[i]*(1-u)+nx[j]*u;n/=np.linalg.norm(n)
 b=bank[i]*(1-u)+bank[j]*u;a[[0,2]]+=n*lat;a[1]+=b*lat+elevation(p)
 return Vector(a)
def cutmask(points,name):
 # Same altitude and branch test as runtime cutStuntGap, not flat XZ baking.
 q=points[:,[0,2]]
 d=q[:,None,:]-aa[None,:,:];u=np.clip(np.sum(d*ab[None,:,:],axis=2)/den[None,:],0,1)
 projected=aa[None,:,:]+u[:,:,None]*ab[None,:,:]
 delta=q[:,None,:]-projected;score=np.sum(delta*delta,axis=2);best=score.argmin(axis=1)
 r=np.arange(len(q));j=seed_i[best];k=seed_j[best];v=u[r,best]
 normal=nx[j]*(1-v[:,None])+nx[k]*v[:,None];normal/=np.linalg.norm(normal,axis=1)[:,None]
 lat=np.sum(delta[r,best]*normal,axis=1)
 center=s[j,1]*(1-v)+s[k,1]*v+lat*(bank[j]*(1-v)+bank[k]*v)
 p=(j+v)%N
 upper=(np.sqrt(score[r,best])<half+1.5)&(np.abs(points[:,1]-center)<2.4)
 replace=(p>=960)|(p<=79)
 return upper&(((p>994)|(p<13))|(replace&('scanned asphalt' in name.lower() or 'rounded graphite impact' in name.lower())))
raw=(ROOT/'assets/runtime/hero-course-ao.glb').read_bytes();jn=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+jn]);base=28+jn
def acc(i):
 a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']]
 dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]);w={'SCALAR':1,'VEC3':3}[a['type']]
 return np.ndarray((a['count'],w),dtype=dt,buffer=raw,offset=base+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',w*dt.itemsize),dt.itemsize))
def transform(n):
 if 'matrix' in n:return Matrix(np.array(n['matrix']).reshape((4,4),order='F').tolist())
 r=n.get('rotation',[0,0,0,1]);return Matrix.Translation(n.get('translation',[0,0,0]))@Quaternion((r[3],*r[:3])).to_matrix().to_4x4()@Matrix.Diagonal((*n.get('scale',[1,1,1]),1))
verts=[];faces=[];removed=0
def visit(i,parent):
 global removed
 n=doc['nodes'][i];m=parent@transform(n)
 if 'mesh' in n:
  mesh=doc['meshes'][n['mesh']]
  for p in mesh['primitives']:
   name=doc['materials'][p['material']]['name'].lower()
   if not any(tag in name for tag in ('terrain vertex','scanned asphalt','rounded graphite impact','cast grey slab')):continue
   ps=acc(p['attributes']['POSITION']);idx=acc(p['indices']).reshape(-1,3).astype(int)
   vv=np.asarray([m@Vector(x) for x in ps],float);tri=vv[idx].mean(axis=1)
   if 'terrain vertex' not in name:
    near=np.where((tri[:,1]>16)&(np.abs(tri[:,0])<36)&(np.abs(tri[:,2])<32))[0];mask=np.ones(len(idx),bool)
    for start in range(0,len(near),256):
     q=near[start:start+256];mask[q]=~cutmask(tri[q],name)
    removed+=int(np.count_nonzero(~mask));idx=idx[mask]
   off=len(verts);verts.extend(map(Vector,vv));faces.extend(tuple(map(int,f+off)) for f in idx)
 for j in n.get('children',[]):visit(j,m)
for i in doc['scenes'][doc.get('scene',0)]['nodes']:visit(i,Matrix.Identity(4))
# Replace upper receiver/span exactly at the production's ramp elevation.
# Actual road in the air gap is absent; do not bake a phantom shadow there.
for start,end in [(960,994),(13,79)]:
 off=len(verts)
 for i in range(start,end+1):
  for lat in [-half+.50,half-.50]:verts.append(pose(i,lat)+Vector((0,.025,0)))
 for i in range(end-start):
  k=off+2*i;faces.extend([(k,k+2,k+1),(k+1,k+2,k+3)])
bvh=BVHTree.FromPolygons(verts,faces,all_triangles=True)
sun=Vector((-80,46,39)).normalized();su=sun.cross(Vector((0,1,0))).normalized();sv=sun.cross(su).normalized()
def occlusion(point,n,t):
 # Cosine weighted hemisphere directions and distance-weighted ambient
 # loss. The medium-radius component catches actual overhead decks.
 b=n.cross(t).normalized();ao=0
 for k in range(20):
  h=math.sqrt((k+.5)/20);r=math.sqrt(1-h*h);phi=k*2.39996323
  d=(n*h+t*(r*math.cos(phi))+b*(r*math.sin(phi))).normalized()
  hit,_,_,distance=bvh.ray_cast(point,d,14.)
  if hit is not None:ao+=.35+.65*max(0,1-distance/14)**1.3
 sky=1.-.72*ao/20
 shadow=0.
 # Distributed sun disk yields a real penumbra from static terrain/deck.
 for k in range(9):
  r=.032*math.sqrt(k/8);phi=k*2.39996323;d=(sun+su*(r*math.cos(phi))+sv*(r*math.sin(phi))).normalized()
  hit,_,_,distance=bvh.ray_cast(point,d,95.)
  if hit is not None:shadow+=1
 return sky,1.-.82*shadow/9
pixels=np.full((HEIGHT,WIDTH,3),255,np.uint8)
for ix in range(WIDTH):
 progress=(ix+.5)/WIDTH*N
 if gap(progress):continue
 c=pose(progress,0);t=pose(progress+.1,0)-pose(progress-.1,0);t.normalize()
 for iy in range(HEIGHT):
  lateral=(.5-(iy+.5)/HEIGHT)*track['width'];p=pose(progress,lateral)
  across=pose(progress,lateral+.1)-pose(progress,lateral-.1);n=t.cross(across).normalized()
  if n.y<0:n=-n
  sky,light=occlusion(p+n*.075,n,t)
  pixels[iy,ix,:2]=[round(255*sky),round(255*light)]
# Gaussian-free direct sampled atlas and hardware mipmapping preserve joints.
def chunk(tag,data):return struct.pack('>I',len(data))+tag+data+struct.pack('>I',binascii.crc32(tag+data)&0xffffffff)
png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',WIDTH,HEIGHT,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(b'\x00'+row.tobytes() for row in pixels),9))+chunk(b'IEND',b'')
out=ROOT/'assets/pbr/road-lightfield-v24.png';out.write_bytes(png)
stats={'width':WIDTH,'height':HEIGHT,'static_triangles':len(faces),'removed_replaced_triangles':removed,'rays_per_texel':29,'sky_min':int(pixels[:,:,0].min()),'sky_mean':float(pixels[:,:,0].mean()),'sun_min':int(pixels[:,:,1].min()),'sun_mean':float(pixels[:,:,1].mean()),'shadow_texels':int(np.count_nonzero(pixels[:,:,1]<230)),'penumbra_texels':int(np.count_nonzero((pixels[:,:,1]>46)&(pixels[:,:,1]<255))),'sha256':hashlib.sha256(png).hexdigest(),'bytes':len(png)}
print('ROAD_LIGHTFIELD '+json.dumps(stats),flush=True)
