#!/usr/bin/env python3
"""Offline, deterministic ocean asset baker.
Run with the pinned Bloodshot checkout and its Blood compiler:
  python tools/bake_bloodshot_ocean.py --bloodshot /path/to/bloodshot --blood /path/to/blood
The solver is the upstream MIT Ocean FFT and cascade sampler, not a Python FFT
substitute. The only adaptations are host plumbing and unused mesh/map types.
The terrain signed-distance raster is generated from the actual island mesh.
"""
import argparse, hashlib, json, os, pathlib, subprocess, tempfile, struct, shutil
import numpy as np
from scipy.ndimage import distance_transform_edt
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/runtime'
N=256; W=200.; H=170.; X0=-100.; Z0=-85.; WATER=.1

def glb_terrain():
    b=(OUT/'hero-course-ao.glb').read_bytes()
    length=struct.unpack_from('<I',b,12)[0]
    gltf=json.loads(b[20:20+length]);base=length+28
    mesh=next(m for m in gltf['meshes'] if 'Extended smooth coastal terrain' in m['name'])
    p=mesh['primitives'][0]
    def acc(i):
        a=gltf['accessors'][i];v=gltf['bufferViews'][a['bufferView']]
        dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']])
        m={'SCALAR':1,'VEC3':3}[a['type']]
        return np.ndarray((a['count'],m),dtype=dt,buffer=b,offset=base+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',m*dt.itemsize),dt.itemsize))
    return acc(p['attributes']['POSITION']),acc(p['indices']).reshape(-1,3)

def make_coast(verify=False):
    v,faces=glb_terrain();dx=W/N;dz=H/N
    bed=np.full((N,N),-8.,dtype=np.float64)
    for a,b,c in v[faces].astype(np.float64):
        # Use the actual indexed triangles, not a nearest point / island ellipse.
        u=b-a;wv=c-a
        den=u[0]*wv[2]-u[2]*wv[0]
        if abs(den)<1e-12:continue
        x0=max(0,int(np.ceil((min(a[0],b[0],c[0])-X0)/dx-.5)))
        x1=min(N-1,int(np.floor((max(a[0],b[0],c[0])-X0)/dx-.5)))
        z0=max(0,int(np.ceil((min(a[2],b[2],c[2])-Z0)/dz-.5)))
        z1=min(N-1,int(np.floor((max(a[2],b[2],c[2])-Z0)/dz-.5)))
        if x1<x0 or z1<z0:continue
        x=X0+(np.arange(x0,x1+1)[None,:]+.5)*dx-a[0]
        z=Z0+(np.arange(z0,z1+1)[:,None]+.5)*dz-a[2]
        q=(x*wv[2]-z*wv[0])/den; r=(u[0]*z-u[2]*x)/den
        ok=(q>=-1.e-7)&(r>=-1.e-7)&(q+r<=1+1.e-7)
        patch=bed[z0:z1+1,x0:x1+1]
        np.maximum(patch,np.where(ok,a[1]+q*u[1]+r*wv[1],-8.),out=patch)
    wet=bed<WATER
    dw=distance_transform_edt(wet,sampling=(dz,dx))
    dl=distance_transform_edt(~wet,sampling=(dz,dx))
    # Half-cell offset represents the boundary between dry and wet texel centres.
    sdf=np.where(wet,np.maximum(0,dw-.5*min(dx,dz)),-np.maximum(0,dl-.5*min(dx,dz)))
    nz,nx=np.gradient(sdf,dz,dx);ln=np.maximum(1e-6,np.hypot(nx,nz))
    unit=lambda a: np.rint(np.clip(a,0,1)*255).astype('u1')
    out=np.stack([unit(np.maximum(0,WATER-bed)/8),unit(sdf/32+.5),unit(nx/ln*.5+.5),unit(nz/ln*.5+.5)],axis=-1)
    target=OUT/'ocean-coast-v1.bin'
    if verify:
        if target.read_bytes()!=out.tobytes():raise RuntimeError('Coast bake mismatch')
    else:target.write_bytes(out.tobytes())
    print('coast',out.shape,'wet/dry',int(wet.sum()),int((~wet).sum()),'near-shore',int(((sdf>0)&(sdf<6)).sum()),hashlib.sha256(target.read_bytes()).hexdigest())
    return bed,sdf

def make_fft(bloodshot,blood,verify=False):
    source=bloodshot/'src/sim/waves'
    # This reproduces the original solver and sample_cascade with only unused
    # mesh types/functions removed. Clamp01 maps directly to std.f32.clamp.
    with tempfile.TemporaryDirectory(prefix='bloodshot-ocean-') as temp:
        p=pathlib.Path(temp)
        (p/'package.blood').write_text('Package {\n name: "ocean_bake_probe"\n entry: "bloodshot.main"\n caps: [.Fs, .Stdio]\n}\n')
        (p/'workspace.blood').write_text('Workspace { members: ["."] }\n')
        fft=(source/'ocean_fft.blood').read_text()
        fft=fft[:fft.index('/// Baked Y-up displaced ocean mesh')]+fft[fft.index('priv struct CascadeSpectrum'):]
        (p/'ocean_fft.blood').write_text(fft)
        bake=(source/'ocean_bake.blood').read_text().split('priv fn validate_bake_options')[0]
        bake=bake.replace('ui.clamp01((foam_bias - jf) * foam_gain)','std.f32.clamp((foam_bias - jf) * foam_gain, 0.0, 1.0)')
        (p/'ocean_bake.blood').write_text(bake)
        shutil.copy2(source/'ocean_capillary.blood',p/'ocean_capillary.blood')
        shutil.copy2(ROOT/'tools/bloodshot-ocean.blood',p/'main.blood')
        subprocess.run([str(blood),'run','--release'],cwd=p,check=True)
        data=(p/'ocean-fft-v1.bin').read_bytes()
        if len(data)!=64*64*128*4:raise RuntimeError('Unexpected atlas size')
        target=OUT/'ocean-fft-v1.bin'
        if verify:
            if target.read_bytes()!=data:raise RuntimeError('FFT bake mismatch')
        else:target.write_bytes(data)
        print('FFT SHA256',hashlib.sha256(data).hexdigest())
if __name__=='__main__':
    a=argparse.ArgumentParser()
    a.add_argument('--bloodshot',type=pathlib.Path);a.add_argument('--blood',type=pathlib.Path)
    a.add_argument('--coast-only',action='store_true');a.add_argument('--fft-only',action='store_true');a.add_argument('--verify',action='store_true')
    o=a.parse_args()
    if not o.fft_only:make_coast(o.verify)
    if not o.coast_only:
        if not o.bloodshot or not o.blood:a.error('--bloodshot and --blood required for FFT bake')
        make_fft(o.bloodshot.resolve(),o.blood.resolve(),o.verify)
