"""Convert the attributed TRINIKZ Supra reduced GLB to Drive Maniac's 5 groups.

Rebase the author's exact optimized positions, normals and UVs by rigid rotation
and uniform scale, then merge identical materials per wheel/body to reduce draws.
Seven source texture payloads and all glTF PBR material settings are preserved.
Requirements NumPy+SciPy. Source supplied separately by the author on Sketchfab.
"""
import argparse, collections, copy, hashlib, json, struct
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation

parser=argparse.ArgumentParser();parser.add_argument('input',type=Path);parser.add_argument('output',type=Path);a=parser.parse_args()
raw=a.input.read_bytes(); size=struct.unpack_from('<I',raw,12)[0];src=json.loads(raw[20:20+size]);data=raw[28+size:]
assert src.get('extensionsUsed')==['KHR_materials_clearcoat','KHR_materials_emissive_strength','KHR_materials_specular']
names=['body','front-left','front-right','rear-left','rear-right']
# Raw GLB has its nose facing -Z. Y-up half-turn places source nose +Z.
roles={'Circle.001_':'front-right','Circle.005_':'front-left','Circle.003_':'rear-right','Circle.009_':'rear-left'}
flip=np.diag([-1,1,-1,1]);groups=collections.defaultdict(list);pivot={};tire={}
all_pos=[];head=[];tail=[]
def read(i):
    v=src['accessors'][i];view=src['bufferViews'][v['bufferView']]
    dt={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[v['componentType']]
    cols={'SCALAR':1,'VEC2':2,'VEC3':3}[v['type']]
    assert not view.get('byteStride') and not v.get('sparse')
    out=np.frombuffer(data,dtype=dt,count=v['count']*cols,offset=view.get('byteOffset',0)+v.get('byteOffset',0))
    return out.reshape(-1,cols) if cols>1 else out
def visit(i,parent,role,context=''):
    v=src['nodes'][i];name=v.get('name','')
    local=np.eye(4)
    assert 'matrix' not in v
    local[:3,:3]=Rotation.from_quat(v.get('rotation',[0,0,0,1])).as_matrix()*v.get('scale',[1,1,1])
    local[:3,3]=v.get('translation',[0,0,0]);m=parent@local
    for prefix,r in roles.items():
        if name.startswith(prefix):role=r;pivot[r]=m[:3,3].copy()
    # Standalone brake object is fixed to body, preserving original location.
    if name.startswith('Farol_'):context='headlamp'
    if name.startswith('LanternaGlass_'):context='taillamp'
    if 'mesh' in v:
        for p in src['meshes'][v['mesh']]['primitives']:
            assert p.get('mode',4)==4 and set(p['attributes'])=={'POSITION','NORMAL','TEXCOORD_0'}
            q=p['attributes'];pos=read(q['POSITION']).astype(np.float64)@m[:3,:3].T+m[:3,3]
            normal=read(q['NORMAL']).astype(np.float64)@np.linalg.inv(m[:3,:3])
            normal/=np.linalg.norm(normal,axis=1)[:,None];uv=read(q['TEXCOORD_0'])
            idx=read(p['indices']).astype(np.uint32) if 'indices' in p else np.arange(len(pos),dtype=np.uint32)
            assert len(idx)%3==0
            if np.linalg.det(m[:3,:3])<0:idx=idx.reshape(-1,3)[:,::-1].copy().ravel()
            groups[(role,p['material'])].append((pos,normal,uv,idx));all_pos.append(pos)
            if src['materials'][p['material']]['name']=='Pneu.001' and role!='body':tire[role]=pos
            if context=='headlamp':head.append(pos)
            if context=='taillamp':tail.append(pos)
    for child in v.get('children',[]):visit(child,m,role,context)
for i in src['scenes'][src.get('scene',0)]['nodes']:visit(i,flip,'body')
assert set(pivot)==set(names[1:])==set(tire)
mins=np.min([p.min(0) for p in all_pos],axis=0);maxs=np.max([p.max(0) for p in all_pos],axis=0)
factor=4.4/(maxs[2]-mins[2]); center=np.array([(pivot['front-left'][0]+pivot['front-right'][0]+pivot['rear-left'][0]+pivot['rear-right'][0])/4,mins[1],np.mean([p[2] for p in pivot.values()])])
transform=lambda p:(p-center)*factor
bounds=np.array([transform(mins),transform(maxs)])
# Wheels must rotate about the tilted axle, not an approximate horizontal axis.
axes={};radii={}
for role,p in tire.items():
    x=transform(p)-transform(pivot[role])
    cov=np.cov(x.T);_,vecs=np.linalg.eigh(cov);ax=vecs[:,0];ax*=np.sign(ax[0]);axes[role]=ax.tolist()
    radial=x-(x@ax)[:,None]*ax
    radii[role]=float(np.quantile(np.linalg.norm(radial,axis=1),.99))
out={'asset':{'version':'2.0','generator':'Drive Maniac / TRINIKZ source optimization','copyright':'Toyota Supra DEKZTRAX [34] by TRINIKZ under CC BY-NC 4.0'},'extensionsUsed':src['extensionsUsed'],'scene':0,'scenes':[{'nodes':list(range(5))}],'nodes':[],'materials':copy.deepcopy(src['materials']),'meshes':[],'textures':copy.deepcopy(src['textures']),'images':[],'samplers':copy.deepcopy(src['samplers']),'accessors':[],'bufferViews':[],'buffers':[]}
blob=bytearray()
def add_view(b,target=None):
    while len(blob)%4:blob.append(0)
    entry={'buffer':0,'byteOffset':len(blob),'byteLength':len(b)}
    if target:entry['target']=target
    blob.extend(b);out['bufferViews'].append(entry);return len(out['bufferViews'])-1
def add_acc(arr,kind,ctype,target,need_bounds=False):
    arr=np.ascontiguousarray(arr)
    acc={'bufferView':add_view(arr.tobytes(),target),'componentType':ctype,'count':len(arr),'type':kind}
    if need_bounds:acc.update(min=arr.min(0).tolist(),max=arr.max(0).tolist())
    out['accessors'].append(acc);return len(out['accessors'])-1
for name in names:
    p=transform(pivot[name]) if name!='body' else np.zeros(3)
    out['nodes'].append({'name':name,'translation':p.tolist(),'children':[]})
    mesh={'name':name,'primitives':[]}
    for (role,mat),parts in groups.items():
        if role!=name:continue
        positions=[];normals=[];uvs=[];indices=[];offset=0
        for pos,normal,uv,idx in parts:
            positions.append((transform(pos)-p).astype('<f4'));normals.append(normal.astype('<f4'));uvs.append(uv);indices.append(idx+offset);offset+=len(pos)
        positions=np.concatenate(positions);normals=np.concatenate(normals);uvs=np.concatenate(uvs);indices=np.concatenate(indices)
        if len(positions)<=65536:indices=indices.astype('<u2');itype=5123
        else:indices=indices.astype('<u4');itype=5125
        mesh['primitives'].append({'material':mat,'attributes':{'POSITION':add_acc(positions,'VEC3',5126,34962,True),'NORMAL':add_acc(normals,'VEC3',5126,34962),'TEXCOORD_0':add_acc(uvs,'VEC2',5126,34962)},'indices':add_acc(indices,'SCALAR',itype,34963)})
    out['meshes'].append(mesh)
# Distinct child nodes avoid GLTFLoader renaming the top-level named groups.
merged=out['meshes'];out['meshes']=[]
for index,m in enumerate(merged):
    for k,p in enumerate(m['primitives']):
        child=len(out['nodes']);part=f'{names[index]} material {k}'
        out['nodes'][index]['children'].append(child)
        out['nodes'].append({'name':part,'mesh':len(out['meshes'])})
        out['meshes'].append({'name':part+' geometry','primitives':[p]})
for img in src['images']:
    v=src['bufferViews'][img['bufferView']];off=v.get('byteOffset',0)
    dest=copy.deepcopy(img);dest['bufferView']=add_view(data[off:off+v['byteLength']]);out['images'].append(dest)
while len(blob)%4:blob.append(0)
out['buffers']=[{'byteLength':len(blob)}]
jbytes=json.dumps(out,separators=(',',':')).encode();jbytes+=b' '*((-len(jbytes))%4)
glb=struct.pack('<4sIIII',b'glTF',2,12+8+len(jbytes)+8+len(blob),len(jbytes),0x4e4f534a)+jbytes+struct.pack('<II',len(blob),0x004e4942)+blob
a.output.write_bytes(glb)
# Match visible lens geometry, not an arbitrary GT3 mount.
def lights(samples):
    arr=transform(np.concatenate(samples));result=[]
    for side in [-1,1]:
        pts=arr[arr[:,0]*side>0]
        assert len(pts)
        result.append(np.median(pts,axis=0).tolist())
    return result
headlights=lights(head);taillights=lights(tail)
count=sum(out['accessors'][p['indices']]['count']//3 for m in out['meshes'] for p in m['primitives'])
assert count==sum(len(idx)//3 for lst in groups.values() for _,_,_,idx in lst)
manifest={'id':'supra','name':'Toyota Supra DEKZTRAX #34','file':a.output.name,'dimensions':(bounds[1]-bounds[0]).tolist(),'bounds':bounds.tolist(),'wheelPivots':{n:transform(pivot[n]).tolist() for n in names[1:]},'wheelAxes':axes,'wheelRadii':radii,'headlights':headlights,'taillights':taillights,'paintMaterials':[],'atlasPaintMaterials':[],'paintMode':'authored-locked','lockedLivery':True,'triangles':count,'vertices':sum(out['accessors'][p['attributes']['POSITION']]['count'] for m in out['meshes'] for p in m['primitives']),'draws':sum(len(m['primitives']) for m in out['meshes']),'bytes':len(glb),'sha256':hashlib.sha256(glb).hexdigest(),'sourcePackSha256':hashlib.sha256(raw).hexdigest(),'sourceURL':'https://sketchfab.com/3d-models/toyota-supra-dekztrax-34-d86f2a93aaac4a79ac06c7f790255de6','author':'TRINIKZ','license':'CC BY-NC 4.0','scale':factor}
print(json.dumps(manifest,indent=2))
