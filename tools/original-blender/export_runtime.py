"""Reproducible runtime geometry exporter. User-supplied GT3 shape kept exact at close range."""
import bpy,math,json,os,random,numpy as np
from mathutils import Vector,noise
D=os.path.dirname(__file__);OUT=os.path.join(D,'../runtime');os.makedirs(OUT,exist_ok=True)
S=bpy.context.scene
def deselect():bpy.ops.object.select_all(action='DESELECT')
def export(path,objects,instances=False):
 deselect()
 for o in objects:o.hide_set(False);o.select_set(True)
 kwargs=dict(filepath=os.path.join(OUT,path),export_format='GLB',use_selection=True,export_yup=True,export_materials='EXPORT',export_animations=False,export_apply=False)
 props=bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
 if 'export_gpu_instances' in props:kwargs['export_gpu_instances']=instances
 bpy.ops.export_scene.gltf(**kwargs)
# Existing full-geometry merged source, every face retained. Split only by rotating wheel group.
src=next(o for o in S.objects if o.name.startswith('Linked racing GT3 preview'));m=src.data
wheel_idx=[i for i,mat in enumerate(m.materials) if 'rubber' in mat.name.lower() or 'forged wheels' in mat.name.lower()]
wheel_faces={k:[] for k in ['front-left','front-right','rear-left','rear-right']};body=[]
for f in m.polygons:
 c=f.center;name=m.materials[f.material_index].name
 iswheel=f.material_index in wheel_idx or ('Machined metal' in name and abs(c.x)>.52 and abs(c.y)>.82 and c.z<.73)
 if iswheel:
  key=('front' if c.y<0 else 'rear')+'-'+('left' if c.x<0 else 'right');wheel_faces[key].append(f.index)
 else:body.append(f.index)
parts=[]
def simple_material(old):
 ma=bpy.data.materials.new('Runtime '+old.name);ma.use_nodes=True;p=ma.node_tree.nodes.get('Principled BSDF');orig=old.node_tree.nodes.get('Principled BSDF') if old.use_nodes else None
 p.inputs['Base Color'].default_value=old.diffuse_color
 if orig:
  for key in ['Roughness','Metallic','Coat Weight','Coat Roughness','Transmission Weight','IOR','Alpha']:
   if key in orig.inputs and key in p.inputs:p.inputs[key].default_value=orig.inputs[key].default_value
 # Car paint tint and stripes provided through per-instance shader. Glass opaque-tinted for mobile efficiency.
 if 'clearcoated race livery' in old.name:p.inputs['Base Color'].default_value=(1,1,1,1);p.inputs['Coat Weight'].default_value=.95;p.inputs['Roughness'].default_value=.30
 if 'glass' in old.name.lower() or 'lens' in old.name.lower():p.inputs['Transmission Weight'].default_value=0
 return ma
mats=[simple_material(ma) for ma in m.materials]
def makepart(name,ids,pivot):
 remap={};verts=[];faces=[];mi=[];sm=[]
 for i in ids:
  f=m.polygons[i];face=[]
  for k in f.vertices:
   if k not in remap:remap[k]=len(verts);verts.append(tuple(m.vertices[k].co-Vector(pivot)))
   face.append(remap[k])
  faces.append(face);mi.append(f.material_index);sm.append(f.use_smooth)
 data=bpy.data.meshes.new('Exact '+name);data.from_pydata(verts,[],faces);data.update();o=bpy.data.objects.new(name,data);S.collection.objects.link(o);o.location=pivot
 # use only occupied material slots, avoiding empty render groups
 order=sorted(set(mi));mp={a:i for i,a in enumerate(order)}
 for i in order:data.materials.append(mats[i])
 for f,i,s in zip(data.polygons,mi,sm):f.material_index=mp[i];f.use_smooth=s
 return o
parts.append(makepart('body',body,(0,0,0)))
pivots={}
for name,ids in wheel_faces.items():
 ids0=[i for i in ids if m.polygons[i].material_index in wheel_idx];v=np.array([m.vertices[j].co[:] for i in ids0 for j in m.polygons[i].vertices]);p=(v.min(0)+v.max(0))*.5;pivots[name]=p.tolist();parts.append(makepart(name,ids,p))
