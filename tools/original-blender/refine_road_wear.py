import bpy,os
from mathutils import Vector
D=os.path.dirname(__file__);S=bpy.context.scene
m=bpy.data.materials['Scanned asphalt • aggregate and patch variation'];n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF')
# Preserve the scan and add physically sized aggregate variation (rather than a flat color).
g=n.new('ShaderNodeNewGeometry');tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=13;tex.inputs['Detail'].default_value=3;l.new(g.outputs['Position'],tex.inputs['Vector'])
ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.27;ramp.color_ramp.elements[0].color=(.55,.55,.53,1);ramp.color_ramp.elements[1].position=.78;ramp.color_ramp.elements[1].color=(1.35,1.32,1.27,1);l.new(tex.outputs['Fac'],ramp.inputs[0])
mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.64;prev=p.inputs['Base Color'].links[0].from_socket;l.new(prev,mix.inputs[1]);l.new(ramp.outputs[0],mix.inputs[2]);l.new(mix.outputs[0],p.inputs['Base Color'])
nb=n.new('ShaderNodeBump');nb.inputs['Strength'].default_value=.45;nb.inputs['Distance'].default_value=.045;prev=p.inputs['Normal'].links[0].from_socket;l.new(prev,nb.inputs['Normal']);l.new(tex.outputs['Fac'],nb.inputs['Height']);l.new(nb.outputs[0],p.inputs['Normal'])
patch=m.copy();patch.name='Repaired asphalt • same aggregate';patch.node_tree.nodes.get('Hue/Saturation/Value').inputs['Value'].default_value=1.55
o=bpy.data.objects['Road wear patch'];o.data.materials[0]=patch
uv=o.data.uv_layers.new(name='Meter scan')
for li in range(len(o.data.loops)):
 v=o.data.vertices[o.data.loops[li].vertex_index].co;uv.data[li].uv=(v.x/3,v.y/3)
# Rubber and crack textures: rough irregular edge appearance using fine mottling, no uniform gray.
for key in ['rubber_light','rubber_dark','crack','edgegrit']:
 ma=bpy.data.materials[key];nd=ma.node_tree.nodes;ln=ma.node_tree.links;pr=nd.get('Principled BSDF');c=pr.inputs['Base Color'].default_value[:3]
 geo=nd.new('ShaderNodeNewGeometry');t=nd.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=39;t.inputs['Detail'].default_value=3;ln.new(geo.outputs['Position'],t.inputs['Vector']);r=nd.new('ShaderNodeValToRGB');r.color_ramp.elements[0].color=(*[a*.67 for a in c],1);r.color_ramp.elements[1].color=(*[a*1.31 for a in c],1);ln.new(t.outputs['Fac'],r.inputs[0]);ln.new(r.outputs[0],pr.inputs['Base Color'])
S.cycles.use_denoising=False;S.cycles.samples=40;S.render.filepath=os.path.join(D,'Cascade-road-detail-v2.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-GT3-road-wear-v2.blend'))
bpy.ops.render.render(write_still=True)
cam=S.camera;focus=Vector((8,19,14.4));cam.location=focus+Vector((4,-15,17));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=48;S.render.filepath=os.path.join(D,'Cascade-road-zoom-v2.png');bpy.ops.render.render(write_still=True)
