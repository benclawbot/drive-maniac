"""Seven compact stratified rock meshes, preserving runtime transform slots.
Usage: blender -b -t 4 -P tools/build_rock_variants.py
"""
import bpy,math,random
from pathlib import Path
R=random.Random(59202);bpy.ops.wm.read_factory_settings(use_empty=True)
for i in range(7):
 n=10+i%4;offset=R.random()*math.tau
 base=[.85+R.random()*.28 for _ in range(n)]
 levels=[(-.95,.69),(-.72,.97),(-.33+R.random()*.12,1),(-.27,.88+R.random()*.07),(.15+R.random()*.10,.86+R.random()*.11),(.26,.79),(.63+R.random()*.12,.68+R.random()*.16),(.93,.46+R.random()*.21)]
 verts=[];faces=[]
 for k,(z,r) in enumerate(levels):
  drift=(k/len(levels)-.5)*(.25+R.random()*.14)
  for j in range(n):
   a=offset+j*math.tau/n;rad=base[j]*r*(.92+R.random()*.15)
   verts.append((math.cos(a)*rad+drift,math.sin(a)*rad*.86+drift*.4,z+(.10*math.sin(a*2+i)+.075*R.random())*(.6+abs(z)*.4)))
 for k in range(len(levels)-1):
  for j in range(n):
   a=k*n+j;b=k*n+(j+1)%n;faces.append((a,b,b+n,a+n))
 faces.extend([tuple(reversed(range(n))),tuple(range((len(levels)-1)*n,len(levels)*n))])
 mesh=bpy.data.meshes.new('Original crag mesh '+str(i));mesh.from_pydata(verts,[],faces);mesh.update()
 obj=bpy.data.objects.new('Crag-'+str(i),mesh);bpy.context.scene.collection.objects.link(obj);bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
 bevel=obj.modifiers.new('Natural chipped strata edges','BEVEL');bevel.width=.045;bevel.segments=1;bpy.ops.object.modifier_apply(modifier=bevel.name)
 dec=obj.modifiers.new('Compact chipped silhouette','DECIMATE');dec.ratio=.58;bpy.ops.object.modifier_apply(modifier=dec.name)
 for f in obj.data.polygons:f.use_smooth=False
 mat=bpy.data.materials.new('Stratified stone');mat.diffuse_color=(.35,.33,.29,1);obj.data.materials.append(mat)
out=Path(__file__).resolve().parents[1]/'assets'/'runtime'/'crag-variants.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True)
print('WROTE',out)
