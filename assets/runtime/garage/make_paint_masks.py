"""Conservative color-key masks for actual authored livery charts, not generic tint.
Masks cover continuous major base-coat regions; protected graphics, lights and dark
trim remain the source. Use only atlasPaintMaterials and no wheel/optics material.
"""
import json,sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label,binary_erosion,distance_transform_edt
D=Path(__file__).parent;A=Path(sys.argv[1])/'dist/assets';m=json.loads((D/'manifest.json').read_text())
for v in m['vehicles']:
 k=v['id']
 if k not in ('subaru','audi','toyota','hyundai','bmw'):continue
 a=np.array(Image.open(A/v['sourceTexture']).convert('RGBA'));r,g,b=a[:,:,:3].astype(float).transpose(2,0,1);h,w=r.shape
 y,x=np.mgrid[:h,:w];u=x/w;t=y/h;bright=np.minimum(np.minimum(r,g),b);sat=np.maximum(np.maximum(r,g),b)-bright
 # Deliberate chart-specific base colors observed in actual original atlas;
 # preserve red/black graphics, logos, metallic, and car-specific trim.
 if k=='subaru':
  core=(b>65)&(b-r>24)&(g-r>10)&(u>.00390625)&(u<.25390625)&(t>.00390625)&(t<.25390625)
 elif k=='audi':
  core=(bright>218)&(sat<22)&(t>.045)&(t<.985)
 elif k=='bmw':
  core=(bright>185)&(sat<18)&((u>.505)|(t>.505))
 elif k=='toyota':
  core=(bright>155)&(sat<20)&(u>.055)&(u<.97)&(t>.04)&(t<.73)
 else:
  core=(b>95)&(g>85)&(b-r>16)&(g-r>8)&(b-g<48)&(u>.20)&(t>.005)&(t<.995)
 core&=a[:,:,3]>245
 labels,n=label(core)
 counts=np.bincount(labels.ravel())
 threshold={'subaru':1000,'audi':1800,'toyota':1600,'hyundai':1000,'bmw':1000}[k]
 valid=counts>threshold;valid[0]=False;selected=valid[labels]
 # Erode one source texel to protect antialiased decal boundaries; soft 1 texel transition.
 eroded=binary_erosion(selected,iterations=1)
 out=np.clip(distance_transform_edt(eroded)/2.,0.,1.)
 # Gray channel stored exact, alpha full. UV raw authored repeats, same UV as original atlas.
 filename=k+'-paint-mask.png';Image.fromarray(np.rint(out*255).astype('uint8')).save(D/filename,optimize=True)
 v['paintMask']=filename;v['paintMaskCoverage']=float((out>.5).mean());v['paintMaskMethod']='Chart-specific base coat color segmentation; only dominant connected regions; excludes fine isolated white/blue logos and antialiased border. Approximate conservative customization; original decals remain in texture.'
 print(k,v['paintMaskCoverage'],(D/filename).stat().st_size)
(D/'manifest.json').write_text(json.dumps(m,indent=2)+'\n')
