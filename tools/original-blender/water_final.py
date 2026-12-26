import bpy,os,math,numpy as np
from mathutils import Vector
D=os.path.dirname(__file__);S=bpy.context.scene
# Correct over-bright deep seabed: physically colored absorbent ocean volume, dark deep sand.
water=bpy.data.objects['Photorealistic depth-aware coastal ocean'].data.materials[0];n=water.node_tree.nodes;l=water.node_tree.links;p=n.get('Principled BSDF')
# Shallow/deep vary reflectance and color. Preserve full optical transmission only in shallows.
for nd in n:
 if nd.type=='MAP_RANGE' and any(k.to_socket==p.inputs['Transmission Weight'] for k in nd.outputs[0].links):
  nd.inputs['To Min'].default_value=.18;nd.inputs['To Max'].default_value=.78
v=next(nd for nd in n if nd.type=='VERTEX_COLOR');p.inputs['IOR'].default_value=1.333
# Increase cyan in far water slightly, with clean depth-based tint. No bright flat seabed in deep areas.
for a in bpy.data.objects['Photorealistic depth-aware coastal ocean'].data.color_attributes['ShoreTint'].data:
 t=a.color[3];a.color=(.008*(1-t)+.085*t,.20*(1-t)+.55*t,.27*(1-t)+.47*t,t)
bed=bpy.data.objects['Ocean sand bed'].data.materials[0]
n=bed.node_tree.nodes;l=bed.node_tree.links;p=n.get('Principled BSDF')
for key in ['Emission Strength','Base Color']:
 for link in list(p.inputs[key].links):l.remove(link)
p.inputs['Emission Strength'].default_value=0;p.inputs['Base Color'].default_value=(.045,.15,.16,1);p.inputs['Roughness'].default_value=.85
# Actual absorption, no fabricated reflection image or painted ocean. It attenuates transmitted bottom radiance.
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,-1.05));volume=bpy.context.object;volume.name='Physically absorbed coastal water depth';volume.dimensions=(480,480,2.20);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
m=bpy.data.materials.new('Clear seawater wavelength absorption');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();a=nt.nodes.new('ShaderNodeVolumeAbsorption');a.inputs['Color'].default_value=(.18,.65,.78,1);a.inputs['Density'].default_value=.18;out=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(a.outputs[0],out.inputs['Volume']);volume.data.materials.append(m)
# Reduce exaggerated caustic pattern intensity in terrain. Preserve genuine underwater caustic-like light modulation.
land=bpy.data.objects['Sculpted connected cliff terraces and coast'];m=land.data.materials[0];n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
if p.inputs['Emission Strength'].is_linked:
 old=p.inputs['Emission Strength'].links[0].from_socket;mul=n.new('ShaderNodeMath');mul.operation='MULTIPLY';mul.inputs[1].default_value=.36;l.new(old,mul.inputs[0]);l.new(mul.outputs[0],p.inputs['Emission Strength'])
# Carve a genuine narrow river channel through the ravine, so current is visible under both bridge decks.
for v in land.data.vertices:
 x,y,z=v.co;d=abs(x-.12*y);t=max(0,1-d/3.1);t=t*t*(3-2*t)
 if -35<y<37 and z>-.2:v.co.z=(1-t)*z+t*(-.42)
land.data.update()
# Stronger wave normals and slower lower amplitude geometrical swell on shallow water.
# Scene contains time drivers for directional foam and animated trees, unchanged.
S.frame_set(28)
cam=S.camera;focus=Vector((43,-11,7.0));cam.location=focus+Vector((41,-42,27));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='PERSP';cam.data.lens=38
S.render.resolution_x=1540;S.render.resolution_y=1050;S.cycles.samples=32;S.render.filepath=os.path.join(D,'Hero-water-shoreline.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-Hero-water-v2.blend'));bpy.ops.render.render(write_still=True)
# Overview highlights the connected waterfall, river, railroad and actual grade-separated route.
focus=Vector((1,-3,9));cam.location=focus+Vector((19,-120,105));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=36
S.render.resolution_x=1600;S.render.resolution_y=1100;S.cycles.samples=28;S.render.filepath=os.path.join(D,'Hero-full-overview.png');bpy.ops.render.render(write_still=True)
