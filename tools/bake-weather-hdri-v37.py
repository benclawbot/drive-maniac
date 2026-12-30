#!/usr/bin/env python3
"""Deterministic weather derivatives of Poly Haven's CC0 Meadow 2 radiance.

Only still, offline linear-radiance processing; no generated fake photograph.
Sun preserves the original high-resolution source. Weather variants attenuate
its captured daylight hotspot, broaden diffuse illumination and tint energy,
then add a restrained analytic moon lobe for night along the existing light
axis. These are art-directed lighting maps, not new measured weather HDRIs.
"""
from pathlib import Path
import hashlib, json, struct
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'assets/runtime/meadow_2_2k.hdr'
OUT=ROOT/'assets/runtime'
W,H=512,256
YCOEF=np.array([.2126,.7152,.0722],dtype=np.float32)

def read_rgbe(path):
    with open(path,'rb') as f:
        header=f.readline()
        assert header.startswith(b'#?RADIANCE')
        while f.readline().strip():pass
        orientation=f.readline().decode().split()
        assert orientation[0]=='-Y' and orientation[2]=='+X'
        h,w=int(orientation[1]),int(orientation[3])
        a=np.empty((h,w,4),np.uint8)
        for row in range(h):
            tag=f.read(4)
            assert tag[:2]==b'\x02\x02' and int.from_bytes(tag[2:],'big')==w
            for ch in range(4):
                col=0
                while col<w:
                    n=f.read(1)[0]
                    if n>128:
                        k=n-128;a[row,col:col+k,ch]=f.read(1)[0]
                    else:
                        k=n;a[row,col:col+k,ch]=np.frombuffer(f.read(k),dtype=np.uint8)
                    col+=k
                assert col==w
        scale=np.exp2(a[...,3].astype(np.float32)-136)
        scale[a[...,3]==0]=0
        return a[...,:3].astype(np.float32)*scale[...,None]

def encode_rgbe(rgb):
    peak=rgb.max(axis=-1)
    man,e=np.frexp(peak)
    scale=np.divide(256*man,peak,out=np.zeros_like(peak),where=peak>1e-32)
    code=np.empty((*peak.shape,4),np.uint8)
    code[...,:3]=np.clip(rgb*scale[...,None],0,255).astype(np.uint8)
    code[...,3]=np.where(peak>1e-32,e+128,0).astype(np.uint8)
    return code

def write_rgbe(path,rgb):
    h,w=rgb.shape[:2];rgbe=encode_rgbe(rgb)
    with open(path,'wb') as f:
        f.write(f'#?RADIANCE\n# Derived from Poly Haven Meadow 2, CC0\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n'.encode())
        for row in rgbe:
            f.write(bytes([2,2,w>>8,w&255]))
            for ch in range(4):
                # Deterministic RLE: literals on non-runs, runs >=4.
                v=row[:,ch];i=0
                while i<w:
                    j=i+1
                    while j<w and j-i<127 and v[j]==v[i]:j+=1
                    if j-i>=4:f.write(bytes([128+j-i,int(v[i]) ]));i=j;continue
                    j=i
                    while j<w and j-i<128:
                        end=j+1
                        while end<w and end-j<4 and v[end]==v[j]:end+=1
                        if end-j>=4 and j>i:break
                        j+=1
                    f.write(bytes([j-i]));f.write(v[i:j].tobytes());i=j

def directions():
    az=((np.arange(W)+.5)/W-.5)*2*np.pi
    el=(.5-(np.arange(H)+.5)/H)*np.pi
    return np.stack(np.broadcast_arrays(np.cos(el)[:,None]*np.cos(az),np.sin(el)[:,None],np.cos(el)[:,None]*np.sin(az)),axis=-1).astype(np.float32)

def metric(img,d):
    l=img@YCOEF;sky=d[...,1]>.12;ground=d[...,1]<-.12
    return dict(skyMean=float(l[sky].mean()),groundMean=float(l[ground].mean()),peak=float(l.max()),skyP95=float(np.percentile(l[sky],95)),skyP995=float(np.percentile(l[sky],99.5)),meanRGB=[float(x) for x in img.mean(axis=(0,1))])

