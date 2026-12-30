#!/usr/bin/env python3
"""Deterministic *derived*, not captured, normal/noise/roughness relief.
Existing CC0 diffuse scans stay byte-identical. Seamless multiscale height and
noise are baked offline, packed RG=tangent-space XY, B=noise, A=roughness.
The image-to-height estimate deliberately rejects broad source illumination.
Regenerate with python tools/bake-ground-relief-v37.py (numpy + Pillow).
"""
from pathlib import Path
import hashlib,json
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]/'assets/pbr'
TARGET=ROOT/'ground-v31'
N=256
SOURCES={
'rock':('cliff-stone-original.jpg',.77,.67),
'meadow':('meadow-original.jpg',.84,.49),
'shore':('shore-sand-original.jpg',.90,.38),
'grass':('ground-v31/grass.jpg',.83,.50),
'field-soil':('ground-v31/field-soil.jpg',.87,.61),
'forest-moss':('ground-v31/forest-moss.jpg',.86,.52),
'leaf-litter':('ground-v31/leaf-litter.jpg',.83,.65),
'coastal-sand':('ground-v31/coastal-sand.jpg',.91,.38),
'rocky-dirt':('ground-v31/rocky-dirt.jpg',.86,.73),
'snow':('ground-v31/snow.jpg',.79,.32),
'pavers':('ground-v31/pavers.jpg',.73,.57),
'plaster':('ground-v31/plaster.jpg',.78,.34),
'roof':('ground-v31/roof.jpg',.68,.53),
}
def blur(a,sigma):
 f=np.fft.fftfreq(N);k=np.exp(-2*np.pi**2*sigma**2*(f[:,None]**2+f[None,:]**2))
 return np.fft.ifft2(np.fft.fft2(a)*k).real
def robust(a,q=94):
 a=a-np.median(a);return np.clip(a/max(1e-6,np.percentile(np.abs(a),q)),-1,1)
def periodic_noise(rng,cells):
 # Bilinear smoothstep interpolation on a periodic lattice, no seams or repeats
 # internal to one tile. Frequencies are intentionally non-harmonic.
 g=rng.uniform(-1,1,(cells,cells));t=np.arange(N)*cells/N
 i=t.astype(int);u=t-i;u=u*u*(3-2*u);n=(i+1)%cells
 return ((1-u[:,None])*(g[i[:,None],i[None,:]]*(1-u[None,:])+g[i[:,None],n[None,:]]*u[None,:])+
   u[:,None]*(g[n[:,None],i[None,:]]*(1-u[None,:])+g[n[:,None],n[None,:]]*u[None,:]))
def bake(name,path,roughness,strength):
 rng=np.random.default_rng(int.from_bytes(hashlib.sha256(name.encode()).digest()[:8],'little'))
 rgb=np.asarray(Image.open(ROOT/path).convert('RGB').resize((N,N),Image.Resampling.LANCZOS),np.float64)/255
 lum=(rgb**2.2)@np.array([.21,.72,.07])
 # Reject baked large-scale brightness; local gradients carry surface relief.
 hi=robust(blur(lum,.6)-blur(lum,3.8));mid=robust(blur(lum,2.1)-blur(lum,12.0))
 macro=robust(sum(periodic_noise(rng,k)*w for k,w in [(3,.46),(7,.27),(15,.17),(31,.08),(63,.02)]))
 micro=robust(.60*periodic_noise(rng,37)+.40*periodic_noise(rng,93))
 height=.46*hi+.22*mid+.14*macro+.18*micro
 dx=(np.roll(height,-1,axis=1)-np.roll(height,1,axis=1))*.5
 dy=(np.roll(height,-1,axis=0)-np.roll(height,1,axis=0))*.5
 s=strength/max(.02,np.percentile(np.hypot(dx,dy),96))
 nx=-dx*s;ny=dy*s
 norm=np.sqrt(1+nx*nx+ny*ny)
 n=np.stack([nx/norm*.5+.5,ny/norm*.5+.5,(macro*.5+.5),np.clip(roughness+.08*macro+.07*hi,.25,.98)],axis=2)
 packed=np.round(np.clip(n,0,1)*255).astype(np.uint8)
 dest=TARGET/(name+'-relief.png');Image.fromarray(packed,'RGBA').save(dest,optimize=True)
 return {'filename':dest.name,'source':path,'source_sha256':hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),'derived_sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'channels':'RG tangent-space normal XY (GL convention), B deterministic seamless multiscale noise, A derived roughness','license':'CC0-1.0; synthetic derivative of existing CC0 color scan','size':[N,N],'normal_strength':strength,'roughness_base':roughness}
if __name__=='__main__':
 data=[bake(name,*args) for name,args in SOURCES.items()]
 (TARGET/'relief-v37-sources.json').write_text(json.dumps(data,indent=2)+'\n')
 print('Baked',len(data),'packed relief maps;',sum((TARGET/q['filename']).stat().st_size for q in data),'bytes')
