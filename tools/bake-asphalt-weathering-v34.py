#!/usr/bin/env python3
"""Deterministic periodic 64m texture of material data, not screen noise.
R: multiscale fading/aggregate exposure; G: signed resurfacing patches;
B: sparse asphalt seams and filled cracks. Fine aggregate comes from the existing scans.
The source road scans, physical layout and tire grip remain unchanged.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
N=1024
rng=np.random.default_rng(343217)
def noise(cells):
    a=rng.random((cells,cells))
    u=np.arange(N,dtype=np.float32)*(cells/N)
    i=np.floor(u).astype(int); f=u-i; f=f*f*(3-2*f)
    j=(i+1)%cells
    return (a[i[:,None],i[None,:]]*(1-f[:,None])*(1-f[None,:])+a[i[:,None],j[None,:]]*(1-f[:,None])*f[None,:]+a[j[:,None],i[None,:]]*f[:,None]*(1-f[None,:])+a[j[:,None],j[None,:]]*f[:,None]*f[None,:])
def normalized(x,lo=.06,hi=.94):
    a,b=np.quantile(x,[.025,.975])
    return np.clip(lo+(hi-lo)*(x-a)/max(.001,b-a),0,1)
macro=normalized(.37*noise(5)+.31*noise(12)+.20*noise(29)+.12*noise(80))

repair=Image.new('L',(N,N),128);seam=Image.new('L',(N,N),0)
rd,sd=ImageDraw.Draw(repair),ImageDraw.Draw(seam)
def copies(points):
    return [[(x+dx,y+dy) for x,y in points] for dx in [-N,0,N] for dy in [-N,0,N]]
# Broken-edged rectangular asphalt patches, in varied dimensions and directions.
for k in range(30):
    x,y=rng.uniform(0,N,2);w,h=rng.uniform(20,105),rng.uniform(19,82)
    if k<6:w,h=rng.uniform(80,180),rng.uniform(45,115)
    a=rng.uniform(-np.pi,np.pi);ca,sa=np.cos(a),np.sin(a)
    pts=[]
    for qx,qy in [(-1,-.72),(-.85,-1),(.76,-1),(1,-.78),(1,.62),(.75,1),(-.78,1),(-1,.72)]:
        qx=(qx+rng.uniform(-.12,.12))*w/2;qy=(qy+rng.uniform(-.12,.12))*h/2
        pts.append((x+qx*ca-qy*sa,y+qx*sa+qy*ca))
    val=int(rng.choice([rng.integers(48,100),rng.integers(157,211)]))
    for pp in copies(pts):
        rd.polygon(pp,fill=val)
        sd.line(pp+[pp[0]],fill=int(rng.integers(45,110)),width=1,joint='curve')
# Sparse hairline fissures, branching and tapering, no perfect lines.
for k in range(105):
    x,y=rng.uniform(0,N,2);a=rng.uniform(-np.pi,np.pi);points=[(x,y)]
    for _ in range(int(rng.integers(3,12))):
        a+=rng.normal(0,.42);d=rng.uniform(3,12);x+=d*np.cos(a);y+=d*np.sin(a);points.append((x,y))
    for p in copies(points):
        sd.line(p,fill=int(rng.integers(88,195)),width=int(rng.choice([1,1,2])),joint='curve')
    if k%3==0:
        bx,by=points[len(points)//2];b=[(bx,by)];ba=a+rng.choice([-1,1])*rng.uniform(.6,1.4)
        for _ in range(3):
            bx+=rng.uniform(4,8)*np.cos(ba);by+=rng.uniform(4,8)*np.sin(ba);ba+=rng.normal(0,.35);b.append((bx,by))
        for p in copies(b):sd.line(p,fill=98,width=1)
# Periodic padding at filter edges; identical seam behavior when repeated.
def wrap_blur(im,radius):
    a=np.asarray(im);pad=8
    padded=np.pad(a,pad,mode='wrap')
    return np.asarray(Image.fromarray(padded).filter(ImageFilter.GaussianBlur(radius)))[pad:-pad,pad:-pad]
repair=wrap_blur(repair,1.4).astype(float)/255.
seam=wrap_blur(seam,.48).astype(float)/255.
# Add mottling within patch interiors and breakup along their edges.
repair=np.clip(.502+(repair-.502)*(.71+.43*noise(64)),0,1)
seam=np.clip(seam*(.72+.32*noise(105)),0,1)
out=np.rint(np.stack([macro,repair,seam],axis=-1)*255).astype(np.uint8)
dst=Path(__file__).resolve().parents[1]/'assets/pbr/asphalt-weathering-v34.jpg'
Image.fromarray(out,'RGB').save(dst,quality=96,subsampling=0,optimize=True)
encoded=np.asarray(Image.open(dst)).astype(float)
assert np.mean(abs(encoded-out.astype(float)))<2.0
print(dst.name,dst.stat().st_size,'bytes; macro std',round(float(macro.std()),3),'non-neutral repairs',round(float(np.mean(abs(repair-.502)>.06))*100,2),'%')
