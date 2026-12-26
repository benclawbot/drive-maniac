"""Lower authored floating crags onto the actual terrain. Preserves source GLB and its geometry."""
import struct,json
from pathlib import Path
import numpy as np
from mathutils import Vector,Quaternion
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parents[1]/'assets'/'runtime'
def read(file):
 raw=(root/file).read_bytes();n=struct.unpack_from('<I',raw,12)[0];d=json.loads(raw[20:20+n]);b=n+28
 def acc(i):
  a=d['accessors'][i];v=d['bufferViews'][a['bufferView']];dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']];w={'SCALAR':1,'VEC3':3}[a['type']]
  return np.ndarray((a['count'],w),dtype=dt,buffer=raw,offset=b+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',w*np.dtype(dt).itemsize),np.dtype(dt).itemsize))
 return raw,d,acc,b
_,d,acc,_=read('hero-course.glb');p=next(m for m in d['meshes'] if 'coastal terrain' in m['name'])['primitives'][0];tree=BVHTree.FromPolygons(acc(p['attributes']['POSITION']).tolist(),acc(p['indices']).reshape(-1,3).tolist(),all_triangles=True)
raw,d,acc,b=read('hero-props.glb');num=0;maxfix=0
for n in d['nodes']:
 if not n.get('name','').startswith(('Linked cliff outcrop','Submerged shore pebble','Real shallow beach stones')) or 'translation' not in n or 'mesh' not in n:continue
 x,y,z=n['translation'];q=n.get('rotation',[0,0,0,1]);rot=Quaternion((q[3],*q[:3]));scale=n.get('scale',[1,1,1]);ys=[]
 for p in d['meshes'][n['mesh']]['primitives']:
  ps=acc(p['attributes']['POSITION']);ys.extend((rot@Vector(tuple(v[k]*scale[k] for k in range(3)))).y for v in ps)
 hit,_,_,_=tree.ray_cast(Vector((x,100,z)),Vector((0,-1,0)),130)
 if hit is None:continue
 base=y+min(ys);diff=base-hit.y
 if diff>.12:
  fix=diff+.09;n['translation'][1]-=fix;num+=1;maxfix=max(maxfix,fix)
j=json.dumps(d,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
binchunk=raw[b-8:];body=struct.pack('<I4s',len(j),b'JSON')+j+binchunk
out=struct.pack('<4sII',b'glTF',2,12+len(body))+body
(root/'hero-props-grounded.glb').write_bytes(out);print('Grounded',num,'max correction',maxfix,flush=True)
