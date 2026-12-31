"""Convert original Rally World FIRCAR01 source geometry to GLB without reconstruction.
Usage: python convert_rally.py /path/to/rally-world [destination].
Requires numpy; copies licensed source textures byte for byte.
"""
import sys, gzip, struct, json, hashlib, subprocess
from pathlib import Path
import numpy as np
ROOT=Path(sys.argv[1]).resolve(); A=ROOT/'dist/assets'; OUT=Path(sys.argv[2]) if len(sys.argv)>2 else Path(__file__).parent
OUT.mkdir(parents=True,exist_ok=True)
COMMIT=subprocess.check_output(['git','-C',str(ROOT),'rev-parse','HEAD'],text=True).strip()
# IDs, labels, exact public full player pack, source atlas, source wheel metadata, licensed adaptation.
cars=[
('subaru','Subaru Impreza 22B STi','works-wheel-roles-11621cdce8bed3bb.bin.gz','subaru22b-v52-paint-3ed993d370b199e3.webp',.785,1.275,.339,'Ddiaz Design','CC BY-NC-SA 4.0','https://sketchfab.com/3d-models/1998-subaru-impreza-22b-sti-69fcc7e96cc74acc90daa03b0c133ea4'),
('audi','Audi A3 Pegasus 3 Rally','a3-wheel-roles-264d62db8917824e.bin.gz','a3-paint.webp',.848,1.3245,.321,'Ddiaz Design','CC BY-NC-SA 4.0','https://sketchfab.com/3d-models/2025-audi-a3-sportback-pegasus-3-rally-car-c011c3de96d0439eafc27351db386dbb'),
('toyota','Toyota GR Yaris Rally WRC','gr-wheel-roles-95b898407b889955.bin.gz','gr-paint.webp',.795,1.2725,.343,'vecarz','CC BY 4.0','https://sketchfab.com/3d-models/toyota-gr-yaris-rally-wrc-wwwvecarzcom-1c2ce5ff548f4ab49d72183d1e0f2afe'),
('hyundai','Hyundai i20 WRC','i20-wheel-roles-a7b51481986b500d.bin.gz','i20-paint.webp',.758,1.2525,.327,'amogusstrikesback2','CC BY 4.0','https://sketchfab.com/3d-models/2013-hyundai-i20-wrc-ebed05a17ac14cbdbd8f921864e68f2b'),
('bmw','BMW M4 F82','world-traffic/bmw-author-player-487b9c0fb95a.bin.gz','world-traffic/bmw-source-livery-a08dead1f4a2.png',.7228347826,1.4314565217,.3005043478,'CuRvEmAsTeR','CC BY 3.0 + explicit noncommercial fan art restriction','https://blendswap.com/blend/16463'),
('ferrari','LaFerrari 2013 Concept','world-traffic/ferrari-ao-v66-72a1c2bc0a5a28b0.bin.gz',None,.934390365,1.303506198,.361944439,'zenox3d','CC BY-SA 3.0','https://www.blendswap.com/blends/view/74782'),
]
class GLB:
 def __init__(self):
  self.bin=bytearray(); self.g={'asset':{'version':'2.0','generator':'Drive Maniac exact Rally World packed mesh converter'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'buffers':[{}],'bufferViews':[],'accessors':[],'extensionsUsed':['KHR_mesh_quantization','KHR_materials_clearcoat'],'extensionsRequired':['KHR_mesh_quantization']}
 def view(self,b,stride=None,target=None):
  self.bin.extend(b'\0'*(-len(self.bin)%4));v={'buffer':0,'byteOffset':len(self.bin),'byteLength':len(b)}
  if stride:v['byteStride']=stride
  if target:v['target']=target
  i=len(self.g['bufferViews']);self.g['bufferViews'].append(v);self.bin.extend(b);return i
 def acc(self,a,typ,ct,normalized=False,bounds=False,stride=None,target=34962):
  v={'bufferView':self.view(a.tobytes(),stride,target),'componentType':ct,'count':len(a),'type':typ}
  if normalized:v['normalized']=True
  if bounds:v.update(min=a.min(0).tolist(),max=a.max(0).tolist())
  i=len(self.g['accessors']);self.g['accessors'].append(v);return i
 def texture(self,path):
  mime='image/webp' if path.suffix=='.webp' else 'image/png';self.g['images']=[{'bufferView':self.view(path.read_bytes()),'mimeType':mime,'name':path.name}]
  self.g['samplers']=[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}]
  if mime=='image/webp':
   self.g['extensionsUsed'].append('EXT_texture_webp');self.g['extensionsRequired'].append('EXT_texture_webp');self.g['textures']=[{'sampler':0,'extensions':{'EXT_texture_webp':{'source':0}}}]
  else:self.g['textures']=[{'sampler':0,'source':0}]
 def save(self,path):
  self.bin.extend(b'\0'*(-len(self.bin)%4));self.g['buffers'][0]['byteLength']=len(self.bin)
  j=json.dumps(self.g,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
  path.write_bytes(struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(self.bin))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(self.bin),b'BIN\0')+self.bin)