assert sum(len(o.data.polygons) for o in parts)==len(m.polygons)
export('gt3-high.glb',parts)
# Distance-only detail LOD; original exact geometry is retained as high detail and selected for close zoom.
low=[]
for part in parts:
 o=part.copy();o.data=part.data.copy();S.collection.objects.link(o);o.name=part.name+'-far';d=o.modifiers.new('Distance-only silhouette LOD','DECIMATE');d.ratio=.26 if part.name=='body' else .20;bpy.context.view_layer.objects.active=o;deselect();o.select_set(True);bpy.ops.object.modifier_apply(modifier=d.name);low.append(o)
export('gt3-far.glb',low)
json.dump({'source_faces':len(m.polygons),'high_faces':sum(len(o.data.polygons) for o in parts),'far_faces':sum(len(o.data.polygons) for o in low),'wheel_pivots_blender':pivots,'source':'User-provided Porsche 911 GT3, ChevroletSS, Sketchfab CC BY 4.0 listing; original geometry high detail'},open(os.path.join(OUT,'gt3.json'),'w'))
print('CAR EXPORT',len(m.polygons),sum(len(o.data.polygons) for o in low),flush=True)
# Terrain / authored road. Convert offline procedural shaders to reproducible vertex colors and normal PBR.
selected=[];fall_paths=[]
prefixes=('Sculpted connected cliff terraces','Hero road','Thick cast concrete slab','Wide raised rounded racing curbs','Wide charcoal bumper wall','Layered old tyre drift marks','Checkered starting line','Crest warning band','Structural bridge pier','Linked cliff outcrop','Submerged shore pebble','Real shallow beach stones','Dense grass groundcover','Dense flowering meadow','Coastal railway','Linked railway sleeper','Rail causeway support','Train main body','Train red waist stripe','Train charcoal roof','Train passenger window','Train black bogie','Train cab windscreen','Spectator viewing terrace','Fence post','Terrace fence','Spectator body','Spectator head','Festival flag pole','Vivid waving flag','Terrain conformed animated waterfall','Plunge pool clear free surface','Flowing river beneath raised crossing','Organic shoreline froth')
R=random.Random(292)
# Terrain diffuse colors blend slope and depth from the original material logic.
land=S.objects['Sculpted connected cliff terraces and coast'];me=land.data
if me.color_attributes.get('COLOR_0'):me.color_attributes.remove(me.color_attributes['COLOR_0'])
col=me.color_attributes.new(name='COLOR_0',type='FLOAT_COLOR',domain='POINT')
for v,c in zip(me.vertices,col.data):
 x,y,z=v.co;normal=v.normal.z;g=max(0,min(1,(normal-.38)/.39));g=g*g*(3-2*g);n=noise.fractal(Vector((x*.34,y*.34,z*.17)),1.1,2,3);n=max(0,min(1,.5+n*.34));grass=(.075+n*.11,.155+n*.22,.023+n*.057);stone=(.065+n*.085,.060+n*.075,.052+n*.062);t=max(0,min(1,(z+.2)/2.5));deep=max(0,min(1,(z+2.5)/2.4));sand=(.045*(1-deep)+.66*deep,.16*(1-deep)+.55*deep,.17*(1-deep)+.30*deep)
 c.color=tuple((grass[k]*g+stone[k]*(1-g))*t+sand[k]*(1-t) for k in range(3))+(1,)
ma=bpy.data.materials.new('Hero terrain vertex color');ma.use_nodes=True;pr=ma.node_tree.nodes.get('Principled BSDF');pr.inputs['Base Color'].default_value=(1,1,1,1);pr.inputs['Roughness'].default_value=.92;v=ma.node_tree.nodes.new('ShaderNodeVertexColor');v.layer_name='COLOR_0';ma.node_tree.links.new(v.outputs['Color'],pr.inputs['Base Color']);me.materials.clear();me.materials.append(ma)
# Preserve the shared tree mesh as seven individual source prototypes + instancing transforms.
tree_objs=[o for o in S.objects if o.name.startswith('Instanced botanical')]
trees={};trans={}
for o in tree_objs:
 k=o.name.split('.')[0].split()[-1]
 if k not in trees:
  proto=bpy.data.objects.new('Botanical-'+k,o.data);S.collection.objects.link(proto);trees[k]=proto;trans[k]=[]
 trans[k].append({'p':[o.location.x,o.location.z,-o.location.y],'s':[o.scale.x,o.scale.z,o.scale.y],'yaw':o.rotation_euler.z})
