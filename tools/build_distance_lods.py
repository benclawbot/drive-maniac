"""Distance-only LODs, regenerated from the exact authored runtime exports.
Never changes source GLBs. Preserves part transforms and material assignments.
Usage: blender -b -t 4 -P tools/build_distance_lods.py
"""
import bpy, os
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'assets'/'runtime'
for infile,outfile,ratio in [('gt3-far.glb','gt3-medium.glb',.38),('gt3-far.glb','gt3-distant.glb',.14),('hero-botanical-far.glb','hero-botanical-distant.glb',.18)]:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(root/infile))
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH': continue
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
  m=o.modifiers.new('Distance-only screen-space detail reduction','DECIMATE');m.ratio=ratio
  bpy.ops.object.modifier_apply(modifier=m.name)
 bpy.ops.export_scene.gltf(filepath=str(root/outfile),export_format='GLB',export_yup=True,export_animations=False)
 print('WROTE',outfile,flush=True)