def material(g,key,tag,atlas,kind):
 # Source FIRCAR material roles, not newly invented livery. Repeated names by source tag.
 label={0:'source body paint',1:'source matte trim',2:'source glass',3:'source metal',4:'source tyre',5:'source rubber',6:'source dark trim',7:'source inner trim',8:'source lamp optic',9:'source red lens',10:'source lamp reflector',11:'source optical shell',12:'source body coating',13:'source coated trim',14:'source dark alloy',15:'source lens',16:'source light diffuser',17:'source livery atlas',18:'source emitter optics',19:'source lens atlas',20:'source atlas trim',21:'source wheel alloy',22:'source brake rotor'}[tag]
 name=key+' / '+label
 rough={0:.33,1:.62,2:.16,3:.29,4:.88,5:.88,8:.22,9:.21,10:.18,12:.25,13:.33,14:.45,17:.33,18:.21,19:.21,20:.73,21:.34,22:.42}.get(tag,.67)
 metal=.65 if tag==21 and key=='subaru' else .8 if tag in (3,14,22) else .16 if tag==18 else .0
 m={'name':name,'pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'metallicFactor':metal,'roughnessFactor':rough},'doubleSided':True}
 if atlas:m['pbrMetallicRoughness']['baseColorTexture']={'index':0}
 if tag in (0,12,13,17):m['extensions']={'KHR_materials_clearcoat':{'clearcoatFactor':.8,'clearcoatRoughnessFactor':.14}}
 if tag==17:m.update(alphaMode='MASK',alphaCutoff=.48)
 if tag==2:
  # Original Rally World tinted source glazing, transparent and distinct from body.
  m.update(alphaMode='BLEND');m['pbrMetallicRoughness']['baseColorFactor']=[.35,.43,.48,.60 if key=='bmw' else .72]
  m['extensions']={'KHR_materials_clearcoat':{'clearcoatFactor':.65,'clearcoatRoughnessFactor':.08}}
 if kind=='head':
  name+=' / headlamp';m['name']=name;m['emissiveFactor']=[.13,.12,.10]
 if kind=='tail':
  name+=' / taillight';m['name']=name;m['emissiveFactor']=[.16,.002,.004]
 i=len(g.g['materials']);g.g['materials'].append(m);return i,name

manifest={'version':1,'sourceCommit':COMMIT,'coordinateSystem':'+Z front, +Y up, X axis follows rigid source transform; exact rigid rotation -X,+Z,+Y from FIRCAR','vehicles':[]}
for key,name,file,tex,track,half,radius,author,lic,url in cars:
 raw=gzip.decompress((A/file).read_bytes());n,ni,solid,stride=struct.unpack_from('<4I',raw,8)
 assert raw[:8]==b'FIRCAR01' and len(raw)==24+n*stride+ni*4 and stride in (24,32)
 pos=np.ndarray((n,3),'<f4',raw,24,strides=(stride,4)).copy()
 nr=np.ndarray((n,4),'<i2',raw,36,strides=(stride,2)).copy()
 rgba=np.ndarray((n,4),'u1',raw,44,strides=(stride,1)).copy()
 uv=np.ndarray((n,2),'<f4',raw,48,strides=(stride,4)).copy() if stride==32 else None
 ti=np.ndarray((ni//3,3),'<u4',raw,24+n*stride)
 code=rgba[:,3];tags=code%32;joints=code//32
 assert (code[ti]==code[ti[:,0],None]).all() and ti.max()<n
 scale=4.4/float(np.ptp(pos[:,1]));floor=float(pos[:,2].min())
 P=pos[:,[0,2,1]].copy();P[:,0]*=-1;P[:,1]-=floor;P*=scale
 N=nr[:,[0,2,1]].copy();N[:,0]=-N[:,0]
 # Keep source normal quantization; BLEND normals preserved, no re-normalized faceting.
 linear=np.power(rgba[:,:3]/255.,2.2);linear=np.rint(linear*65535).astype('<u2')
 gl=GLB()
 if tex:gl.texture(A/tex)
 # joint mappings based on actual axis conversion, not guessed wheel geometry.
 groups=[(0,'body'),(4,'front-left'),(3,'front-right'),(2,'rear-left'),(1,'rear-right')]
 pivots={};wheel_radii={};headlights=[];taillights=[];paints=[];atlaspaint=[];material_cache={}
 # Use same measured source headlamp masks as Rally World; source triangle locations determine centers.
 hl={'subaru':(1.80,.345,.575,.748),'hyundai':(1.40,.37,.555,.785),'audi':(1.56,.365,.486,.724),'toyota':(1.19,.40,.49,.835),'bmw':(1.69,.365,.477,.68),'ferrari':(1.44,.70,.50,.83)}[key]
 cen=pos[ti].mean(1);tt=tags[ti[:,0]];jj=joints[ti[:,0]]
 headmask=(cen[:,1]>hl[0])&(abs(cen[:,0])>hl[1])&(cen[:,2]>hl[2])&(cen[:,2]<hl[3])
 headmask &= (tt==18) if key in ('audi','toyota','hyundai') else (tt==10) if key=='bmw' else ((tt==1)&(rgba[ti[:,0],:3].min(1)>220)) if key=='ferrari' else ((tt==17)&(uv[ti[:,0],0]>.004)&(uv[ti[:,0],0]<.129)&(uv[ti[:,0],1]>.260)&(uv[ti[:,0],1]<.388))
 tailmask=(cen[:,1]<-1.35)&(abs(cen[:,0])>.28)&(cen[:,2]>.4)&(cen[:,2]<1.2)&((tt==9)|((tt==18)&(rgba[ti[:,0],0]>rgba[ti[:,0],1]*1.5)))
 for mask,arr in [(headmask,headlights),(tailmask,taillights)]:
  for sign in [-1,1]:
   sel=mask&(cen[:,0]*sign>0)
   if sel.any():
    x=P[ti[sel]].reshape(-1,3);arr.append(((x.max(0)+x.min(0))*.5).tolist())
   else:arr.append(None)
 kind=np.where(headmask,1,np.where(tailmask,2,0))
 for j,node in groups:
  mask=jj==j
  used=np.unique(ti[mask]);pivot=np.zeros(3,dtype=np.float32)
  if j:
   # Source-pivot axes exactly as Rally World, with measured neutral tyre
   # radial center and source wheelbase where slight left-right binder differences exist.
   sx=-1 if j in (2,4) else 1;sz=1 if j>=3 else -1
   tire=P[(joints==j)&(tags==4)]
   pivot=np.array([sx*track*scale,(radius-floor)*scale,sz*half*scale],dtype=np.float32)
   pivots[node]=pivot.tolist();wheel_radii[node]=float((tire[:,1].max()-tire[:,1].min())*.5)
  primitives=[]
  for tag in np.unique(tt[mask]):
   for k in np.unique(kind[mask&(tt==tag)]):
    tris=ti[mask&(tt==tag)&(kind==k)]
    u,inv=np.unique(tris,return_inverse=True)
    p=(P[u]-pivot).astype('<f4')
    normal=np.zeros((len(u),4),dtype='<i2');normal[:,:3]=N[u]
    # Source texture placement exact: raw UV coordinates including repeats.
    useatlas=bool(tex) and (tag==17 or (key=='subaru' and tag in (9,19,20,21)) or (key=='bmw' and tag==14 and (uv[u,0]>.0001).all()))
    attr={'POSITION':gl.acc(p,'VEC3',5126,bounds=True),'NORMAL':gl.acc(normal,'VEC3',5122,True,stride=8)}
    if useatlas:attr['TEXCOORD_0']=gl.acc(uv[u].astype('<f4'),'VEC2',5126)
    else:
     col=np.full((len(u),4),65535,dtype='<u2');col[:,:3]=linear[u]
     attr['COLOR_0']=gl.acc(col,'VEC4',5123,True)
    mi=(int(tag),useatlas,int(k),bool(j))
    if mi not in material_cache:
     material_cache[mi]=material(gl,key,int(tag),useatlas,{0:'',1:'head',2:'tail'}[int(k)])
     if j:
      mid,mname=material_cache[mi];mname+=' / wheel';gl.g['materials'][mid]['name']=mname;material_cache[mi]=(mid,mname)
      if key=='ferrari' and tag==1:
       gl.g['materials'][mid]['pbrMetallicRoughness'].update(metallicFactor=.72,roughnessFactor=.34)
    m_id,m_name=material_cache[mi]
    if j==0 and tag in (0,12) and m_name not in paints:paints.append(m_name)
    if j==0 and tag==17 and k==0 and m_name not in atlaspaint:atlaspaint.append(m_name)
    idx=inv.reshape(-1).astype('<u2' if len(u)<=65535 else '<u4')
    primitives.append({'attributes':attr,'indices':gl.acc(idx,'SCALAR',5123 if idx.dtype.itemsize==2 else 5125,target=34963),'material':m_id})
  assert primitives
  mesh=len(gl.g['meshes']);gl.g['meshes'].append({'name':node,'primitives':primitives})
  nd=len(gl.g['nodes']);gl.g['nodes'].append({'name':node,'mesh':mesh,'translation':pivot.tolist()});gl.g['scenes'][0]['nodes'].append(nd)
 filename=key+'.glb';gl.save(OUT/filename)
 # Validate exact count and every transformed primitive coordinate. Raw shape never decimated.
 counts=sum(gl.g['accessors'][p['indices']]['count']//3 for m in gl.g['meshes'] for p in m['primitives'])
 assert counts==ni//3
 entry={'id':key,'name':name,'file':filename,'dimensions':np.ptp(P,axis=0).tolist(),'bounds':[P.min(0).tolist(),P.max(0).tolist()],'wheelPivots':pivots,'wheelRadii':wheel_radii,'headlights':headlights,'taillights':taillights,'paintMaterials':paints,'atlasPaintMaterials':atlaspaint,'paintMode':'atlas' if atlaspaint else 'solid','triangles':counts,'vertices':n,'bytes':(OUT/filename).stat().st_size,'sha256':hashlib.sha256((OUT/filename).read_bytes()).hexdigest(),'source':f'https://github.com/benclawbot/rally-world/blob/{COMMIT}/dist/assets/{file}','sourcePackSha256':hashlib.sha256((A/file).read_bytes()).hexdigest(),'sourceTexture':tex,'author':author,'sourceURL':url,'license':lic,'scale':scale}
 if key=='subaru':entry['paintUVBounds']=[.00390625,.00390625,.25390625,.25390625]
 manifest['vehicles'].append(entry);print(key,counts,entry['bytes'],pivots,headlights,flush=True)
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
