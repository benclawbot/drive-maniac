from PIL import Image
from pathlib import Path
import numpy as np
import sys,hashlib,json
source,target=map(Path,sys.argv[1:])
report={}
for key in ['asphalt','stone','paint']:
 raw=(source/(key+'.bin')).read_bytes()
 a=np.frombuffer(raw,dtype=np.uint8).reshape(512,512,4)
 assert a[:,:,3].min()==255
 m=[]
 for c in range(3):
  x=a[:,:,c].astype(float);dx=np.abs(x-np.roll(x,1,axis=1));dy=np.abs(x-np.roll(x,1,axis=0))
  seam=[dx[:,0].mean()/max(.001,dx[:,1:].mean()),dy[0].mean()/max(.001,dy[1:].mean())]
  assert max(seam)<1.65 and x.std()>5
  m.append(dict(min=x.min(),max=x.max(),mean=x.mean(),std=x.std(),seam_ratio=seam))
 path=target/f'bloodshot-{key}-v1.png'
 Image.fromarray(a[:,:,:3]).save(path,optimize=True)
 report[key]={'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'channels':m}
print(json.dumps(report,indent=2))
