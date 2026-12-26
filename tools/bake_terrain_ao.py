"""Bake diffuse ambient occlusion into the existing terrain COLOR_0 in glTF Y-up.
No geometry, road layout, or original GLB is rewritten. Blender BVH ray casting.
Usage: blender -b -t 4 -P tools/bake_terrain_ao.py
"""
import json,struct,math,random
from pathlib import Path
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parents[1]/'assets'/'runtime'
source=root/'hero-course.glb'
raw=bytearray(source.read_bytes());jn=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+jn]);base=20+jn+8
def acc(i):
 a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']]
 dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
 width={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
 return np.ndarray((a['count'],width),dtype=dtype,buffer=raw,offset=base+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',width*np.dtype(dtype).itemsize),np.dtype(dtype).itemsize))
def transform(n):
 if 'matrix' in n:return Matrix(np.array(n['matrix']).reshape((4,4),order='F').tolist())
 r=n.get('rotation',[0,0,0,1]);return Matrix.Translation(n.get('translation',[0,0,0]))@Quaternion((r[3],*r[:3])).to_matrix().to_4x4()@Matrix.Diagonal((*n.get('scale',[1,1,1]),1))
verts=[];faces=[];target=None
def visit(i,parent):
 global target
 n=doc['nodes'][i];m=parent@transform(n)
 if 'mesh' in n:
  mesh=doc['meshes'][n['mesh']]
  if not any(x in mesh['name'].lower() for x in ['drift','checkered','warning','curbs']):
   for p in mesh['primitives']:
    a=p['attributes'];ps=acc(a['POSITION']);off=len(verts);vv=[m@Vector(x) for x in ps];verts.extend(vv)
    faces.extend(tuple(int(k)+off for k in f) for f in acc(p['indices']).reshape(-1,3))
    if 'terrain' in mesh['name'].lower() and 'COLOR_0' in a:target=(vv,[m.to_3x3()@Vector(x) for x in acc(a['NORMAL'])],acc(a['COLOR_0']))
 for j in n.get('children',[]):visit(j,m)
for i in doc['scenes'][doc.get('scene',0)]['nodes']:visit(i,Matrix.Identity(4))
assert target
bvh=BVHTree.FromPolygons(verts,faces,all_triangles=True)
ps,ns,col=target;factors=[]
for p,n in zip(ps,ns):
 n.normalize();t=n.cross(Vector((0,0,1)))
 if t.length<.001:t=n.cross(Vector((1,0,0)))
 t.normalize();b=n.cross(t);occ=0
 for k in range(8):
  phi=k*2.39996323;h=.30+.60*((k+.5)/8);w=math.sqrt(1-h*h);d=n*h+t*(math.cos(phi)*w)+b*(math.sin(phi)*w)
  hit,_,_,dist=bvh.ray_cast(p+n*.035,d,5.0)
  if hit is not None:occ+=(1-dist/5)**1.35
 factors.append(1-.65*occ/8)
col[:,:3]*=np.asarray(factors)[:,None]
output=root/'hero-course-ao.glb';output.write_bytes(raw)
print('AO terrain vertices',len(ps),'min',min(factors),'mean',sum(factors)/len(factors), 'output',output,flush=True)
