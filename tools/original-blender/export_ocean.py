import bpy,os
D=os.path.dirname(__file__);S=bpy.context.scene;o=S.objects['Photorealistic depth-aware coastal ocean']
for m in list(o.modifiers):o.modifiers.remove(m)
m=bpy.data.materials.new('Depth tinted animated ocean');m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(1,1,1,1);p.inputs['Roughness'].default_value=.12;p.inputs['Transmission Weight'].default_value=0
v=m.node_tree.nodes.new('ShaderNodeVertexColor');v.layer_name='ShoreTint';m.node_tree.links.new(v.outputs['Color'],p.inputs['Base Color']);o.data.materials.clear();o.data.materials.append(m)
bpy.ops.object.select_all(action='DESELECT');o.hide_set(False);o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(D,'../runtime/hero-ocean.glb'),export_format='GLB',use_selection=True,export_animations=False)
# Far trees preserve source shapes for close range, reduced triangle density only in the distance.
bpy.ops.object.select_all(action='DESELECT');seen=set();out=[]
for ob in S.objects:
 if not ob.name.startswith('Instanced botanical'):continue
 k=ob.name.split('.')[0].split()[-1]
 if k in seen:continue
 seen.add(k);n=bpy.data.objects.new('Botanical-'+k+'-far',ob.data.copy());S.collection.objects.link(n)
 for mat in n.data.materials:
  if mat and mat.use_nodes:
   p=mat.node_tree.nodes.get('Principled BSDF')
   if p:
    for key in ['Base Color','Normal','Roughness']:
     for lk in list(p.inputs[key].links):mat.node_tree.links.remove(lk)
    p.inputs['Base Color'].default_value=mat.diffuse_color
 d=n.modifiers.new('Distant silhouette only','DECIMATE');d.ratio=.28;bpy.ops.object.select_all(action='DESELECT');n.select_set(True);bpy.context.view_layer.objects.active=n;bpy.ops.object.modifier_apply(modifier=d.name);out.append(n)
bpy.ops.object.select_all(action='DESELECT')
for o in out:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(D,'../runtime/hero-botanical-far.glb'),export_format='GLB',use_selection=True,export_animations=False)
