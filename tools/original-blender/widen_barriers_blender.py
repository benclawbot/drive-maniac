import bpy,json,os,math
from mathutils import Vector
D=os.path.dirname(__file__);S=bpy.context.scene
data=json.load(open(os.path.join(D,'cascade-barriers.json')))
def mat(name,c,rough=.69,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;m.diffuse_color=(*c,1);return m
rail=mat('Brushed galvanized safety rail',(.17,.20,.23),.46,.62)
rub=mat('Recessed dark rubbing channel',(.047,.055,.06),.68,.15)
post=mat('Weathered post grey steel',(.21,.23,.24),.52,.58)
reflector=mat('Vermilion reflector',(.78,.055,.01),.24,.13)
groove=mat('Kerb expansion joint',(.15,.14,.125),.84)
deck=bpy.data.materials.get('Concrete deck')
for name in ['Brushed galvanized safety rail','Weathered post grey steel']:
 m=bpy.data.materials[name];n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF');geo=n.new('ShaderNodeNewGeometry');t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=23;t.inputs['Detail'].default_value=4;l.new(geo.outputs['Position'],t.inputs['Vector']);b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.22;b.inputs['Distance'].default_value=.025;l.new(t.outputs['Fac'],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal']);r=n.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.35;r.inputs['To Max'].default_value=.66;l.new(t.outputs['Fac'],r.inputs['Value']);l.new(r.outputs['Result'],p.inputs['Roughness'])
# Replace thin tubes and original narrow curb strip; retain race road, environment, cars.
for o in list(S.objects):
 if o.name.startswith('Smooth black barrier') or o.name.startswith('Red and white painted curbs'):bpy.data.objects.remove(o,do_unlink=True)
def obj(name,d,materials,colors=None):
 m=bpy.data.meshes.new(name);m.from_pydata([(x,-z,y) for x,y,z in d['vertices']],[],d['quads']);m.update();o=bpy.data.objects.new(name,m);S.collection.objects.link(o)
 for ma in materials:m.materials.append(ma)
 if colors:
  for f,c in zip(m.polygons,colors):f.material_index=c
 return o
for k,d in data['meshes'].items():
 o=obj('Wide barrier '+k,d,[deck if k=='concrete' else rub if k.startswith('rub') else rail])
 if k!='concrete':
  # Keep contour smooth along the road; the cross section remains visibly rolled.
  for f in o.data.polygons:f.use_smooth=True
  o.data.set_sharp_from_angle(angle=math.radians(35))
for s,d in data['curbs'].items():obj('Wide painted kerb '+s,d,[bpy.data.materials['Curb red'],bpy.data.materials['Curb ivory']],d['colors'])
def shared_boxes(key,dim,ma,bevel):
 bpy.ops.mesh.primitive_cube_add(size=1)
 o=bpy.context.object;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 m=o.modifiers.new('Rolled edges','BEVEL');m.width=bevel;m.segments=2;bpy.ops.object.modifier_apply(modifier=m.name)
 o.data.materials.append(ma);mesh=o.data;bpy.data.objects.remove(o,do_unlink=True)
 for x,y,z,yaw in data[key]:
  o=bpy.data.objects.new('Barrier '+key,mesh);S.collection.objects.link(o);o.location=(x,-z,y);o.rotation_euler.z=yaw
shared_boxes('posts',(.72,.17,.93),post,.035)
shared_boxes('reflectors',(.065,.20,.115),reflector,.018)
shared_boxes('seams',(1.15,.025,.012),groove,.003)
# Matching previous road-detail shot.
S.cycles.samples=40;S.cycles.use_denoising=False;S.render.filepath=os.path.join(D,'Cascade-wide-barriers.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-GT3-wide-barriers.blend'));bpy.ops.render.render(write_still=True)
cam=S.camera;focus=Vector((8,19,14.4));cam.location=focus+Vector((4,-15,17));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=48;S.render.filepath=os.path.join(D,'Cascade-wide-barriers-zoom.png');bpy.ops.render.render(write_still=True)
