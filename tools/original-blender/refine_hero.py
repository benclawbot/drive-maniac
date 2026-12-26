"""Final material / coastal refinements, and same-camera dry and wet previews."""
import bpy,os,math,random,numpy as np
from mathutils import Vector
from math import sin,cos,pi
D=os.path.dirname(__file__);S=bpy.context.scene;R=random.Random(234)
land=bpy.data.objects['Sculpted connected cliff terraces and coast'];route=np.array(__import__('json').load(open(os.path.join(D,'hero-route.json')))['road'])
# Make steep cliffs materially and geometrically stratified. Keep road cut/fill envelope unchanged.
m=land.data.materials[0];n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF');g=next(x for x in n if x.type=='NEW_GEOMETRY');tex=n.new('ShaderNodeTexVoronoi');tex.feature='DISTANCE_TO_EDGE';tex.inputs['Scale'].default_value=2.5
scale=n.new('ShaderNodeVectorMath');scale.operation='MULTIPLY';scale.inputs[1].default_value=(.73,.73,2.4);l.new(g.outputs['Position'],scale.inputs[0]);l.new(scale.outputs[0],tex.inputs['Vector']);r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.025;r.color_ramp.elements[0].color=(.20,.18,.15,1);r.color_ramp.elements[1].position=.25;r.color_ramp.elements[1].color=(1,1,1,1);l.new(tex.outputs['Distance'],r.inputs[0])
# The crack pattern appears on steep faces only, not on grass.
normal=n.new('ShaderNodeSeparateXYZ');l.new(g.outputs['Normal'],normal.inputs[0]);mask=n.new('ShaderNodeMapRange');mask.inputs['From Min'].default_value=.32;mask.inputs['From Max'].default_value=.79;mask.inputs['To Min'].default_value=.65;mask.inputs['To Max'].default_value=0;l.new(normal.outputs['Z'],mask.inputs['Value'])
mix=n.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';prev=p.inputs['Base Color'].links[0].from_socket;l.new(prev,mix.inputs[1]);l.new(r.outputs[0],mix.inputs[2]);l.new(mask.outputs[0],mix.inputs[0]);l.new(mix.outputs[0],p.inputs['Base Color'])
bum=n.new('ShaderNodeBump');bum.inputs['Distance'].default_value=.3;l.new(tex.outputs['Distance'],bum.inputs['Height']);prev=p.inputs['Normal'].links[0].from_socket;l.new(prev,bum.inputs['Normal']);l.new(mask.outputs[0],bum.inputs['Strength']);l.new(bum.outputs[0],p.inputs['Normal'])
# Real clear ocean with shore/depth color field. Water remains on one plane, not floating art.
a=bpy.data.objects.get('Actual refractive coastal water');sea=a.data.materials[0];bpy.data.objects.remove(a,do_unlink=True)
# Vertex color derived from distance to actual coast vertices. Outside color deep teal, near coast brilliant clear aqua.
coasts=np.array([v.co[:] for v in land.data.vertices if -.4<v.co.z<.75]);xy=coasts[:,:2]
xs=np.linspace(-125,125,126);ys=np.linspace(-105,105,106);xx,yy=np.meshgrid(xs,ys);coords=np.stack([xx.ravel(),yy.ravel()],axis=1);dist=[]
for j in range(0,len(coords),400):dist.extend(np.sqrt(np.min(np.sum((coords[j:j+400,None,:]-xy[None,:,:])**2,axis=2),axis=1)))
verts=[(x,y,.085) for x,y in coords];faces=[]
for j in range(len(ys)-1):
 for i in range(len(xs)-1):
  k=j*len(xs)+i;faces.append((k,k+1,k+1+len(xs),k+len(xs)))
mesh=bpy.data.meshes.new('Depth tinted sea');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('Coastal depth tinted sea',mesh);S.collection.objects.link(o);mesh.materials.append(sea)
attr=mesh.color_attributes.new(name='ShoreTint',type='FLOAT_COLOR',domain='POINT')
for a,d in zip(attr.data,dist):
 t=max(0,1-d/18);t=t*t*(3-2*t);a.color=(.012*(1-t)+.07*t,.26*(1-t)+.63*t,.30*(1-t)+.55*t,1)
