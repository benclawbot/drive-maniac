import struct,json,numpy as np
from pathlib import Path
from scipy.spatial.transform import Rotation
def read(f):
 b=Path(f).read_bytes();n=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+n]);
 def A(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];w={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];dt={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]; return np.ndarray((a['count'],w),dtype=dt,buffer=b,offset=n+28+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',np.dtype(dt).itemsize*w),np.dtype(dt).itemsize))
 return j,A
j,A=read('assets/runtime/hero-course-ao.glb')
land=next(m for m in j['meshes'] if 'coastal terrain' in m['name']);pp=A(land['primitives'][0]['attributes']['POSITION']);xs=np.unique(pp[:,0]);zs=np.unique(pp[:,2]);heights=np.zeros((len(zs),len(xs)));heights[np.searchsorted(zs,pp[:,2]),np.searchsorted(xs,pp[:,0])]=pp[:,1]
def ht(x,z):
  q=(x-xs[0])/(xs[1]-xs[0]);v=(z-zs[0])/(zs[1]-zs[0]);i,j=q.astype(int),v.astype(int);a,b=q-i,v-j;return (1-b)*((1-a)*heights[j,i]+a*heights[j,i+1])+b*((1-a)*heights[j+1,i]+a*heights[j+1,i+1])
j,A=read('assets/runtime/crag-variants.glb');pg=[A(m['primitives'][0]['attributes']['POSITION']) for m in j['meshes']];j,A=read('assets/runtime/hero-props-grounded.glb');mp={};res=[]
for node in j['nodes']:
 if not 'mesh' in node:continue
 p=j['meshes'][node['mesh']]['primitives'][0]
 if not 'Weathered layered' in j['materials'][p['material']]['name']: continue
 name=node['name'];old=A(p['attributes']['POSITION'])
 if node['mesh'] not in mp:
  shape=pg[len(mp)%len(pg)];mp[node['mesh']]=(shape-shape.min(0))/(shape.max(0)-shape.min(0))*(old.max(0)-old.min(0))+old.min(0)
 if not name.startswith(('Linked cliff','Submerged','Real shallow beach')):continue
 q=mp[node['mesh']]*node.get('scale',[1]*3)
 q=Rotation.from_quat(node.get('rotation',[0,0,0,1])).apply(q)+node.get('translation',[0]*3);x,y,z=q.T
 res.append((name,np.min(y-ht(x,z)),np.median(y-ht(x,z))))
print('Audited',len(res),'float >6cm',sum(lo>.06 for name,lo,_ in res),'float >15cm',sum(lo>.15 for name,lo,_ in res),'worst',sorted(res,key=lambda r:r[1],reverse=True)[:7])
