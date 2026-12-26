"""Encode actual bathymetry from terrain raycasts in the original ocean COLOR_0.
No shoreline mesh or layout change. Runtime decodes depth in the water shader.
Usage: blender -b -t 4 -P tools/bake_ocean_depth.py
"""
from pathlib import Path
import struct,json
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parents[1]/'assets'/'runtime'
def read(file):
 raw=bytearray((root/file).read_bytes());n=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+n]);base=n+28
 def acc(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']];w={'SCALAR':1,'VEC3':3}[a['type']]
  return np.ndarray((a['count'],w),dtype=dt,buffer=raw,offset=base+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',w*np.dtype(dt).itemsize),np.dtype(dt).itemsize))
 return raw,j,acc
_,course,acc=read('hero-course.glb');m=next(m for m in course['meshes'] if 'coastal terrain' in m['name']);p=m['primitives'][0];ps=acc(p['attributes']['POSITION']);idx=acc(p['indices']).reshape(-1,3);tree=BVHTree.FromPolygons(ps.tolist(),idx.tolist(),all_triangles=True)
raw,ocean,acc=read('hero-ocean.glb');p=ocean['meshes'][0]['primitives'][0];ps=acc(p['attributes']['POSITION']);rgb=acc(p['attributes']['COLOR_0']);depth=[]
for x,y,z in ps:
 hit,_,_,dist=tree.ray_cast(Vector((x,100,z)),Vector((0,-1,0)),130)
 d=20 if hit is None else max(0,y-hit.y)
 depth.append(min(1,d/4.0))
rgb[:,:]=np.asarray(depth)[:,None]
out=root/'hero-ocean-depth.glb';out.write_bytes(raw)
print('BATHYMETRY',len(depth),'shallow',sum(x<.35 for x in depth),'deep',sum(x>.99 for x in depth),flush=True)