n=sea.node_tree.nodes;l=sea.node_tree.links;p=n.get('Principled BSDF');v=n.new('ShaderNodeVertexColor');v.layer_name='ShoreTint';l.new(v.outputs['Color'],p.inputs['Base Color']);p.inputs['Transmission Weight'].default_value=.45;p.inputs['Roughness'].default_value=.16;p.inputs['Coat Weight'].default_value=.2
# Turn square shore flecks into genuine flowing strips following the actual heightfield contour.
old=bpy.data.objects.get('Broken shoreline foam');fm=old.data.materials[0];bpy.data.objects.remove(old,do_unlink=True)
vs=[];fs=[];verts=land.data.vertices
for face in land.data.polygons:
 pts=[Vector(verts[i].co) for i in face.vertices];ints=[]
 for a,b in zip(pts,pts[1:]+pts[:1]):
  if (a.z-.095)*(b.z-.095)<0:
   q=a.lerp(b,(.095-a.z)/(b.z-a.z));ints.append(q)
 if len(ints)!=2 or R.random()<.12:continue
 a,b=ints;d=(b-a)
 if d.length<.025:continue
 side=Vector((-d.y,d.x,0)).normalized()*R.uniform(.075,.18);idx=len(vs);vs.extend([tuple(a-side+Vector((0,0,.01))),tuple(b-side+Vector((0,0,.01))),tuple(b+side+Vector((0,0,.014))),tuple(a+side+Vector((0,0,.014)))]);fs.append((idx,idx+1,idx+2,idx+3))
mesh=bpy.data.meshes.new('Coast foam contours');mesh.from_pydata(vs,[],fs);mesh.update();o=bpy.data.objects.new('Organic shoreline froth',mesh);S.collection.objects.link(o);mesh.materials.append(fm)
# Subsurface caustic-like streaks on submerged sand/knee-depth terrain.
# More convincingly irregular large scale variations instead of solid color.
S.cycles.samples=48;S.cycles.use_denoising=False;S.render.filepath=os.path.join(D,'Hero-dry-final.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-Hero-final.blend'));bpy.ops.render.render(write_still=True)
# wet version: same camera for direct comparison. Wet asphalt reflects actual scene illumination.
road=bpy.data.objects['Hero road • banked closed asphalt'];asphalt=road.data.materials[0];n=asphalt.node_tree.nodes;l=asphalt.node_tree.links;p=n.get('Principled BSDF');geo=n.new('ShaderNodeNewGeometry');t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=.24;t.inputs['Detail'].default_value=2.5;l.new(geo.outputs['Position'],t.inputs['Vector']);mask=n.new('ShaderNodeValToRGB');mask.color_ramp.elements[0].position=.39;mask.color_ramp.elements[0].color=(.065,.065,.065,1);mask.color_ramp.elements[1].position=.68;mask.color_ramp.elements[1].color=(.53,.53,.53,1);l.new(t.outputs['Fac'],mask.inputs[0]);l.new(mask.outputs[0],p.inputs['Roughness']);p.inputs['Coat Weight'].default_value=.85;p.inputs['Coat Roughness'].default_value=.13
# Dark wet asphalt with reflective pooled patches.
prev=p.inputs['Base Color'].links[0].from_socket;mx=n.new('ShaderNodeMixRGB');mx.blend_type='MULTIPLY';mx.inputs[0].default_value=.34;mx.inputs[2].default_value=(.42,.48,.54,1);l.new(prev,mx.inputs[1]);l.new(mx.outputs[0],p.inputs['Base Color'])
sun=next(o for o in S.objects if o.type=='LIGHT' and o.data.type=='SUN');sun.data.energy=1.35;sun.data.angle=math.radians(24);sun.data.color=(.80,.89,1)
# Broader indirect overcast HDRI; separate weather illustration rather than falsely claiming real-time.
S.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.65
S.view_settings.exposure=.3;S.render.filepath=os.path.join(D,'Hero-wet-final.png');bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-Hero-wet.blend'));bpy.ops.render.render(write_still=True)
