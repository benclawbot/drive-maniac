"""Real geometric water surface, depth-dependent caustics, flowing waterfall and animated vegetation.
Private art-direction scene; live browser integration is a separate gate."""
import bpy,os,math,random,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin,cos,pi,sqrt
D=os.path.dirname(__file__);S=bpy.context.scene;R=random.Random(7721)
S.frame_start=1;S.frame_end=144;S.render.fps=24
def mat(name,c,r=.5,trans=0):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=r;p.inputs['Transmission Weight'].default_value=trans;p.inputs['IOR'].default_value=1.333;return m
def mesh(name,v,f,ma,smooth=True):
 m=bpy.data.meshes.new(name);m.from_pydata(v,[],f);m.update();o=bpy.data.objects.new(name,m);S.collection.objects.link(o);m.materials.append(ma)
 for p in m.polygons:p.use_smooth=smooth
 return o
def drive(sock,idx,expr):
 f=sock.driver_add('default_value',idx) if idx is not None else sock.driver_add('default_value')
 f.driver.expression=expr
def animated_coord(nodes,links,source,vel=(.04,.02,0),scale=(1,1,1)):
 v=nodes.new('ShaderNodeVectorMath');v.operation='MULTIPLY';v.inputs[1].default_value=scale;links.new(source,v.inputs[0]);a=nodes.new('ShaderNodeVectorMath');a.operation='ADD';links.new(v.outputs[0],a.inputs[0])
 for k,s in enumerate(vel):
  if s:drive(a.inputs[1],k,f'{s}*frame')
 return a.outputs[0]
# Improve actual basin geometry, with an explicit safe exclusion around the racing lane.
route=np.array(__import__('json').load(open(os.path.join(D,'hero-route.json')))['road'])
land=bpy.data.objects['Sculpted connected cliff terraces and coast']
for v in land.data.vertices:
 x,y,z=v.co;rr=((x-40.5)/4.4)**2+((y-8.8)/3.1)**2
 if rr<1 and np.min((route[::3,0]-x)**2+(route[::3,1]-y)**2)>7.0**2:
  t=max(0,1-rr);t=min(1,t*2.3);t=t*t*(3-2*t);v.co.z=z*(1-t)+(-.35)*t
land.data.update();bvh=BVHTree.FromObject(land,bpy.context.evaluated_depsgraph_get())
def h(x,y):
 a=bvh.ray_cast(Vector((x,y,80)),Vector((0,0,-1)),160)[0];return a.z if a else -2.2
# New sea surface has enough coverage for every camera. Color field is derived from actual shore.
old=bpy.data.objects.get('Coastal depth tinted sea')
if old:bpy.data.objects.remove(old,do_unlink=True)
coasts=np.array([v.co[:] for v in land.data.vertices if -.4<v.co.z<.55]);xy=coasts[:,:2]
xs=np.arange(-100,101,1.25);ys=np.arange(-85,86,1.25);xx,yy=np.meshgrid(xs,ys);coords=np.stack([xx.ravel(),yy.ravel()],axis=1);dist=[]
for j in range(0,len(coords),400):dist.extend(np.sqrt(np.min(np.sum((coords[j:j+400,None,:]-xy[None,:,:])**2,axis=2),axis=1)))
verts=[]
for x,y in coords:
 # Stretch only outermost ring beyond camera/horizon; all near-shore coordinates untouched.
 if abs(x)>=99:x=math.copysign(500,x)
 if abs(y)>=84.5:y=math.copysign(500,y)
 verts.append((x,y,.10))
faces=[]
for j in range(len(ys)-1):
 for i in range(len(xs)-1):
  k=j*len(xs)+i;faces.append((k,k+1,k+1+len(xs),k+len(xs)))
water=mat('Physical moving coastal ocean',(.023,.28,.31),.105,.83);n=water.node_tree.nodes;l=water.node_tree.links;p=n.get('Principled BSDF');p.inputs['Metallic'].default_value=0;p.inputs['Coat Weight'].default_value=.0
o=mesh('Photorealistic depth-aware coastal ocean',verts,faces,water)
attr=o.data.color_attributes.new(name='ShoreTint',type='FLOAT_COLOR',domain='POINT');amp=o.data.attributes.new(name='WaveAmp',type='FLOAT',domain='POINT')
for i,(a,d) in enumerate(zip(attr.data,dist)):
 t=max(0,1-d/25);t=t*t*(3-2*t);a.color=(.012*(1-t)+.13*t,.20*(1-t)+.68*t,.26*(1-t)+.59*t,t);amp.data[i].value=.18+.82*(1-t)
