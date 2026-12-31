"""Verify all GLBs against decoded canonical Rally World player pack geometry."""
import gzip,json,struct,hashlib,sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
D=Path(__file__).parent;A=Path(sys.argv[1])/'dist/assets';m=json.loads((D/'manifest.json').read_text())
counts=0;bytes_total=0
for car in m['vehicles']:
 if car['id']=='supra':continue # separately licensed original artist model
 p=D/car['file'];b=p.read_bytes();assert hashlib.sha256(b).hexdigest()==car['sha256']
 jl=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+jl]);bin=b[28+jl:];assert g['buffers'][0]['byteLength']==len(bin)
 raw=gzip.decompress((A/car['source'].split('/dist/assets/',1)[1]).read_bytes());n,ni,s,stride=struct.unpack_from('<4I',raw,8)
 pos=np.ndarray((n,3),'<f4',raw,24,strides=(stride,4)).copy()
 tag=np.ndarray(n,'u1',raw,47,strides=(stride,));src=pos[:,[0,2,1]].copy();src[:,0]*=-1;src[:,1]-=pos[:,2].min();src*=car['scale']
 assert [g['nodes'][i]['name'] for i in g['scenes'][0]['nodes']]==['body','front-left','front-right','rear-left','rear-right']
 # Exact position matching on corresponding original source joints, not arbitrary car bbox.
 total=0;maxerror=0
 for node,j in zip(g['nodes'],[0,4,3,2,1]):
  tree=cKDTree(src[tag//32==j])
  for prim in g['meshes'][node['mesh']]['primitives']:
   a=g['accessors'][prim['attributes']['POSITION']];v=g['bufferViews'][a['bufferView']]
   pp=np.ndarray((a['count'],3),'<f4',bin,v['byteOffset']).astype(np.float64)+np.array(node['translation'])
   e,_=tree.query(pp);maxerror=max(maxerror,float(e.max()))
   ia=g['accessors'][prim['indices']];iv=g['bufferViews'][ia['bufferView']]
   ii=np.ndarray(ia['count'],'<u2' if ia['componentType']==5123 else '<u4',bin,iv['byteOffset'])
   assert ii.max()<len(pp) and ia['count']%3==0;total+=ia['count']//3
  if j:assert np.allclose(car['wheelPivots'][node['name']],node['translation'])
 assert total==ni//3==car['triangles'] and maxerror<1e-6
 assert len(car['headlights'])==2 and all(x is not None for x in car['headlights'])
 if car.get('paintMask'):assert (D/car['paintMask']).is_file()
 print(car['id'],f'{total} exact faces; max transformed source vertex error {maxerror:.3g}m; {len(b):,} bytes')
 counts+=total;bytes_total+=len(b)
assert bytes_total<45_000_000
print('PASS',counts,'source triangles;',bytes_total,'GLB bytes')
