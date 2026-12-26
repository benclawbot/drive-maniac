"""Create and render an improved race-road slice; leaves supplied car meshes intact."""
import bpy, json, math, os
from mathutils import Vector
D=os.path.dirname(__file__);S=bpy.context.scene
data=json.load(open(os.path.join(D,'cascade-wear.json')))
def V(p):return (p[0],-p[2],p[1])
def mat(name,c,r=.78):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=r;m.diffuse_color=(*c,1);return m
# True UV coordinates in metres, scan tile ~3 m; the same UV convention in Three.
road=bpy.data.objects.get('Track surface')
assert road
m=bpy.data.materials.new('Scanned asphalt • aggregate and patch variation');m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
uv=n.new('ShaderNodeTexCoord')
for filename,kind in [('asphalt_track_diff_2k.jpg','color'),('asphalt_track_nor_gl_2k.jpg','normal'),('asphalt_track_rough_2k.jpg','rough')]:
 tex=n.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(os.path.join(D,'pbr',filename),check_existing=True);tex.image.pack();l.new(uv.outputs['UV'],tex.inputs['Vector'])
 if kind=='color':
  hsv=n.new('ShaderNodeHueSaturation');hsv.inputs['Saturation'].default_value=.62;hsv.inputs['Value'].default_value=1.35;l.new(tex.outputs['Color'],hsv.inputs['Color'])
  noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=.39;noise.inputs['Detail'].default_value=3;l.new(uv.outputs['UV'],noise.inputs['Vector'])
  mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.28;l.new(hsv.outputs['Color'],mix.inputs[1]);l.new(noise.outputs['Fac'],mix.inputs[2]);l.new(mix.outputs[0],p.inputs['Base Color'])
 else:
  tex.image.colorspace_settings.name='Non-Color'
  if kind=='normal':
   nm=n.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.82;l.new(tex.outputs['Color'],nm.inputs['Color']);l.new(nm.outputs[0],p.inputs['Normal'])
  else:l.new(tex.outputs['Color'],p.inputs['Roughness'])
if not road.data.uv_layers:road.data.uv_layers.new(name='Meter scan')
for f in road.data.polygons:
 for li in f.loop_indices:
  v=road.data.vertices[road.data.loops[li].vertex_index].co
  road.data.uv_layers.active.data[li].uv=(v.x/3,v.y/3)
road.data.materials[0]=m
# Weathered kerbs: irregular paint abrasion, pits and aged concrete exposed underneath.
for name,c in [('Curb red',(.65,.023,.028)),('Curb ivory',(.88,.85,.77))]:
 m=bpy.data.materials.get(name)
 if not m:continue
 n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF');g=n.new('ShaderNodeNewGeometry')
 t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=31;t.inputs['Detail'].default_value=5;l.new(g.outputs['Position'],t.inputs['Vector'])
 ramp=n.new('ShaderNodeValToRGB');r=ramp.color_ramp;r.elements[0].position=.26;r.elements[0].color=(.22,.22,.20,1);r.elements[1].position=.46;r.elements[1].color=(*c,1);e=r.elements.new(.83);e.color=(*tuple(min(1,q*1.07) for q in c),1)
 l.new(t.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs[0],p.inputs['Base Color'])
 bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.38;bump.inputs['Distance'].default_value=.025;l.new(t.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],p.inputs['Normal']);p.inputs['Roughness'].default_value=.71
# Remove old perfectly smooth artificial rubber cylinders.
for o in list(S.objects):
 if o.name.startswith('Rubber drift line'):bpy.data.objects.remove(o,do_unlink=True)
cols={'edgepaint':(.57,.55,.48),'edgegrit':(.065,.058,.045),'rubber_light':(.023,.021,.020),'rubber_dark':(.013,.011,.010),'crack':(.014,.012,.010),'patch':(.044,.041,.038)}
for k,vs in data['layers'].items():
 mesh=bpy.data.meshes.new(k);mesh.from_pydata([V(p) for p in vs],[],[(i,i+1,i+2) for i in range(0,len(vs),3)]);mesh.update()
 o=bpy.data.objects.new('Road wear '+k,mesh);S.collection.objects.link(o);mesh.materials.append(mat(k,cols[k],.82));o.visible_shadow=False
# Linked geometry instances: 4 prototype meshes, 4 materials, thousands of transforms.
protos={}
for k,c,s in [('gravel',(.29,.26,.21),(.75,1,.45)),('rubber',(.047,.042,.038),(.65,1,.44)),('leaf',(.46,.22,.035),(.6,1,.10)),('chip',(.25,.23,.20),(1,.7,.065))]:
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1)
 o=bpy.context.object;o.name='Wear prototype '+k
 for v in o.data.vertices:
  for j in range(3):v.co[j]*=s[j]
 o.data.materials.append(mat(k,c));protos[k]=o.data
 bpy.data.objects.remove(o,do_unlink=True)
collection=bpy.data.collections.new('Linked road wear');S.collection.children.link(collection)
for k,x,y,z,scale,angle,aspect in data['instances']:
 o=bpy.data.objects.new(k,protos[k]);collection.objects.link(o);o.location=(x,-z,y);o.rotation_euler.z=angle;o.scale=(scale,scale*aspect,scale)
# close shot same viewpoint as baseline, then a more zoomed proof.
cam=S.camera;focus=Vector((9,19,14.4));cam.location=focus+Vector((6,-25,30));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='PERSP';cam.data.lens=46;cam.data.dof.use_dof=False
S.cycles.samples=32;S.cycles.use_denoising=False;S.render.resolution_x=1500;S.render.resolution_y=980;S.render.filepath=os.path.join(D,'Cascade-road-detail.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-GT3-road-wear.blend'))
bpy.ops.render.render(write_still=True)
focus=Vector((8,19,14.4));cam.location=focus+Vector((4,-15,17));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=48;S.render.filepath=os.path.join(D,'Cascade-road-zoom.png');bpy.ops.render.render(write_still=True)