v=n.new('ShaderNodeVertexColor');v.layer_name='ShoreTint';l.new(v.outputs['Color'],p.inputs['Base Color'])
# More transmission in the clear shallows, less in deeper water; physically reflecting dielectric IOR.
tr=n.new('ShaderNodeMapRange');tr.inputs['To Min'].default_value=.52;tr.inputs['To Max'].default_value=.94;l.new(v.outputs['Alpha'],tr.inputs[0]);l.new(tr.outputs[0],p.inputs['Transmission Weight'])
g=n.new('ShaderNodeNewGeometry');vec=g.outputs['Position'];a=animated_coord(n,l,vec,(.017,.009,0),(1.3,.75,1))
t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=1.2;t.inputs['Detail'].default_value=2.8;t.inputs['Roughness'].default_value=.55;l.new(a,t.inputs['Vector'])
b=n.new('ShaderNodeBump');b.inputs['Distance'].default_value=.13;b.inputs['Strength'].default_value=.36;l.new(t.outputs['Fac'],b.inputs['Height'])
# Crossed capillary waves and longer swell normals, actual reflected scene environment.
a2=animated_coord(n,l,vec,(-.031,.023,0),(.82,1.55,1));t2=n.new('ShaderNodeTexNoise');t2.inputs['Scale'].default_value=5.2;t2.inputs['Detail'].default_value=2;l.new(a2,t2.inputs['Vector'])
b2=n.new('ShaderNodeBump');b2.inputs['Distance'].default_value=.027;b2.inputs['Strength'].default_value=.32;l.new(t2.outputs['Fac'],b2.inputs['Height']);l.new(b.outputs[0],b2.inputs['Normal']);l.new(b2.outputs[0],p.inputs['Normal'])
rough=n.new('ShaderNodeMapRange');rough.inputs['To Min'].default_value=.065;rough.inputs['To Max'].default_value=.14;l.new(t2.outputs['Fac'],rough.inputs[0]);l.new(rough.outputs[0],p.inputs['Roughness'])
# Geometry Nodes wave displacement, not an animated flat image. Mesh position and scene seconds.
def geom_wave(name,tree=False):
 ng=bpy.data.node_groups.new(name,'GeometryNodeTree');ng.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry');ng.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
 phase=ng.interface.new_socket(name='Phase',in_out='INPUT',socket_type='NodeSocketFloat');phase.default_value=0
 n=ng.nodes;l=ng.links;inp=n.new('NodeGroupInput');out=n.new('NodeGroupOutput');setp=n.new('GeometryNodeSetPosition');l.new(inp.outputs['Geometry'],setp.inputs['Geometry']);l.new(setp.outputs['Geometry'],out.inputs['Geometry'])
 p=n.new('GeometryNodeInputPosition');sep=n.new('ShaderNodeSeparateXYZ');l.new(p.outputs['Position'],sep.inputs[0]);time=n.new('GeometryNodeInputSceneTime')
 def M(op,a,b=None):
  nd=n.new('ShaderNodeMath');nd.operation=op
  if isinstance(a,(int,float)):nd.inputs[0].default_value=a
  else:l.new(a,nd.inputs[0])
  if b is not None:
   if isinstance(b,(int,float)):nd.inputs[1].default_value=b
   else:l.new(b,nd.inputs[1])
  return nd.outputs[0]
 ti=time.outputs['Seconds'];phaseout=inp.outputs['Phase'];x=sep.outputs['X'];y=sep.outputs['Y'];z=sep.outputs['Z']
 if tree:
  # Increasing displacement from trunk foot to crown; two directional wave frequencies.
  weight=M('MULTIPLY',M('MAXIMUM',z,0),M('MAXIMUM',z,0));q=M('ADD',M('ADD',M('MULTIPLY',ti,1.65),phaseout),M('MULTIPLY',z,2.8));val=M('MULTIPLY',M('SINE',q),M('MULTIPLY',weight,.034));val2=M('MULTIPLY',M('SINE',M('ADD',M('MULTIPLY',q,1.65),M('MULTIPLY',x,3))),M('MULTIPLY',weight,.022));c=n.new('ShaderNodeCombineXYZ');l.new(val,c.inputs['X']);l.new(val2,c.inputs['Y'])
 else:
  q=M('SUBTRACT',M('ADD',M('MULTIPLY',x,1.65),M('MULTIPLY',y,.82)),M('MULTIPLY',ti,2.45));q2=M('SUBTRACT',M('ADD',M('MULTIPLY',x,-.49),M('MULTIPLY',y,2.3)),M('MULTIPLY',ti,3.8));a=M('ADD',M('MULTIPLY',M('SINE',q),.038),M('MULTIPLY',M('SINE',q2),.019))
  at=n.new('GeometryNodeInputNamedAttribute');at.data_type='FLOAT';at.inputs['Name'].default_value='WaveAmp';a=M('MULTIPLY',a,at.outputs['Attribute']);c=n.new('ShaderNodeCombineXYZ');l.new(a,c.inputs['Z'])
 l.new(c.outputs[0],setp.inputs['Offset']);return ng,phase.identifier
