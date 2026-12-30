import json,subprocess,hashlib,struct,io,pathlib,concurrent.futures
from PIL import Image
O=pathlib.Path(__file__).resolve().parents[1]/'assets/runtime'
ids=['wine_barrel_01','wooden_crate_01','painted_wooden_bench']
def get(url):return subprocess.check_output(['curl','-fLsS','--max-time','45','--retry','1',url])
def fetch(i):
 api=json.loads(get('https://api.polyhaven.com/files/'+i)); meta=api['gltf']['1k']['gltf']
 source={**{i+'_1k.gltf':meta},**meta['include']}
 def one(kv):
  name,m=kv;b=get(m['url']);assert len(b)==m['size'] and hashlib.md5(b).hexdigest()==m['md5'],name
  return name,b
 with concurrent.futures.ThreadPoolExecutor(max_workers=5) as e:d=dict(e.map(one,source.items()))
 g=json.loads(d[i+'_1k.gltf']);blob=bytearray(d[g['buffers'][0]['uri']])
 def align():
  while len(blob)%4:blob.append(0)
 for im in g['images']:
  uri=im.pop('uri'); raw=d[uri]; image=Image.open(io.BytesIO(raw)).convert('RGB');image.thumbnail((512,512),Image.Resampling.LANCZOS)
  out=io.BytesIO();image.save(out,format='JPEG',quality=89,subsampling=0,optimize=True);b=out.getvalue();align();im['bufferView']=len(g['bufferViews']);im['mimeType']='image/jpeg';g['bufferViews'].append({'buffer':0,'byteOffset':len(blob),'byteLength':len(b)});blob+=b
 align();g['buffers']=[{'byteLength':len(blob)}]
 j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
 glb=struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(blob))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(blob),b'BIN\x00')+blob
 dest=O/('ph-'+i+'.glb');dest.write_bytes(glb)
 tris=sum(g['accessors'][prim['indices']]['count']//3 for m in g['meshes'] for prim in m['primitives'])
 print(i,len(glb),tris,flush=True)
 return {'id':i,'modelPage':'https://polyhaven.com/a/'+i,'license':'CC0-1.0','licensePage':'https://polyhaven.com/license','inputs':[{'name':k,'url':m['url'],'md5':m['md5'],'bytes':m['size']} for k,m in source.items()],'file':str(dest.relative_to(O.parents[1])),'sha256':hashlib.sha256(glb).hexdigest(),'bytes':len(glb),'triangles':tris,'textureProcess':'Original geometry/UVs/normals/material slots unchanged; source 1K JPG maps resampled to 512 with Lanczos, JPEG q89 4:4:4, embedded in GLB.'}
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as e:res=list(e.map(fetch,ids))
(O/'ph-props-sources.json').write_text(json.dumps(res,indent=2)+'\n')
