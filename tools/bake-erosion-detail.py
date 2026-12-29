#!/usr/bin/env python3
"""Bake directional terrain runoff / sediment shading from the real exported mesh.
No mesh, road, coastline, collision or vegetation edit. Run with numpy/scipy/Pillow.
"""
import hashlib, json, struct
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.interpolate import griddata
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
ROOT=Path(__file__).resolve().parents[1]
SIZE=256
# Same metre bounds are documented in land-material.js. Leave space beyond coast.
MINX,MAXX,MINZ,MAXZ=-84,86,-64,67
raw=(ROOT/'assets/runtime/hero-course-ao.glb').read_bytes()
jlen=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+jlen]);base=28+jlen
p=next(p for m in g['meshes'] for p in m['primitives'] if 'Hero terrain vertex color' in g['materials'][p['material']]['name'])
a=g['accessors'][p['attributes']['POSITION']];v=g['bufferViews'][a['bufferView']]
pos=np.ndarray((a['count'],3),dtype='<f4',buffer=raw,offset=base+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',12),4))
x=MINX+(np.arange(SIZE)+.5)*(MAXX-MINX)/SIZE
z=MINZ+(np.arange(SIZE)+.5)*(MAXZ-MINZ)/SIZE
xx,zz=np.meshgrid(x,z)
height=griddata(pos[:,[0,2]],pos[:,1],(xx,zz),method='linear',fill_value=-4.)
h=gaussian_filter(height,0.7)
# Route all runoff to lower neighbouring cells. Weight shared downhill routes
# by slope rather than carving synthetic horizontal bands; high-to-low order
# yields coherent valleys and drainage from the actual terrain.
dr=np.array([-1,-1,-1,0,0,1,1,1]);dc=np.array([-1,0,1,-1,1,-1,0,1])
steps=np.hypot(dr*(MAXZ-MINZ)/SIZE,dc*(MAXX-MINX)/SIZE)
flow=np.ones_like(h);carry=np.zeros_like(h);sed=np.zeros_like(h);shear=np.zeros_like(h)
for index in np.argsort(h.ravel())[::-1]:
 r,c=divmod(int(index),SIZE)
 if not 0<r<SIZE-1 or not 0<c<SIZE-1:continue
 rr,cc=r+dr,c+dc
 grades=np.maximum(0,(h[r,c]-h[rr,cc])/steps)
 if grades.sum()<1e-8:
  sed[r,c]+=carry[r,c];continue
 w=grades**1.75;w/=w.sum()
 slope=float(np.dot(w,grades))
 # Local transport capacity grows with discharge and steepness; excess
 # material settles onto flatter ground. Diagnostic only: height is unchanged.
 capacity=.52*np.sqrt(flow[r,c])*slope
 available=carry[r,c]+.17*capacity
 deposit=max(0.,available-capacity)
 transport=max(0.,available-deposit)
 sed[r,c]+=deposit
 shear[r,c]=slope*np.log1p(flow[r,c])
 flow[rr,cc]+=flow[r,c]*w
 carry[rr,cc]+=transport*w
def smooth(a,b,t):
 k=np.clip((t-a)/(b-a),0,1);return k*k*(3-2*k)
track=json.loads((ROOT/'assets/hero/hero-route.json').read_text())
trackxz=np.array(track['road'])[:,[0,1]];trackxz[:,1]*=-1
distance=cKDTree(trackxz).query(np.column_stack((xx.ravel(),zz.ravel())))[0].reshape(h.shape)
protect=smooth(track['width']/2+.35,track['width']/2+3.2,distance)*smooth(.65,2.6,h)
# No channels on flat plateau/submerged surfaces. Soften raster to avoid
# hard texel edges, retaining uneven deposited strata around downhill feet.
water=gaussian_filter(np.log1p(flow),.48)
channel=smooth(.80,3.65,gaussian_filter(shear,.48))*smooth(1.28,3.4,water)
dep=smooth(.05,.72,gaussian_filter(np.log1p(sed),.75))
mask=np.clip(protect,0,1)
safe=distance<=track['width']/2+.35
assert np.all(mask[safe]==0)
assert np.all(mask[h<=.65]==0)
tex=np.uint8(np.rint(255*np.clip(np.stack((channel*mask,dep*mask,mask),axis=-1),0,1)))
out=ROOT/'assets/pbr/erosion-detail-v22.png'
Image.fromarray(tex,'RGB').save(out,optimize=True)
print(json.dumps({'size':SIZE,'bounds':[MINX,MINZ,MAXX,MAXZ],'terrain_vertices':len(pos),'protected_road_texels':int(safe.sum()),'active_channel_texels':int(np.count_nonzero(tex[:,:,0])),'active_deposition_texels':int(np.count_nonzero(tex[:,:,1])),'sha256':hashlib.sha256(out.read_bytes()).hexdigest()}))