gn,phaseid=geom_wave('Procedural coastal swell • moving geometry');mod=o.modifiers.new('Animated real wave displacement','NODES');mod.node_group=gn
# Real caustic-like light patterns on submerged sand and terrain, animated with refraction motion.
def caustic(ma):
 n=ma.node_tree.nodes;l=ma.node_tree.links;p=n.get('Principled BSDF');g=n.new('ShaderNodeNewGeometry');a=animated_coord(n,l,g.outputs['Position'],(.016,-.011,0),(1.1,1.1,.42))
 vor=n.new('ShaderNodeTexVoronoi');vor.feature='DISTANCE_TO_EDGE';vor.inputs['Scale'].default_value=1.65;l.new(a,vor.inputs['Vector']);r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.005;r.color_ramp.elements[0].color=(1,1,1,1);r.color_ramp.elements[1].position=.105;r.color_ramp.elements[1].color=(0,0,0,1);l.new(vor.outputs['Distance'],r.inputs[0])
 sep=n.new('ShaderNodeSeparateXYZ');l.new(g.outputs['Position'],sep.inputs[0]);mask=n.new('ShaderNodeMapRange');mask.inputs['From Min'].default_value=-3.6;mask.inputs['From Max'].default_value=-.05;mask.inputs['To Min'].default_value=.15;mask.inputs['To Max'].default_value=.95;l.new(sep.outputs['Z'],mask.inputs[0])
 lt=n.new('ShaderNodeMath');lt.operation='LESS_THAN';lt.inputs[1].default_value=.08;l.new(sep.outputs['Z'],lt.inputs[0]);mul=n.new('ShaderNodeMath');mul.operation='MULTIPLY';l.new(mask.outputs[0],mul.inputs[0]);l.new(lt.outputs[0],mul.inputs[1]);amp=n.new('ShaderNodeMath');amp.operation='MULTIPLY';l.new(mul.outputs[0],amp.inputs[0]);l.new(r.outputs[0],amp.inputs[1]);p.inputs['Emission Color'].default_value=(.51,.87,.66,1);l.new(amp.outputs[0],p.inputs['Emission Strength'])
caustic(land.data.materials[0]);caustic(bpy.data.objects['Ocean sand bed'].data.materials[0])
# Scattered submerged stones are visible through clear shallows, using real linked rock meshes.
rocks=[a.data for a in S.objects if a.name.startswith('Linked cliff outcrop')][:7]
for k in range(220):
 q=coasts[R.randrange(len(coasts))];x=q[0]+R.uniform(-3.5,3.5);y=q[1]+R.uniform(-3.5,3.5);z=h(x,y)
 if z<-.06 and z>-1.8 and rocks:
  o=bpy.data.objects.new('Submerged shore pebble',R.choice(rocks));S.collection.objects.link(o);o.location=(x,y,z-.035);s=R.uniform(.09,.34);o.scale=(s,s*R.uniform(.7,1.4),s*.45)
