"""Exported actual 133x133 V59 cells; apply protected climate-driven offline transport."""
import json,base64,subprocess,sys,hashlib
import numpy as np
from scipy.ndimage import distance_transform_edt
from pathlib import Path
root=Path.cwd();B=root/'bake';N=133
# bound, hydraulic, wind, thermal, talus
climate={'alpine':(1.8,1.25,.65,1.1,.55),'canyon':(2.3,.72,1.55,1.15,.48),'rainforest':(1.05,1.45,.30,.75,.43),'autumn':(.85,1.05,.48,.72,.43),'vineyard':(.32,.75,.40,.55,.35),'zen':(.52,.85,.32,.55,.35),'island':(.62,.90,.90,.52,.40),'neon':(0,0,0,0,.40),'docks':(0,0,0,0,.40)}
def sm(a,b,x):
 q=np.clip((x-a)/(b-a),0,1);return q*q*(3-2*q)
geo={};stats={}
for key,rates in climate.items():
 p=B/key;m=json.loads(p.with_suffix('.json').read_text());a=np.fromfile(p.with_suffix('.f32'),np.float32).reshape(N,N,3);X,Y,Z=a.transpose(2,0,1);sx=float(X[0,1]-X[0,0]);sz=float(Z[1,0]-Z[0,0]);diag=np.hypot(sx,sz);road=np.array([[s['x'],s['z']] for s in m['track']]);v=np.roll(road,-1,axis=0)-road;l2=np.sum(v*v,axis=1)
 pos=np.stack([X.ravel(),Z.ravel()],axis=1);rd=[]
 for i in range(0,len(pos),256):
  d=pos[i:i+256,None,:]-road[None,:,:];t=np.clip(np.einsum('ijk,jk->ij',d,v)/l2,0,1);d=d-t[:,:,None]*v;rd.append(np.sqrt(np.min(np.sum(d*d,axis=2),axis=1)))
 rd=np.concatenate(rd).reshape(N,N)
 # Preserve every road, verge, bridge support, ramps, neighbouring hairpins,
 # plus full terrain diagonal. Actual lower road/upper deck use same guard.
 r0=m['width']/2+5.0+diag;G=sm(r0,r0+9,rd)
 shoreMask=np.zeros((N,N),bool)
 if m['waterY'] is not None:
  shoreMask=Y<=max(m['waterY']+2.,1.2);dist=distance_transform_edt(~shoreMask,sampling=[sz,sx]);G*=sm(diag+1,diag+5.5,dist)
 struct=np.zeros((N,N),bool)
 for x0,x1,z0,z1 in m['structures']:
  # At least one full grid diagonal around actual model footprint.
  i=max(0,int(np.floor((x0-diag-X[0,0])/sx)));j=min(N-1,int(np.ceil((x1+diag-X[0,0])/sx)))
  k=max(0,int(np.floor((z0-diag-Z[0,0])/sz)));l=min(N-1,int(np.ceil((z1+diag-Z[0,0])/sz)))
  if j>=i and l>=k:struct[k:l+1,i:j+1]=True
 if struct.any():
  dd=distance_transform_edt(~struct,sampling=[sz,sx]);G*=sm(diag,diag+6,dd)
 edge=np.minimum.outer(np.minimum(np.arange(N),N-1-np.arange(N)),np.minimum(np.arange(N),N-1-np.arange(N)))*min(sx,sz)
 G*=sm(2*diag,4*diag,edge)
 if rates[0]==0:G*=0 # developed asphalt/dock surfaces are not erodible
 np.concatenate([Y.astype(np.float32).ravel(),G.astype(np.float32).ravel()]).tofile(p.with_suffix('.guard.f32'))
 s=json.loads(subprocess.check_output([str(B/'erosion'),str(p),str(sx),str(sz),*map(str,rates)]))
 q=np.fromfile(p.with_suffix('.q8'),np.int8);assert len(q)==N*N
 # Packed zero runs and literal blocks. Keep one selected field decoded at runtime.
 raw=q.tobytes();packed=bytearray();i=0
 while i<len(raw):
  j=i+1;zero=raw[i]==0
  while j<len(raw) and (raw[j]==0)==zero and j-i<128:j+=1
  packed.append((128 if zero else 0)+j-i-1)
  if not zero:packed.extend(raw[i:j])
  i=j
 # FNV exact 32-bit fingerprint validates source Float32 geometry.
 hash=2166136261
 for x in a.tobytes():hash=(hash^x)*16777619&0xffffffff
 geo[key]={'hash':f'{hash:08x}','b64':base64.b64encode(packed).decode(),'changed':s['changed']}
 s.update({'spacingM':[sx,sz],'guardRadiusM':r0,'protectedNodes':int((G==0).sum()),'structFootprints':len(m['structures']),'packedBytes':len(packed),'sourceSHA256':hashlib.sha256(a.tobytes()).hexdigest(),'outputSHA256':hashlib.sha256(raw).hexdigest(),'climate':rates})
 stats[key]=s;print(key,s['changed'],s['maxM'],s['rmsM'],s['hydraulicRmsM'],s['windRmsM'],s['thermalRmsM'])
(B/'erosion-report.json').write_text(json.dumps(stats,indent=2)+'\n')
(B/'erosion-payload.json').write_text(json.dumps(geo,separators=(',',':')))
