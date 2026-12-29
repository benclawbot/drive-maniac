"""Rasterize actual Bloodshot LiquidWeb3D mesh patches into a tiled waterfall map.
Usage: python rasterize.py <directory with sheet-0..2.bin> <output png>.
The solver is a thin-film patch, not a complete waterfall CFD; the game retains
the authored shape and flow shader. Only texture optical depth and normals are baked.
"""
import sys,struct
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
W,H=512,1024
def patch(path,size=256):
    b=path.read_bytes(); nv,ni=struct.unpack_from('<II',b); a=np.frombuffer(b,dtype='<f4',offset=8,count=nv*7).reshape(-1,7);i=np.frombuffer(b,dtype='<u4',offset=8+nv*28,count=ni).reshape(-1,3)
    assert np.isfinite(a).all() and i.max()<nv
    xy=a[:,:2]; lo=xy.min(0);hi=xy.max(0); xy=(xy-lo)/(hi-lo)*(size-5)+2
    z=np.full((size,size),-np.inf); vals=np.zeros((size,size,4),np.float32)
    for tri in i:
        p=xy[tri];bb=np.floor(p.min(0)).astype(int);ee=np.ceil(p.max(0)).astype(int)
        if (ee-bb).max()<1:continue
        xx,yy=np.meshgrid(np.arange(bb[0],ee[0]+1),np.arange(bb[1],ee[1]+1))
        v0=p[1]-p[0];v1=p[2]-p[0];det=v0[0]*v1[1]-v0[1]*v1[0]
        if abs(det)<1e-8:continue
        xxr=xx-p[0,0];yyr=yy-p[0,1];u=(xxr*v1[1]-yyr*v1[0])/det;v=(v0[0]*yyr-v0[1]*xxr)/det;w=1-u-v
        ok=(u>=0)&(v>=0)&(w>=0)
        a0,a1,a2=a[tri];d=w*a0[2]+u*a1[2]+v*a2[2];ok&=d>z[yy,xx]
        if np.any(ok):
            j=yy[ok];k=xx[ok];z[j,k]=d[ok]
            for kch,source in enumerate([3,4,5,6]):vals[j,k,kch]=(w*a0[source]+u*a1[source]+v*a2[source])[ok]
    mask=np.isfinite(z)
    # Nodal material depth U, front normals and actual torn coverage.
    depth=np.where(mask,vals[:,:,3],0); normal=np.where(mask,vals[:,:,0],0)
    rim=np.where(mask,np.abs(vals[:,:,1]),0)
    return np.stack([depth,normal,rim,mask],-1)

Y,X=np.mgrid[0:H,0:W];u=X/W;v=Y/H;tau=2*np.pi
patches=[patch(Path(sys.argv[1])/f'sheet-{k}.bin') for k in range(3)]
# Temporal flow happens in the game; tile coordinate transforms are spatially periodic.
# Distinct scales and phase mixing avoid obvious strips. Long down-slope bands
# stretch the solver samples along the water trajectory, with normal-dependent glints.
maps=[]
for k,p in enumerate(patches):
    nx=[4,7,13][k];ny=[1,2,3][k]
    Xc=.5-.5*np.cos(tau*(u*nx+0.061*np.sin(tau*(v*(k+1)+k*.27))+k*.173))
    Yc=.5-.5*np.cos(tau*(v*ny+0.077*np.sin(tau*(u*(k+3)+k*.18))+k*.237))
    coords=[Yc*251+2,Xc*251+2]
    maps.append(np.stack([map_coordinates(p[:,:,ch],coords,order=1,mode='wrap') for ch in range(4)],-1))
d=np.stack([m[:,:,0] for m in maps]);n=np.stack([m[:,:,1] for m in maps]);r=np.stack([m[:,:,2] for m in maps]);m=np.stack([m[:,:,3] for m in maps])
# Normalize actual solver depth and normals via robust quantiles, retain distinct thin holes.
d=(d-np.quantile(d,.06))/(np.quantile(d,.98)-np.quantile(d,.06)+1e-6);d=np.clip(d,0,1)
nd=np.abs(n)
ridge=.44*d[0]+.34*d[1]+.22*d[2]
lam=.38*nd[0]+.37*nd[1]+.25*nd[2]
air=.36*(1-m[0])+.36*(1-m[1])+.28*(1-m[2])
# Narrow filaments on top of true film sheet. The dominant opacity is the
# measured optical-depth pattern; phase jitter is deterministic and periodic.
streak=.5+.5*np.sin(tau*(57*u+.18*np.sin(tau*(2*v+3*u))+.065*np.sin(tau*(7*v-5*u))))
foam=np.clip(.21+ridge*.66+lam*.19+streak*.13-air*.24,0,1)
foam=gaussian_filter(foam,(1.15,.45),mode='wrap')
# Use neutral silvery white reflective water, not a cyan opaque sheet.
alpha=np.clip(.48+foam*.58-air*.19,0,1)
grey=np.clip(.60+foam*.40,0,1)
rgb=np.stack([grey*.96,grey*.985,grey],-1)
out=np.concatenate([rgb,alpha[:,:,None]],-1)
def seal_edges(a,width=8):
    a=a.copy()
    for axis in (0,1):
        x=np.swapaxes(a,axis,0)
        for i in range(width):
            blend=(1-i/width)*.5
            pair=x[i].copy();other=x[-1-i].copy()
            x[i]=pair*(1-blend)+other*blend
            x[-1-i]=other*(1-blend)+pair*blend
    return a
# Retain the existing specifically authored long flow filaments; mix in
# actual sheet complexity predominantly as fine turbulence, not as a white blanket.
original=Path(sys.argv[2]).with_name('waterfall-v10.png')
if original.exists():
    base=np.asarray(Image.open(original).convert('RGBA')).astype(np.float32)/255.0
    # Cool transparent water remains in thinner streams, silver foam on thicker
    # filaments. Optical-depth detail is modulated by the existing macro flow.
    detail=np.clip((foam-.52)*.28,-.17,.17)
    mixed=base.copy()
    mixed[:,:,:3]=np.clip(base[:,:,:3]*(1+detail[:,:,None])*.94+rgb*.06,0,1)
    mixed[:,:,3]=np.clip(base[:,:,3]*(.92+.17*foam)-air*.05,0,1)
    out=mixed
out=seal_edges(out)
im=Image.fromarray(np.round(out*255).astype('uint8'),'RGBA');im.save(sys.argv[2],optimize=True)
# Derive physically sloped normal detail from the reconstructed liquid film's
# projected optical depth and original signed local normal, not a painted highlight.
height=gaussian_filter(ridge,(1.1,.75),mode='wrap')
sx=.50*(np.roll(height,-1,axis=1)-np.roll(height,1,axis=1))+.18*n.mean(0)
sy=.25*(np.roll(height,-1,axis=0)-np.roll(height,1,axis=0))
norm=np.stack([-sx,-sy,np.ones_like(sx)],-1)
norm/=np.linalg.norm(norm,axis=-1,keepdims=True)
normal=seal_edges(norm*.5+.5)
Image.fromarray(np.round(normal*255).astype('uint8'),'RGB').save(str(Path(sys.argv[2]).with_name('bloodshot-waterfall-normal-v1.png')),optimize=True)
print('coverage',float(np.mean(alpha)), 'alpha range',float(alpha.min()),float(alpha.max()),'sheet points', [int(a[:,:,3].sum()) for a in patches])