# Use original geometry and original material colors, no generated flattened foliage texture.
for o in list(S.objects):
 if o.type in ('MESH','CURVE') and o.name.startswith(prefixes):
  # export curve geometry with modifiers evaluated (rail, fence); static only.
  if o.type=='CURVE':
   dg=bpy.context.evaluated_depsgraph_get();data=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg);q=bpy.data.objects.new(o.name+' mesh',data);S.collection.objects.link(q);q.matrix_world=o.matrix_world;o=q
  if o.name.startswith('Terrain conformed animated waterfall'):
   a=o.data.vertices;rows=len(a)//36;fall_paths.append([[float(a[j*36+17].co.x),float(a[j*36+17].co.z),float(-a[j*36+17].co.y)] for j in range(rows)])
  selected.append(o)
# Avoid glTF procedural shaders unsupported; retain names, diffuse PBR base and material slots for runtime shaders.
seen=set()
for o in selected+list(trees.values()):
 for mat in o.data.materials:
  if not mat or mat.name in seen or mat.name=='Hero terrain vertex color':continue
  seen.add(mat.name)
  if not mat.use_nodes:continue
  p=mat.node_tree.nodes.get('Principled BSDF')
  if not p:continue
  for key in ['Base Color','Roughness','Normal','Metallic','Transmission Weight','Emission Strength','Emission Color']:
   if key in p.inputs:
    for link in list(p.inputs[key].links):mat.node_tree.links.remove(link)
  p.inputs['Base Color'].default_value=mat.diffuse_color
  if 'water' in mat.name.lower() or 'river' in mat.name.lower():p.inputs['Transmission Weight'].default_value=0
# road solidify needs to be included via evaluated mesh for real slab. export modifier evaluation for selected only.
# Convert road modifiers including solidify before export, leave shared scene parts as-is.
for i,o in enumerate(selected):
 if o.type=='MESH' and o.modifiers and not o.name.startswith(('Linked cliff','Submerged','Real shallow')):
  # Preserve width and bank; evaluate geometric modifiers and baked transforms only.
  dg=bpy.context.evaluated_depsgraph_get();data=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg);q=bpy.data.objects.new(o.name+' runtime',data);S.collection.objects.link(q);q.matrix_world=o.matrix_world;selected[i]=q
# Split large scenery assets to avoid upload-size limits; glTF GPU instancing where actual shared object data exist.
export('hero-course.glb',[o for o in selected if o.name.startswith(('Hero road','Thick cast','Wide raised','Wide charcoal','Layered old','Checkered','Crest','Structural','Sculpted'))],False)
props=[o for o in selected if not o.name.startswith(('Hero road','Thick cast','Wide raised','Wide charcoal','Layered old','Checkered','Crest','Structural','Sculpted','Terrain conformed','Plunge pool','Flowing river','Organic shoreline'))]
export('hero-props.glb',props,True)
export('hero-water.glb',[o for o in selected if o.name.startswith(('Terrain conformed','Plunge pool','Flowing river','Organic shoreline'))],False)
export('hero-botanical.glb',list(trees.values()),False)
json.dump({'trees':trans,'waterfall_paths':fall_paths},open(os.path.join(OUT,'hero-scene.json'),'w'),separators=(',',':'))
# Pull packed HDRI from original user-approved source; leave source geometry and source assets private.
img=next((i for i in bpy.data.images if 'meadow_2' in i.name),None)
if img and img.packed_file:open(os.path.join(OUT,'meadow_2_2k.hdr'),'wb').write(img.packed_file.data)
print('SCENE EXPORT',len(selected),len(tree_objs),len(fall_paths),flush=True)