# Running river strip flows along the carved channel. Directed animated current normal and foam.
river=mat('River flowing clear current',(.035,.38,.34),.095,.85);n=river.node_tree.nodes;l=river.node_tree.links;p=n.get('Principled BSDF');g=n.new('ShaderNodeNewGeometry');v=animated_coord(n,l,g.outputs['Position'],(.002,.065,0),(2.7,.45,1));t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=3.4;t.inputs['Detail'].default_value=3;l.new(v,t.inputs['Vector']);b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.36;b.inputs['Distance'].default_value=.075;l.new(t.outputs['Fac'],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal'])
vs=[];fs=[]
for j in range(112):
 y=-43+j*.75;x=.12*y;w=2.2+.35*sin(y*.18)
 for i in range(13):
  xx=x+(i/12-.5)*2*w;vs.append((xx,y,.164+.014*sin(y*.36+i*.7)))
 for i in range(12):
  if j<111:a=j*13+i;fs.append((a,a+1,a+14,a+13))
mesh('Flowing river beneath raised crossing',vs,fs,river,True)
# Replace obstructed waterfall with a terrain-conforming cascade. Source feeds the cliff face and flows into a deep pool.
for ob in list(S.objects):
 if ob.name.startswith(('Continuous translucent cascade sheet','Layered waterfall cliff','Cascade foam cluster','Soft waterfall mist')):bpy.data.objects.remove(ob,do_unlink=True)
 elif ob.name.startswith('Linked cliff outcrop') and 35<ob.location.x<45 and 7<ob.location.y<16:bpy.data.objects.remove(ob,do_unlink=True)
fall=mat('Animated whitewater sheet',(.78,.94,.95),.24,.17);n=fall.node_tree.nodes;l=fall.node_tree.links;p=n.get('Principled BSDF');p.inputs['Coat Weight'].default_value=.38;p.inputs['Coat Roughness'].default_value=.14
tc=n.new('ShaderNodeTexCoord');v=animated_coord(n,l,tc.outputs['UV'],(0,.075,0),(15,1.15,1));t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=6;t.inputs['Detail'].default_value=4;l.new(v,t.inputs['Vector'])
r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.17;r.color_ramp.elements[0].color=(.13,.49,.55,1);r.color_ramp.elements[1].position=.74;r.color_ramp.elements[1].color=(.98,1,1,1);l.new(t.outputs['Fac'],r.inputs[0]);l.new(r.outputs[0],p.inputs['Base Color']);b=n.new('ShaderNodeBump');b.inputs['Distance'].default_value=.18;b.inputs['Strength'].default_value=.55;l.new(t.outputs['Fac'],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal'])
# Follow actual cliff surface across two adjacent waterfalls. Include top horizontal feed and bottom runout.
for layer in range(2):
 vs=[];fs=[];uv=[];K=100;M=35
 for j in range(K+1):
  t=j/K;y=16.45-7.2*t
  for i in range(M+1):
   u=i/M;center=39.8+(0 if layer==0 else 2.45);wid=(4.6 if layer==0 else 1.30)*(.75+.25*t);x=center+(u-.5)*wid+.12*sin(u*17+t*9)
   zz=max(.77,h(x,y)+.12+.045*sin(u*49+t*22))+layer*.045
   vs.append((x,y-layer*.16,zz));uv.append((u,t))
 for j in range(K):
  for i in range(M):
   k=j*(M+1)+i;fs.append((k,k+1,k+M+2,k+M+1))
 o=mesh('Terrain conformed animated waterfall '+str(layer),vs,fs,fall);ul=o.data.uv_layers.new(name='FlowUV')
 for li in range(len(o.data.loops)):ul.data[li].uv=uv[o.data.loops[li].vertex_index]
 solid=o.modifiers.new('Thin water volume','SOLIDIFY');solid.thickness=.025
# Pool under falls: elliptical basin with clear turquoise and whitewater foam around impact.
pool=river.copy();pool.name='Clear plunge pool';pool.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.15
vs=[(40.4,8.9,.74)];fs=[]
for j in range(92):
 a=j*2*pi/92;vs.append((40.4+3.96*cos(a),8.9+2.74*sin(a),.74+.012*sin(a*9)))
for j in range(92):fs.append((0,1+j,1+(j+1)%92))
mesh('Plunge pool clear free surface',vs,fs,pool,True)
foam=mat('Whitewater animated froth',(.93,.995,.99),.38,.12);n=foam.node_tree.nodes;l=foam.node_tree.links;p=n.get('Principled BSDF');g=n.new('ShaderNodeNewGeometry');v=animated_coord(n,l,g.outputs['Position'],(.018,.044,0),(1,1,1));t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=17;t.inputs['Detail'].default_value=2;l.new(v,t.inputs['Vector']);b=n.new('ShaderNodeBump');b.inputs['Distance'].default_value=.06;b.inputs['Strength'].default_value=.35;l.new(t.outputs['Fac'],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal'])
# Foam splats as layered rounded patches, animated travel along river/falls rather than square flakes.
def foam_patch(name,p,rx,ry):
 vs=[p];fs=[]
 for j in range(16):
  a=j*2*pi/16;r=1+R.uniform(-.20,.20);vs.append((p[0]+rx*r*cos(a),p[1]+ry*r*sin(a),p[2]+.014*sin(a*3)))
 for j in range(16):fs.append((0,j+1,1+(j+1)%16))
 return mesh(name,vs,fs,foam,True)
for k in range(55):
 x=40.3+R.uniform(-2.7,2.7);y=9.35+R.uniform(-1.5,.55);o=foam_patch('Plunge impact foamy circulation',(x,y,.80+R.random()*.025),R.uniform(.12,.54),R.uniform(.085,.32))
 # Loop over the frame range, local ripples drift and expand.
 phase=R.random()*2*pi;o.driver_add('location',0).driver.expression=f'0.21*sin(frame*0.087266+{phase})';o.driver_add('location',1).driver.expression=f'0.18*cos(frame*0.087266+{phase})'
for k in range(25):
 y=R.uniform(-40,38);x=.12*y+R.uniform(-1.2,1.2);o=foam_patch('Flowing river whitewater fleck',(x,y,.19),R.uniform(.10,.19),R.uniform(.28,.69))
 # motion wraps over 4m of channel, tied to real water flow.
 phase=R.uniform(0,4);o.driver_add('location',1).driver.expression=f'-((frame*0.055+{phase})%4)+{phase}'
# Fine mist volume puffs anchored to falling water and drifting with air.
mist=bpy.data.materials.new('Animated fine waterfall mist');mist.use_nodes=True;n=mist.node_tree.nodes;n.clear();pr=n.new('ShaderNodeVolumePrincipled');pr.inputs['Density'].default_value=.17;pr.inputs['Color'].default_value=(.92,.98,1,1);out=n.new('ShaderNodeOutputMaterial');mist.node_tree.links.new(pr.outputs['Volume'],out.inputs['Volume'])
for k in range(10):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=14,ring_count=8,radius=1,location=(40+R.uniform(-2.4,2.4),9+R.uniform(-1,.5),R.uniform(1.0,2.8)));o=bpy.context.object;o.name='Vapor mist drifting';o.scale=(1.3,.9,1.1);o.data.materials.append(mist);phase=R.random()*2*pi
 z=o.location.z;o.driver_add('location',2).driver.expression=f'{z}+0.3*sin(frame*0.087266+{phase})'
# Wind bends real shared tree vertices; anchored roots and higher crowns move more.
treegn,tid=geom_wave('Wind • anchored tree canopy and branches',tree=True)
for ob in S.objects:
 if ob.name.startswith('Instanced botanical'):
  m=ob.modifiers.new('Animated wind','NODES');m.node_group=treegn;m[tid]=R.random()*2*pi
# Hero views, dry state. Water close angle makes the basin and shoreline readable in one real shot.
S.frame_set(34);cam=S.camera;focus=Vector((36,4,9.4));cam.location=focus+Vector((40,-52,42));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='PERSP';cam.data.lens=41
S.render.resolution_x=1550;S.render.resolution_y=1050;S.cycles.samples=48;S.cycles.use_denoising=False;S.render.filepath=os.path.join(D,'Hero-water-close.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-Hero-water-motion.blend'));bpy.ops.render.render(write_still=True)