def bake(source):
    h,w=source.shape[:2];assert h%H==0 and w%W==0
    reduced=source.reshape(H,h//H,W,w//W,3).mean(axis=(1,3))
    d=directions();up=d[...,1];l=reduced@YCOEF;sky=up>.1
    moon=np.array([-80.,46.,39.],np.float32);moon/=np.linalg.norm(moon)
    source_col=np.unravel_index(np.argmax(l),l.shape)[1]
    target_col=round((np.arctan2(moon[2],moon[0])/(2*np.pi)+.5)*W-.5)
    shift=target_col-source_col
    # Derivatives align the photograph’s azimuth with the existing light.
    aligned=np.roll(reduced,shift,axis=1);l=aligned@YCOEF
    # The high measured sun and tiny bright spots must never leak daytime
    # glints into overcast/night. Clamp cap in luminance, preserving hue,
    # then blur angularly (wrap azimuth; vertically clamp pole).
    sky_med=np.median(l[sky]);cap=np.percentile(l[sky],95)*1.35
    limited=aligned*np.minimum(1,cap/np.maximum(l,1e-8))[...,None]
    def blur(img,sigma):return gaussian_filter(img,(sigma,sigma,0),mode=('nearest','wrap','nearest'))
    soft=blur(limited,4.2);broad=blur(limited,12)
    skyw=np.clip((up+.12)/.38,0,1)[...,None]
    groundw=1-skyw
    # Use average measured sky brightness as reference, not arbitrary
    # normalization to peak sun. The chosen scene intensities remain bounded.
    cloud=(soft*.60+broad*.40)
    neutral=cloud@YCOEF
    neutralized=.58*cloud+.42*neutral[...,None]
    # Overcast reflection carries broad gray sky, not a blue sunny disk.
    overcast=(.84+.24*np.maximum(0,up))[...,None]*sky_med*1.48
    rainSky=(neutralized*.44+overcast*.56)*np.array([.89,.97,1.05])
    rain=rainSky*skyw+neutralized*np.array([.82,.90,.89])*groundw
    # Snow increases lower-hemisphere diffuse radiance and neutralizes
    # captured green vegetation. No color channels are clipped separately.
    neutral=cloud@YCOEF
    snow=((.40*cloud+.60*neutral[...,None])*.72+overcast*.28)*np.array([.94,1.02,1.10])*skyw
    snow+=((neutral[...,None]*np.array([.92,1.04,1.13])*.72+sky_med*.16)*groundw)
    # Independent weather map for night; high daytime hotspots already
    # removed. A cool moon lobe matches the existing direct-light axis.
    lob=np.maximum(0,d@moon)**190
    moon_halo=np.maximum(0,d@moon)**16
    moon_disc=np.maximum(0,d@moon)**9200
    nlum=(broad@YCOEF)*.115+sky_med*.010
    night=nlum[...,None]*(skyw*np.array([.49,.72,1.16])+groundw*np.array([.54,.68,.86]))
    night+=(lob*.85+moon_halo*.065+moon_disc*5.0)[...,None]*sky_med*np.array([.68,.83,1.12])
    return reduced,d,shift,{ 'rain':rain.astype(np.float32),'snow':snow.astype(np.float32),'night':night.astype(np.float32) }

# Match each circuit's existing terrain texture pair. Measured mean linear
# albedo supplies chromatic evidence; retain stylized authored palette and
# normalize measured luma to artist target so no arbitrary light gain occurs.
BOUNCE_INPUTS={
 'alpine':('snow','rocky-dirt',0xc8d8e2), 'neon':('pavers','field-soil',0x85959f),
 'vineyard':('grass','field-soil',0xb8a75d), 'rainforest':('forest-moss','leaf-litter',0x356346),
 'canyon':('rocky-dirt','coastal-sand',0xc88b55), 'docks':('pavers','coastal-sand',0x779491),
 'zen':('grass','pavers',0x8da16b), 'autumn':('leaf-litter','forest-moss',0xc49552),
 'island':('grass','coastal-sand',0x77ad79)
}
def to_linear(c):return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def to_srgb(c):return np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,0)**(1/2.4)-.055)
def bake_bounce():
    result={}
    for biome,(base,accent,art) in BOUNCE_INPUTS.items():
        means=[]
        for name in (base,accent):
            pixels=np.asarray(Image.open(ROOT/'assets/pbr/ground-v31'/f'{name}.jpg').convert('RGB').resize((64,64))).astype(np.float32)/255
            means.append(to_linear(pixels).mean(axis=(0,1)))
        measured=means[0]*.70+means[1]*.30
        artRGB=to_linear(np.array([(art>>16)&255,(art>>8)&255,art&255])/255)
        normalized=measured*((artRGB@YCOEF)/max(1e-5,measured@YCOEF))
        final=artRGB*.80+normalized*.20
        q=np.clip(np.round(to_srgb(final)*255),0,255).astype(np.int32)
        result[biome]={'base':base,'accent':accent,'measuredLinear':[float(x) for x in measured], 'groundHex':int(q[0]*65536+q[1]*256+q[2])}
    return result
def main():
    source=read_rgbe(SOURCE);base,d,shift,variants=bake(source)
    report={'source':'https://polyhaven.com/a/meadow_2','license':'CC0','source_sha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'size':[W,H],'sunYawRadians':float(-shift*2*np.pi/W),'sun':metric(base,d),'variants':{},'bouncePalette':bake_bounce()}
    for weather,img in variants.items():
        assert np.isfinite(img).all() and img.min()>=0
        p=OUT/f'meadow-weather-v37-{weather}.hdr';write_rgbe(p,img)
        decoded=read_rgbe(p);assert np.max(np.abs(decoded-img)/(1e-6+img.max()))<.012
        report['variants'][weather]={'file':p.name,'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),**metric(decoded,d)}
    (OUT/'meadow-weather-v37.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2))
if __name__=='__main__':main()
