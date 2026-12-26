#!/usr/bin/env python3
"""Bake original track-space wear/water fields from Cascade Cove, deterministic and cyclic.
Requires NumPy, SciPy, Pillow. No photograph or user reference image sampled.
Run from repository root: python docs/road-v10/bake-road-fields.py
"""
from pathlib import Path
import json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates
ROOT=Path(__file__).resolve().parents[2]
data=json.loads((ROOT/'assets/hero/hero-route.json').read_text())
W,H=2048,256
L,width=float(data['length']),float(data['width'])
rng=np.random.default_rng(914026)
p=np.array(data['road']); bank=np.array(data['bank']); n=len(p)
a=np.arange(W)/W;s=(a*L)[None,:]; lat=np.linspace(-width/2,width/2,H)[:,None]
def periodic(a):return np.interp(np.arange(W)/W,np.arange(n)/n,a,period=1)
def smooth(v,k):return gaussian_filter1d(v,k,mode='wrap')
def noise(nx,ny):
 field=rng.normal(size=(ny,nx));x,y=np.meshgrid(np.arange(W)*nx/W,np.linspace(1,ny-1.001,H))
 f=map_coordinates(field,(y,x),order=3,mode='grid-wrap',prefilter=True)
 return np.clip((f-np.mean(f))/(np.std(f)+.00001),-2.5,2.5)
def ss(x):x=np.clip(x,0,1);return x*x*(3-2*x)
def ridge(x,w):return np.exp(-.5*(x/w)**2)
def pdist(x,s0):return (x-s0+L/2)%L-L/2
coarse=noise(27,7); meso=noise(115,23);chips=noise(590,67); ripple=noise(405,38)
# Signed curvature and approach/departure windows: line enters wide, touches
# the inside at apex, opens on exit. No repeated periodic sine tracks.
fwd=np.roll(p,-4,0)-np.roll(p,4,0)
heading=np.arctan2(fwd[:,1],fwd[:,0])
curv=np.angle(np.exp(1j*(np.roll(heading,-10)-np.roll(heading,10))))/(20*L/n)
k=periodic(smooth(curv,5));c=np.tanh(k*21); sm=smooth(c,28)
apex=np.clip(.45*c+.75*sm-.46*np.roll(sm,67)-.46*np.roll(sm,-48),-.95,.95)
line=(apex*1.9+smooth(noise(23,4)[H//2],9)*.32)[None,:]
groove=ridge(lat-line,1.27)*(.15+.32*np.abs(c))
# Continuous subtly burnished path plus overlapping finite pairs of tyre streaks.
tread=groove.copy()
for sign in [-1,1]:
 tread+=ridge(lat-line-sign*.72,.19)*(.055+.115*np.abs(c))*(.85+meso*.12)
weights=(.005+np.abs(k)**1.35); weights/=weights.sum()
for j in range(61):
 i=rng.choice(W,p=weights); u=pdist(s,float(a[i]*L))
 span=rng.uniform(2.5,10.); t=u/span
 entry=rng.uniform(-1.65,1.65);exit=entry+rng.uniform(-.9,.9); hang=rng.uniform(-.68,.68)
 wander=entry+(exit-entry)*t+hang*(4*t*(1-t));center=line+wander
 envelope=ss(t/.15)*ss((1-t)/.27)
 for side in [-1,1]:
  lane=center+side*rng.uniform(.65,.78)
  tread+=ridge(lat-lane,rng.uniform(.065,.14))*envelope*rng.uniform(.13,.40)*(1+.10*chips)
tread=np.clip(tread*(.97+meso*.07),0,.88)
# Sealed patches and a few discontinuous tar snakes; no repeated herringbone.
repair=.54+.095*coarse+.047*meso+.032*chips
for j in range(37):
 u=pdist(s,rng.uniform(0,L)); w=rng.uniform(1.2,4.1);t=u/w;cy=rng.uniform(-3.7,3.7)+rng.uniform(-.42,.42)*t
 half=rng.uniform(.29,1.02); edge=(abs(lat-cy)-half+.12*meso+.065*chips)
 inside=ss((1-abs(t))*10)*ss(-edge/.17); repair+=rng.uniform(-.21,.16)*inside-.10*ridge(edge,.065)*ss((1-abs(t))*7)
for j in range(28):
 u=pdist(s,rng.uniform(0,L)); span=rng.uniform(1.4,4.3);xx=np.clip(u/span,-1,1)
 middle=rng.uniform(-3.8,3.8)+rng.uniform(-.9,.9)*xx+.11*meso
 repair-=ridge(lat-middle,.035)*ss((1-abs(u/span))*9)*rng.uniform(.12,.23)
# Water can pool in flatter bank/slope pockets, biased to the low side and tyre ruts.
grade=periodic(smooth(fwd[:,2]/np.maximum(.01,np.linalg.norm(fwd[:,:2],axis=1)),7))[None,:]
bank=periodic(smooth(bank,6))[None,:]
drain=ss((.174-abs(grade))/.125); downslope=-(lat*bank)/.46
verge=ss((abs(lat)-2.35)/1.2)
trough=.37+.21*coarse+.069*meso+.012*ripple+verge*.095+.13*downslope+.055*ridge(abs(lat-line)-.72,.20)
wet=np.clip((trough+.15)*(.40+.60*drain),.02,.98)
# A: continuous worn paint; sparse chips and rubbed-out patches. Paint location
# itself is an analytic antialiased edge, not limited to this texture resolution.
abrasion=np.clip(.94-.34*ss((coarse+.42*meso-.59)/1.15)-.51*ss((chips-.35*meso-.77)/.93)-.11*verge+.04*ripple,.10,1.)
channels=np.stack([tread,wet,np.clip(repair,.10,.94),abrasion],axis=2)
im=Image.fromarray(np.rint(channels*255).astype('uint8'))
out=ROOT/'assets/pbr/road-field-v10.png';im.save(out,optimize=True)
print(out, im.size, out.stat().st_size, 'retention>0.52 proportion',np.mean(wet>.52),'rubber>0.45',np.mean(tread>.45))
