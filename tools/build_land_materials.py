"""Generate deterministic seamless painted natural-material tiles (original work).
No source imagery or external assets. RGB is sRGB; alpha not used.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import zoom, gaussian_filter
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'assets'/'pbr';N=512;rng=np.random.default_rng(90427)
def n(k):
 a=rng.random((k,k));a=np.pad(a,((0,1),(0,1)),mode='wrap');a=zoom(a,(N/k,N/k),order=3,mode='wrap')[:N,:N];return np.clip(a,0,1)
def save(name,arr):Image.fromarray(np.uint8(np.clip(arr,0,1)*255)).save(out/name,quality=94)
a,b,c,d=n(5),n(14),n(48),n(120);grain=rng.random((N,N))
x,y=np.meshgrid(np.arange(N)/N,np.arange(N)/N)
layer=np.sin(2*np.pi*(y*11+(a-.5)*1.2+np.sin(x*2*np.pi)*.18))
veins=np.exp(-abs(layer)*12)*(.3+.7*b)
stoneval=.38+.22*a+.16*b+.13*c+.07*d+.045*grain-.14*veins
stone=np.stack([stoneval*1.045,stoneval*.99,stoneval*.90],axis=-1);save('cliff-stone-original.jpg',stone)
# Small clumps of narrow blades, mottled underlying earth and subtle warm variation.
macro=.48+.42*a;blade=np.clip((d-.23)*1.45,0,1);earth=(b<.32).astype(float)*.42
grass=np.stack([(.19+.26*c)*macro,(.31+.38*c)*macro,(.09+.15*c)*macro],-1)
grass=grass*(.64+.45*blade[:,:,None]);grass=grass*(1-earth[:,:,None])+np.array([.26,.18,.09])*earth[:,:,None];save('meadow-original.jpg',grass)
sandval=.65+.13*a+.1*c+.07*d+.05*grain
sand=np.stack([sandval,sandval*.83,sandval*.58],-1);save('shore-sand-original.jpg',sand)
