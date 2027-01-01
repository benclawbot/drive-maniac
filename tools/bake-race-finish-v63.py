"""Pack measured CC0 scan albedo detail, tangent normal and roughness into one texture.
No generated noise. Remove coarse shape/ribs from the metal scan before applying it to smooth structural steel.
"""
from pathlib import Path
import numpy as np, json, hashlib
from PIL import Image,ImageFilter
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'generated/pbr/race-finish-v63';OUT.mkdir(parents=True,exist_ok=True)
ASSET=ROOT/'assets/pbr'
sets={
'aggregate':('asphalt_track_diff_2k.jpg','asphalt_track_nor_gl_2k.jpg','asphalt_track_rough_2k.jpg','https://polyhaven.com/a/asphalt_track',False),
'metal':('detail-v32/metal-diff.jpg','detail-v32/metal-normal.jpg','detail-v32/metal-arm.jpg','https://polyhaven.com/a/corrugated_iron_04',True),
'wood':('detail-v32/wood-diff.jpg','detail-v32/wood-normal.jpg','detail-v32/wood-arm.jpg','https://polyhaven.com/a/wood_planks',False),
}
def load(file):
 return Image.open(ASSET/file).convert('RGB').resize((512,512),Image.Resampling.LANCZOS)
def arr(im):return np.asarray(im,dtype=np.float32)/255
def blur_wrap(a,sigma):
 # Periodic low-pass, prevents seam introduced by filter.
 pad=int(sigma*4);b=np.pad(a,((pad,pad),(pad,pad)),'wrap')
 b=np.asarray(Image.fromarray(np.uint8(np.clip(b,0,1)*255)).filter(ImageFilter.GaussianBlur(sigma)),dtype=np.float32)/255
 return b[pad:-pad,pad:-pad]
records=[]
for key,(df,nm,rough,src,remove_ribs) in sets.items():
 diffuse=arr(load(df));norm=arr(load(nm));r=arr(load(rough))[:,:,1]
 # sRGB -> linear and normalized luminance relative to base surface color.
 lin=np.where(diffuse<.04045,diffuse/12.92,((diffuse+.055)/1.055)**2.4)
 luminance=lin@np.array([.2126,.7152,.0722])
 if remove_ribs:
  xy=np.stack([norm[:,:,c]-blur_wrap(norm[:,:,c],5) for c in [0,1]],axis=-1)
  xy-=np.median(xy,axis=0,keepdims=True)
  xy=np.clip(.5+xy*.86,0,1)
  lum=luminance-blur_wrap(luminance,7);lum-=np.median(lum,axis=0,keepdims=True);lum=np.clip(.5+lum*2.2,0,1)
  r=r-blur_wrap(r,7);r-=np.median(r,axis=0,keepdims=True);r=np.clip(.5+r,0,1)
 else:
  xy=norm[:,:,:2]
  if key=='aggregate':xy=np.clip(.5+(xy-.5)*2.1,0,1)
  dl=luminance-np.median(luminance)
  lum=np.clip(.5+dl*(.20/max(.006,np.percentile(np.abs(dl),95))),0,1)
  dr=r-np.median(r);r=np.clip(.5+dr*(.16/max(.022,np.percentile(np.abs(dr),95))),0,1)
 pack=np.uint8(np.clip(np.dstack([xy,lum,r]),0,1)*255+.5)
 path=OUT/(key+'.png');Image.fromarray(pack,'RGBA').save(path,optimize=True)
 row={'file':path.name,'source':src,'license':'CC0-1.0','inputs':[df,nm,rough],'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'dimensions':[512,512],'channels':'R/G scan GL tangent normal XY (aggregate contrast calibration); B normalized linear albedo; A mean-centred scan roughness'+(' (high-pass microdetail only, corrugation removed)' if remove_ribs else ''),'bytes':path.stat().st_size}
 records.append(row);print(row)
(OUT/'sources.json').write_text(json.dumps(records,indent=2)+'\n')
