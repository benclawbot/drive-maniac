"""Actual reference-directed 3D environment. Original GT3 mesh data untouched."""
import bpy, math, random, os, json, numpy as np
from mathutils import Vector, noise
from math import sin,cos,pi,sqrt
D=os.path.dirname(__file__);S=bpy.context.scene;R=random.Random(22717)
route=json.load(open(os.path.join(D,'hero-route.json')));P=np.array(route['road']);N=len(P);NN=np.array(route['normal']);BANK=np.array(route['bank']);W=route['width']
# Keep exactly the approved original car source and six livery groups, camera and lights. Replace scenery.
master=bpy.data.objects['Original supplied geometry master']; roots=[o for o in S.objects if o.type=='EMPTY' and o.name.startswith('GT3 car ')]
keep={master,*master.children,*roots}
for o in roots:keep.update(o.children)
for o in list(S.objects):
 if o not in keep and o.type not in ('CAMERA','LIGHT'):bpy.data.objects.remove(o,do_unlink=True)
def mat(name,c,r=.7,m=0,coat=0,trans=0):
 a=bpy.data.materials.new(name);a.use_nodes=True;pr=a.node_tree.nodes.get('Principled BSDF');pr.inputs['Base Color'].default_value=(*c,1);pr.inputs['Roughness'].default_value=r;pr.inputs['Metallic'].default_value=m;pr.inputs['Coat Weight'].default_value=coat;pr.inputs['Coat Roughness'].default_value=.10;pr.inputs['Transmission Weight'].default_value=trans;a.diffuse_color=(*c,1);return a
def nmat(name,c1,c2,scale,rough=.83,bump=.12):
 m=mat(name,c1,rough);n=m.node_tree.nodes;l=m.node_tree.links;p=n.get('Principled BSDF');g=n.new('ShaderNodeNewGeometry');t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=5;t.inputs['Roughness'].default_value=.71;l.new(g.outputs['Position'],t.inputs['Vector']);r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.22;r.color_ramp.elements[0].color=(*c1,1);r.color_ramp.elements[1].position=.8;r.color_ramp.elements[1].color=(*c2,1);l.new(t.outputs['Fac'],r.inputs[0]);l.new(r.outputs[0],p.inputs['Base Color']);b=n.new('ShaderNodeBump');b.inputs['Distance'].default_value=bump;b.inputs['Strength'].default_value=.42;l.new(t.outputs['Fac'],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal']);return m
def mesh(name,vs,fs,materials,smooth=False):
 m=bpy.data.meshes.new(name);m.from_pydata(vs,[],fs);m.update();o=bpy.data.objects.new(name,m);S.collection.objects.link(o)
 for ma in materials:m.materials.append(ma)
 for f in m.polygons:f.use_smooth=smooth
 return o
def cube(name,p,dim,ma,bev=.04):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.name=name;o.dimensions=dim;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(ma)
 if bev:
  m=o.modifiers.new('Soft bevel','BEVEL');m.width=bev;m.segments=2;o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 return o
def ball(name,p,dim,ma,seg=12,rings=8):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,radius=1,location=p);o=bpy.context.object;o.name=name;o.scale=dim;o.data.materials.append(ma)
 for f in o.data.polygons:f.use_smooth=True
 return o
def cylinder(name,a,b,r1,ma,r2=None,verts=10):
 a=Vector(a);b=Vector(b);v=b-a;bpy.ops.mesh.primitive_cone_add(vertices=verts,radius1=r1,radius2=r1 if r2 is None else r2,depth=v.length,location=(a+b)/2);o=bpy.context.object;o.name=name;o.rotation_euler=v.to_track_quat('Z','Y').to_euler();o.data.materials.append(ma)
 for f in o.data.polygons:f.use_smooth=True
 return o
def curve(name,points,r,ma,cyclic=False):
 c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=3;s=c.splines.new('POLY');s.points.add(len(points)-1)
 for p,x in zip(s.points,points):p.co=(*x,1)
 s.use_cyclic_u=cyclic;o=bpy.data.objects.new(name,c);S.collection.objects.link(o);o.data.materials.append(ma);return o
# Road receives exactly geometry generated from verified closed spline, with bank/camber.
asphalt=bpy.data.materials.get('Scanned asphalt • aggregate and patch variation')
# Asphalt in original reference has visible rubber sheen (not uniformly glossy).
an=asphalt.node_tree.nodes;al=asphalt.node_tree.links;ap=an.get('Principled BSDF');rough=ap.inputs['Roughness'];old=rough.links[0].from_socket if rough.is_linked else None
if old:
 mul=an.new('ShaderNodeMath');mul.operation='MULTIPLY';mul.inputs[1].default_value=.72;al.new(old,mul.inputs[0]);al.new(mul.outputs[0],rough)
ap.inputs['Coat Weight'].default_value=.12;ap.inputs['Coat Roughness'].default_value=.26
concrete=nmat('Cast grey slab weathered',(.11,.12,.125),(.30,.30,.29),6,.83,.11)
curbR=bpy.data.materials['Curb red'];curbW=bpy.data.materials['Curb ivory']
bumper=nmat('Rounded graphite impact barrier',(.025,.031,.035),(.075,.08,.085),13,.64,.025)
rubber=nmat('Burnished tyre deposits',(.004,.004,.003),(.025,.023,.021),12,.37,.008)
white=mat('Worn arrow paint',(.88,.85,.74),.61);orange=mat('Jump warning ochre',(.98,.31,.018),.51);metal=mat('Galvanized fence',(.21,.24,.25),.52,.55)
stone=nmat('Weathered layered stone',(.038,.037,.032),(.22,.20,.17),5.7,.87,.45)
def pos(i,d=0,h=0):
 i%=N;p=P[i]+NN[i]*d;return (p[0],p[1],p[2]+BANK[i]*d+h)
def profile(name,prof,materials,sides=(-1,1),paint=False):
 vs=[];fs=[];cs=[]
 for side in sides:
  M=len(prof);off=len(vs)
  for i in range(N):vs.extend(pos(i,side*d,h) for d,h in prof)
  for i in range(N):
   for j in range(M if not paint else M-1):
    a=off+i*M+j;b=off+((i+1)%N)*M+j;c=off+((i+1)%N)*M+(j+1)%M;d=off+i*M+(j+1)%M;fs.append((a,d,c,b) if side==1 else (a,b,c,d));cs.append((i//4)%2 if paint else 0)
 o=mesh(name,vs,fs,materials,not paint)
 if paint:
  for f,c in zip(o.data.polygons,cs):f.material_index=c
 return o
# Surface has three lateral strips to support a subtle crown.
vs=[];fs=[]
for i in range(N):
 for d in (-W/2,-W/4,0,W/4,W/2):vs.append(pos(i,d,.04*(1-(d/(W/2))**2)))
for i in range(N):
 for j in range(4):
  a=i*5+j;b=((i+1)%N)*5+j;fs.append((a,b,b+1,a+1))
road=mesh('Hero road • banked closed asphalt',vs,fs,[asphalt],True);uv=road.data.uv_layers.new(name='Meter scale PBR')
for li in range(len(road.data.loops)):
 v=road.data.vertices[road.data.loops[li].vertex_index].co;uv.data[li].uv=(v.x/3,v.y/3)
solid=road.modifiers.new('Cast deck core','SOLIDIFY');solid.thickness=1.14;solid.offset=-1;road.data.materials.append(concrete);solid.material_offset=1;solid.material_offset_rim=1
# Original reference: continuous dark gray walls with beveled red/white curbs and charcoal rounded padding.
profile('Thick cast concrete slab sides',[(W/2-.24,-1.20),(W/2+1.25,-1.20),(W/2+1.34,-1.06),(W/2+1.34,.015),(W/2+1.22,.09),(W/2-.24,.09)],[concrete])
profile('Wide raised rounded racing curbs',[(W/2-.50,.04),(W/2-.39,.105),(W/2+.76,.105),(W/2+.89,.065)],[curbR,curbW],paint=True)
# Continuous solid rubber bumper profile, flattened broad cap rather than silver rails.
prof=[(W/2+.78,.10),(W/2+1.23,.10),(W/2+1.38,.22),(W/2+1.38,.57),(W/2+1.25,.72),(W/2+.93,.72),(W/2+.78,.57)]
profile('Wide charcoal bumper wall',prof,[bumper])
# Dense arced, variable-width rubber history. Black in apexes and tapered on straight exits.
v=[];f=[]
def sample(t,d,h):
 i=int(math.floor(t));u=t-i;a=np.array(pos(i,d,h));b=np.array(pos(i+1,d,h));return tuple(a*(1-u)+b*u)
for k in range(230):
 t=R.randrange(N);length=R.randint(10,49);strength=abs(BANK[t]);base=R.uniform(-2.8,2.8);swing=R.uniform(-1.1,1.1)
 if strength<.04 and R.random()<.75:continue
 for flip in (-1,1):
  off=len(v)
  for j in range(length+1):
   u=j/length;d=max(-4,min(4,base+flip*.69+swing*sin(u*pi)+.07*sin(j*.32+k)));w=(.09+R.random()*.12)*max(.06,min(1,u*6,(1-u)*6))
   v.extend([sample(t+j,d-w,.056),sample(t+j,d+w,.056)])
  for j in range(length):
   a=off+2*j;f.append((a,a+1,a+3,a+2))
marks=mesh('Layered old tyre drift marks',v,f,[rubber],True);marks.visible_shadow=False
# Checkered start and ramp chevrons (surface geometry follows grade and bank).
def patch(name,i,a,b,l,ma,h=.065):
 n=Vector(NN[i%N]);pp=Vector(pos(i,0,h));t=(Vector(P[(i+2)%N])-Vector(P[(i-2)%N])).normalized();q=pp+t*l
 return mesh(name,[tuple(pp+n*a),tuple(pp+n*b),tuple(q+n*b),tuple(q+n*a)],[(0,1,2,3)],[ma])
for row in range(2):
 for j in range(14):patch('Checkered starting line',int(row*1.6),-4.2+j*.6,-4.2+(j+1)*.6,.55,white if (j+row)%2 else rubber)
# Slope crest warning markings; physical road is continuous, true airborne mechanics remain a separate task.
for k in range(3):
 i=840+k*5;patch('Crest warning band',i,-4.0,4.0,.28,orange)
# Terrain generated around route, with deeply cut coastal valley and real elevation transitions.
# Use a low route constraint at overpass, omit high bridge segment near central valley.
X=np.linspace(-68,70,226);Y=np.linspace(-51,48,164);xx,yy=np.meshgrid(X,Y);x=xx.ravel();y=yy.ravel()
def smooth(a):return np.clip(a,0,1)**2*(3-2*np.clip(a,0,1))
dl=np.sqrt(((x+29)/36)**2+((y+2)/42)**2);dr=np.sqrt(((x-29)/39)**2+((y-3)/39)**2)
shore=1-np.minimum(dl,dr)+.040*np.sin(x*.19+y*.08)+.025*np.sin(y*.38-x*.2)
# Elevated, asymmetrically terraced land. Cliff drop near water rather than flat islands.
east=17+8*np.exp(-((x-34)**2+(y-24)**2)/300);west=11+10*np.exp(-((x+32)**2+(y+20)**2)/260)
base=np.where(x>0,east,west);h=-1.0+base*smooth(shore/.23)
h+=smooth(shore/.20)*(1.6*np.sin(x*.16)*np.cos(y*.17)+.95*np.sin(x*.63+y*.35)+.4*np.sin(x*1.45-y*.85))
# Cliff waterfall bowl with near-vertical north bank and pool carved below sea level.
bowl=np.exp(-((x-37)/7.9)**2-((y-5)/7.2)**2);h=h*(1-smooth(bowl*1.6))-.7*smooth(bowl*1.6)
# Open tidal cut between islands, visible under crossing.
channel=np.exp(-((x-.12*y)/4.0)**2);h=h*(1-channel*.94)-.7*channel
# Reconcile terrain under all non-bridge road sections; low track takes precedence.
bridge=(P[:,2]>14)&(np.abs(P[:,0])<13)&(np.abs(P[:,1])<13)
for st in range(0,len(x),400):
 en=min(len(x),st+400);dx=x[st:en,None]-P[None,:,0];dy=y[st:en,None]-P[None,:,1];dd=dx*dx+dy*dy
 valid=dd.copy();valid[:,bridge]=1e8;idx=valid.argmin(1);dist=np.sqrt(valid[np.arange(en-st),idx]);z=P[idx,2]
 off=dx[np.arange(en-st),idx]*NN[idx,0]+dy[np.arange(en-st),idx]*NN[idx,1];target=z+BANK[idx]*off-1.24
 influence=1-smooth((dist-5.9)/5.6)
 h[st:en]=h[st:en]*(1-influence)+target*influence
 # Cut terrain to the lowest nearby deck envelope, including both shoulders where two grades approach.
 # This avoids vertical spikes caused by nearest-spline selection switching branches.
 off_all=dx*NN[None,:,0]+dy*NN[None,:,1]
 lower_cap=np.where((valid<7.6**2),P[None,:,2]+BANK[None,:]*off_all-1.28,1e6).min(axis=1)
 h[st:en]=np.minimum(h[st:en],lower_cap)
 # Any high bridge overpass: leave at least 4m of physical clearance below its deck.
 dh=np.min(dd[:,bridge],axis=1);j=np.argmin(dd[:,bridge],axis=1);high=P[bridge][j,2]
 h[st:en]=np.where(dh<36,np.minimum(h[st:en],high-4.4),h[st:en])
# Road cut terrain material with grass only on upward-facing regions, rock strata on cliff sides.
terrain=mat('Cliff terrain biome blend',(.14,.24,.04),.87);n=terrain.node_tree.nodes;l=terrain.node_tree.links;pr=n.get('Principled BSDF');g=n.new('ShaderNodeNewGeometry');sep=n.new('ShaderNodeSeparateXYZ');l.new(g.outputs['Normal'],sep.inputs[0]);slope=n.new('ShaderNodeMapRange');slope.inputs['From Min'].default_value=.38;slope.inputs['From Max'].default_value=.77;l.new(sep.outputs['Z'],slope.inputs['Value'])
sepP=n.new('ShaderNodeSeparateXYZ');l.new(g.outputs['Position'],sepP.inputs[0]);shoreMap=n.new('ShaderNodeMapRange');shoreMap.inputs['From Min'].default_value=.1;shoreMap.inputs['From Max'].default_value=2.3;l.new(sepP.outputs['Z'],shoreMap.inputs['Value'])
def noise_node(scale,detail=4,vec=None):
 t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=detail;t.inputs['Roughness'].default_value=.7;l.new(vec or g.outputs['Position'],t.inputs['Vector']);return t
t=noise_node(1.35);r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.20;r.color_ramp.elements[0].color=(.058,.115,.018,1);r.color_ramp.elements[1].position=.82;r.color_ramp.elements[1].color=(.34,.48,.078,1);mid=r.color_ramp.elements.new(.49);mid.color=(.14,.245,.028,1);l.new(t.outputs['Fac'],r.inputs[0])
vscale=n.new('ShaderNodeVectorMath');vscale.operation='MULTIPLY';vscale.inputs[1].default_value=(.8,.8,3.3);l.new(g.outputs['Position'],vscale.inputs[0]);rt=noise_node(1.1,5,vscale.outputs[0]);rr=n.new('ShaderNodeValToRGB');rr.color_ramp.elements[0].position=.18;rr.color_ramp.elements[0].color=(.035,.032,.029,1);rr.color_ramp.elements[1].position=.8;rr.color_ramp.elements[1].color=(.19,.17,.14,1);l.new(rt.outputs['Fac'],rr.inputs[0])
mix=n.new('ShaderNodeMixRGB');l.new(slope.outputs[0],mix.inputs[0]);l.new(rr.outputs[0],mix.inputs[1]);l.new(r.outputs[0],mix.inputs[2])
sand=n.new('ShaderNodeMixRGB');l.new(shoreMap.outputs[0],sand.inputs[0]);sand.inputs[1].default_value=(.77,.65,.35,1);l.new(mix.outputs[0],sand.inputs[2]);l.new(sand.outputs[0],pr.inputs['Base Color'])
fine=noise_node(14,3);b=n.new('ShaderNodeBump');b.inputs['Distance'].default_value=.45;b.inputs['Strength'].default_value=.72;l.new(fine.outputs['Fac'],b.inputs['Height']);l.new(b.outputs[0],pr.inputs['Normal'])
H=h.reshape(len(Y),len(X));vs=list(zip(x,y,h));fs=[]
for j in range(len(Y)-1):
 for i in range(len(X)-1):
  a=j*len(X)+i;fs.append((a,a+1,a+len(X)+1,a+len(X)))
land=mesh('Sculpted connected cliff terraces and coast',vs,fs,[terrain],True)
def height(x,y):
 i=min(len(X)-2,max(0,int((x-X[0])/(X[1]-X[0]))));j=min(len(Y)-2,max(0,int((y-Y[0])/(Y[1]-Y[0]))));a=(x-X[i])/(X[1]-X[0]);b=(y-Y[j])/(Y[1]-Y[0]);return (1-b)*((1-a)*H[j,i]+a*H[j,i+1])+b*((1-a)*H[j+1,i]+a*H[j+1,i+1])
def near(x,y):return float(np.min((P[::3,0]-x)**2+(P[::3,1]-y)**2))
def slope_at(x,y):return math.hypot(height(x+.4,y)-height(x-.4,y),height(x,y+.4)-height(x,y-.4))/.8
# Sculpted foreground rock faces with irregular multiscale geometry, reused by linked instances.
rockprotos=[]
for k in range(7):
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1);o=bpy.context.object;o.name='Rock prototype '+str(k)
 for v in o.data.vertices:
  p=v.co;fac=1+.17*noise.noise_vector(p*2.7+Vector((k,0,0)))[0]+.07*sin(p.z*19+p.x*5);p*=fac;p.z*=1.25
 o.data.materials.append(stone)
 for f in o.data.polygons:f.use_smooth=True
 rockprotos.append(o.data);bpy.data.objects.remove(o,do_unlink=True)
rocks=0
for k in range(1800):
 x=R.uniform(-65,65);y=R.uniform(-46,42);z=height(x,y)
 if z<-.5 or near(x,y)<7**2:continue
 steep=slope_at(x,y)
 if steep<.9 and R.random()>.028:continue
 s=R.uniform(.65,2.8)
 if near(x,y)<(6.45+s*1.14)**2:continue
 o=bpy.data.objects.new('Linked cliff outcrop',R.choice(rockprotos));S.collection.objects.link(o);o.location=(x,y,z-.30);o.scale=(s,s*R.uniform(.65,1.3),s*R.uniform(.7,1.65));o.rotation_euler=(R.uniform(-.2,.2),R.uniform(-.4,.4),R.random()*2*pi);rocks+=1
 if rocks>240:break
# Clear turquoise coast with depth dependent bottom, actual reflections and two scale ripples.
sea=mat('Coastal water transparent turquoise',(.025,.33,.29),.115,.0,.31,.76);p=sea.node_tree.nodes.get('Principled BSDF');p.inputs['IOR'].default_value=1.333
n=sea.node_tree.nodes;l=sea.node_tree.links;g=n.new('ShaderNodeNewGeometry');t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=1.1;t.inputs['Detail'].default_value=3;l.new(g.outputs['Position'],t.inputs['Vector'])
b=n.new('ShaderNodeBump');b.inputs['Distance'].default_value=.13;b.inputs['Strength'].default_value=.28;l.new(t.outputs['Fac'],b.inputs['Height']);t2=n.new('ShaderNodeTexNoise');t2.inputs['Scale'].default_value=5.3;t2.inputs['Detail'].default_value=2;l.new(g.outputs['Position'],t2.inputs['Vector']);b2=n.new('ShaderNodeBump');b2.inputs['Distance'].default_value=.035;b2.inputs['Strength'].default_value=.19;l.new(t2.outputs['Fac'],b2.inputs['Height']);l.new(b.outputs[0],b2.inputs['Normal']);l.new(b2.outputs[0],p.inputs['Normal'])
seabed=nmat('Sand below clear coastal water',(.52,.65,.40),(.85,.83,.55),2.4,.83,.10)
cube('Ocean sand bed',(0,0,-2.1),(400,400,.4),seabed,0);cube('Actual refractive coastal water',(0,0,.035),(400,400,.09),sea,0)
# Shoreline foam is generated from heightfield zero crossing in small separated ribbons.
foam=mat('Wave foam milk white',(.89,.99,.94),.48,0,.15,.15)
fv=[];ff=[]
for j in range(len(Y)-1):
 for i in range(len(X)-1):
  z=H[j,i];x=X[i];y=Y[j]
  if (z<.07<H[j,i+1] or z>.07>H[j,i+1] or z<.07<H[j+1,i] or z>.07>H[j+1,i]) and R.random()<.63:
   a=len(fv);w=R.uniform(.1,.37);fv.extend([(x-w,y-.22,.105),(x+w,y-.19,.105),(x+w,y+.19,.106),(x-w,y+.22,.106)]);ff.append((a,a+1,a+2,a+3))
mesh('Broken shoreline foam',fv,ff,[foam])
# Waterfall occupies actual carved basin: top sheet spills from a carved rock ledge into low water.
# Stone cliffs flanking a curved layered sheet, no white spike geometry.
fallmat=mat('Flowing sheet of waterfall',(.71,.91,.93),.24,0,.25,.18);p=fallmat.node_tree.nodes.get('Principled BSDF');p.inputs['IOR'].default_value=1.333
n=fallmat.node_tree.nodes;l=fallmat.node_tree.links;tc=n.new('ShaderNodeTexCoord');vm=n.new('ShaderNodeVectorMath');vm.operation='MULTIPLY';vm.inputs[1].default_value=(22,12,.21);l.new(tc.outputs['Generated'],vm.inputs[0]);nt=n.new('ShaderNodeTexNoise');nt.inputs['Scale'].default_value=8;nt.inputs['Detail'].default_value=4;l.new(vm.outputs[0],nt.inputs['Vector']);r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].color=(.35,.70,.72,1);r.color_ramp.elements[1].color=(.95,1,1,1);l.new(nt.outputs['Fac'],r.inputs[0]);l.new(r.outputs[0],p.inputs['Base Color']);b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.4;b.inputs['Distance'].default_value=.14;l.new(nt.outputs['Fac'],b.inputs['Height']);l.new(b.outputs[0],p.inputs['Normal'])
# waterfall behind lower hairpin, with a natural rock wall and basin.
wx,wy=40,12.0;topz=17.0;bottom=0.65
for j in range(14):
 x=wx+R.uniform(-5,5);y=wy+R.uniform(.9,3.5);z=R.uniform(6,8.5);s=R.uniform(1.5,2.7);o=bpy.data.objects.new('Layered waterfall cliff',R.choice(rockprotos));S.collection.objects.link(o);o.location=(x,y,z);o.scale=(s,s*.9,R.uniform(6.0,7.2));o.rotation_euler.z=R.random()*pi
# Top pool feeding the cliff; broad sheet and a secondary narrower spill.
for layer in range(2):
 vs=[];fs=[];M=36;K=64
 for j in range(K+1):
  t=j/K
  for i in range(M+1):
   u=i/M;w=(5.2 if layer==0 else 2.0)*(1+.15*t);x=wx+(u-.5)*w+(0 if layer==0 else 3.7)+.10*sin(u*29+t*9)
   y=wy-4.4*t*t-.14*layer+.08*sin(u*26+t*10);z=topz*(1-t)+bottom*t+.05*sin(u*46+t*20);vs.append((x,y,z))
 for j in range(K):
  for i in range(M):
   a=j*(M+1)+i;fs.append((a,a+1,a+M+2,a+M+1))
 o=mesh('Continuous translucent cascade sheet '+str(layer),vs,fs,[fallmat],True);m=o.modifiers.new('Water thickness','SOLIDIFY');m.thickness=.035
# Dense base foam and mist clusters use linked objects and subtle translucent volume.
mistmat=bpy.data.materials.new('Cascade mist volume');mistmat.use_nodes=True;n=mistmat.node_tree.nodes;n.clear();pr=n.new('ShaderNodeVolumePrincipled');pr.inputs['Density'].default_value=.29;pr.inputs['Color'].default_value=(.88,.97,1,1);out=n.new('ShaderNodeOutputMaterial');mistmat.node_tree.links.new(pr.outputs['Volume'],out.inputs['Volume'])
for k in range(23):
 a=R.random()*2*pi;rad=sqrt(R.random())*3.9;ball('Cascade foam cluster',(wx+rad*cos(a),wy-4.7+rad*sin(a)*.65,.16+R.random()*.18),(.25+R.random()*.63,.2+R.random()*.56,.07+R.random()*.17),foam,10,6)
for k in range(6):ball('Soft waterfall mist',(wx+R.uniform(-2.8,2.8),wy-4.4+R.uniform(-1.4,.8),R.uniform(.7,2.4)),(1.7,1.0,1.3),mistmat,14,8)
# Bridge piers only where genuine deck clearance exists, never across a low roadway.
for i in range(0,N,15):
 x,y,z=P[i];base=height(x,y);clear=z-base
 if clear<2.4:continue
 # avoid any other low road within its width around high bridge
 dd=np.linalg.norm(P[:,:2]-P[i,:2],axis=1);ids=np.arange(N);sep=np.minimum(abs(ids-i),N-abs(ids-i));iflow=np.any((dd<8)&(sep>30)&(P[:,2]<z-4))
 if iflow:continue
 cube('Structural bridge pier',(x,y,(z-1.22+base)/2),(2.5,2.0,max(.5,z-1.22-base)),concrete,.16)
# Original diverse vegetation prototypes: mesh branches, fine leaves, palms and needle conifers.
bark=nmat('Bark brown ridges',(.055,.024,.012),(.23,.13,.065),13,.88,.06)
leafcols=[(.055,.33,.04),(.12,.40,.045),(.64,.035,.018),(.83,.40,.018),(.39,.035,.61),(.03,.24,.13),(.32,.52,.065)]
def leafmat(k):
 c=leafcols[k];m=nmat('Leaf shade '+str(k),tuple(a*.45 for a in c),tuple(min(1,a*1.3) for a in c),19,.62,.014);p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Subsurface Weight'].default_value=.08;p.inputs['Subsurface Radius'].default_value=(.25,.55,.11);return m
lm=[leafmat(k) for k in range(7)]
# Merge foliage and branch geometry into one shared mesh, avoid thousands of separate draw calls.
def tree_proto(kind):
 verts=[];faces=[];mids=[]
 def face(a,b,c,matidx):
  j=len(verts);verts.extend([tuple(a),tuple(b),tuple(c)]);faces.append((j,j+1,j+2));mids.append(matidx)
 def branch(a,b,r,t=.5):
  a=Vector(a);b=Vector(b);dir=(b-a).normalized();u=dir.cross(Vector((0,1,0)))
  if u.length<.01:u=dir.cross(Vector((1,0,0)))
  u.normalize();v=dir.cross(u);seg=8;idx=len(verts)
  for p,rr in ((a,r),(b,r*t)):
   for j in range(seg):q=2*pi*j/seg;verts.append(tuple(p+rr*(u*cos(q)+v*sin(q))))
  for j in range(seg):q=(j+1)%seg;faces.append((idx+j,idx+q,idx+seg+q,idx+seg+j));mids.append(0)
 def leaf(p,a,b,w,idx):
  p=Vector(p);a=Vector(a);s=Vector(b);m=p+a*.5;z=Vector((0,0,w*.13));i=len(verts);verts.extend([tuple(p),tuple(m+s*w),tuple(p+a),tuple(m-s*w),tuple(m+z)]);faces.extend([(i,i+1,i+4),(i+1,i+2,i+4),(i+2,i+3,i+4),(i+3,i,i+4)]);mids.extend([idx]*4)
 # all archetypes 1m normalized height, scaled at placement.
 if kind==6: # palm, curved trunk and eight feathered fronds
  prev=Vector((0,0,0))
  for j in range(1,10):
   t=j/9;q=Vector((.15*t*t,.035*sin(t*2),t*.88));branch(prev,q,.036*(1-.35*t),.86);prev=q
  for f in range(9):
   a=f*2*pi/9;u=Vector((cos(a),sin(a),0));side=Vector((-sin(a),cos(a),0));prev=Vector((.15,.03,.88))
   for j in range(1,13):
    t=j/12;q=Vector((.15,.03,.88))+u*(t*.58)+Vector((0,0,.16*sin(t*pi)-.22*t*t));branch(prev,q,.012*(1-t)+.001,.7);prev=q
    for s in (-1,1):leaf(q,side*(s*.13*(1-t))+u*.055+Vector((0,0,-.045)),u,.014,kind+1)
 elif kind==5: # fir with dense tapered whorls
  branch((0,0,0),(0,0,1.07),.035,.12)
  for j in range(13):
   h=.18+j*.061;rad=.33*(1-h*.87)
   for a in range(7):
    th=a*2*pi/7+j*.63;u=Vector((cos(th),sin(th),0));v=Vector((-sin(th),cos(th),0));end=u*rad+Vector((0,0,h-.05));branch((0,0,h),end,.015,.15)
    for k in range(18):
     t=R.random();p=Vector((0,0,h)).lerp(end,t)+v*R.uniform(-.025,.025);leaf(p,u*.08+v*R.uniform(-.06,.06)+Vector((0,0,R.uniform(-.035,.025))),v,.018,kind+1)
 else: # varied deciduous crowns with visible branching and clustered curved leaves
  bend=Vector((R.uniform(-.12,.12),R.uniform(-.08,.08),.57));branch((0,0,0),bend,.055,.53)
  for j in range(10):
   a=j*2.399;rad=R.uniform(.20,.39);z=R.uniform(.64,1.05);center=Vector((cos(a)*rad,sin(a)*rad,z));branch(bend*.75,center,.026,.14)
   for sub in range(3):
    p=center+Vector((R.uniform(-.13,.13),R.uniform(-.13,.13),.06));branch(center,p,.012,.12)
    for k in range(90):
     q=p+Vector((R.gauss(0,.077),R.gauss(0,.077),R.gauss(0,.057)));a=R.random()*2*pi;ln=R.uniform(.032,.07);leaf(q,Vector((cos(a)*ln,sin(a)*ln,R.uniform(-.023,.025))),Vector((-sin(a),cos(a),.12)),ln*.36,kind+1)
 o=mesh('Botanical source '+str(kind),verts,faces,[bark]+lm,True)
 for f,i in zip(o.data.polygons,mids):f.material_index=i
 m=o.data;bpy.data.objects.remove(o,do_unlink=True);return m
trees=[tree_proto(k) for k in range(7)];count=0
for k in range(4800):
 x=R.uniform(-63,66);y=R.uniform(-44,44);z=height(x,y)
 if z<1.0 or near(x,y)<8.2**2 or slope_at(x,y)>.95 or ((x-37)**2+(y-9)**2)<9**2:continue
 kind=R.choices(range(7),weights=[4,3,2,2,1.3,4,1.8])[0]
 # palms mostly coastal, firs on highest rocky ridges
 if z<4 and R.random()<.55:kind=6
 elif z>16 and R.random()<.44:kind=5
 h=R.uniform(2.8,6.2) if kind!=6 else R.uniform(3.8,6.8)
 o=bpy.data.objects.new('Instanced botanical '+str(kind),trees[kind]);S.collection.objects.link(o);o.location=(x,y,z-.03);o.scale=(h,h,h);o.rotation_euler.z=R.random()*2*pi;count+=1
 if count>=270:break
# Dense local groundcover blades, blossoms and fern-like clusters, explicit real geometry rather than flat texture.
flower=[mat('Ivory daisy',(.97,.94,.78),.73),mat('Golden meadow flower',(.95,.61,.035),.72),mat('Blue wildflower',(.05,.28,.86),.68),mat('Magenta bloom',(.75,.05,.42),.68)]
grassm=[mat('Grass tuft '+str(k),c,.91) for k,c in enumerate([(.10,.24,.025),(.21,.38,.043),(.39,.48,.07),(.062,.19,.028)])]
gv=[];gf=[];gm=[];fv=[];ff=[];fm=[]
accepted=0
for k in range(95000):
 x=R.uniform(-65,66);y=R.uniform(-46,44);z=height(x,y)
 if z<.5 or near(x,y)<6.45**2 or slope_at(x,y)>1.15 or ((x-37)**2+(y-9)**2)<7**2:continue
 ht=R.uniform(.13,.5);a=R.random()*2*pi;w=R.uniform(.022,.045)
 for j in range(3):
  q=a+j*2.399;dx=cos(q)*w;dy=sin(q)*w;i=len(gv);gv.extend([(x-dx,y-dy,z),(x+dx,y+dy,z),(x+dy*2,y-dx*2,z+ht*R.uniform(.65,1.25))]);gf.append((i,i+1,i+2));gm.append(R.randrange(4))
 if R.random()<.32+(.2*sin(x*.5)*cos(y*.3)):
  z+=ht*.68;rad=R.uniform(.07,.13);i=len(fv);fv.extend([(x-rad,y,z),(x,y-rad,z),(x+rad,y,z),(x,y+rad,z),(x,y,z+rad*.4)]);ff.extend([(i,i+1,i+4),(i+1,i+2,i+4),(i+2,i+3,i+4),(i+3,i,i+4)]);co=int(abs(sin(x*.16)+cos(y*.12))*3)%4;fm.extend([co]*4)
 accepted+=1
 if accepted>23000:break
o=mesh('Dense grass groundcover',gv,gf,grassm)
for f,i in zip(o.data.polygons,gm):f.material_index=i
o=mesh('Dense flowering meadow patches',fv,ff,flower,True)
for f,i in zip(o.data.polygons,fm):f.material_index=i
# Scenic rail crossing on a genuine low coastal shelf. Tracks/train are original geometry.
railsteel=mat('Rail polished steel',(.32,.34,.36),.38,.8);railwood=nmat('Sleepers distressed wood',(.075,.042,.018),(.23,.145,.065),9,.87,.04)
trainwhite=mat('Railcar cream enamel',(.85,.87,.86),.25,.14,.7);trainred=mat('Railcar vivid vermilion',(.73,.024,.018),.28,.18,.7);trainglass=mat('Passenger train windows',(.023,.058,.080),.12,.15,.5);under=mat('Train undercarriage',(.025,.03,.034),.71,.3)
# A curved shore viaduct at the toe of the cliff, below the track. Continuous tracks with shared sleeper meshes.
railP=[Vector((-49+i*.69,-45+2.2*sin(i*.032),1.4+.15*sin(i*.035))) for i in range(144)]
for d in (-.85,.85):curve('Coastal railway steel rail',[p+Vector((0,d,.22)) for p in railP],.075,railsteel)
curve('Coastal railway ballast beam',railP,.94,stone)
sleep=cube('Sleeper master',(-999,-999,-999),(.27,2.3,.12),railwood,.025);sleep.hide_render=True
for i,p in enumerate(railP):
 o=bpy.data.objects.new('Linked railway sleeper',sleep.data);S.collection.objects.link(o);o.location=p+Vector((0,0,.06))
 if i%11==0:cube('Rail causeway support',(p.x,p.y,.49),(1.1,2.2,1.5),concrete,.08)
# Three brightly colored carriages, windows, pantograph and wheel assemblies.
for j in range(3):
 x=-33+j*9.9;y=-45+2.2*sin(((x+49)/.69)*.032);z=1.4+.15*sin(((x+49)/.69)*.035)
 cube('Train main body',(x,y,z+1.0),(9.35,1.72,1.70),trainwhite,.24);cube('Train red waist stripe',(x,y,z+.72),(9.2,1.75,.26),trainred,.055);cube('Train charcoal roof',(x,y,z+1.9),(8.9,1.61,.13),under,.065)
 for side in (-1,1):
  for n in range(6):cube('Train passenger window',(x-3.65+n*1.43,y+side*.87,z+1.26),(1.10,.055,.58),trainglass,.055)
  for p in (-2.9,2.9):ball('Train black bogie',(x+p,y+side*.69,z+.15),(.51,.24,.37),under,12,6)
 if j==0:cube('Train cab windscreen',(x-4.66,y,z+1.27),(.06,1.38,.53),trainglass,.045)
# Small marshal/viewing terrace with safety fence, flags and colourful spectators.
flagm=[mat('Flag '+str(k),c,.55) for k,c in enumerate([(.9,.035,.025),(.99,.68,.02),(.035,.28,.92),(.15,.75,.13)])]
skin=mat('Spectator skin',(.62,.37,.23),.76)
for k,i in enumerate([118,192,640]):
 p=Vector(pos(i,7.9,0));base=height(p.x,p.y)
 # Only put scenery on safe shoulder outside racing envelope, with its own raised platform.
 if p.z-base>5 or base<1:continue
 p.z=base+.15;cube('Spectator viewing terrace',(p.x,p.y,p.z),(4.4,3.2,.30),railwood,.08)
 for a in range(5):
  q=p+Vector(((-1.5+a*.72),-1.4,0));cylinder('Fence post',q,q+Vector((0,0,1.05)),.045,railwood,.035)
 curve('Terrace fence',[p+Vector((-1.8,-1.4,.87)),p+Vector((1.8,-1.4,.87))],.06,railwood)
 for j in range(8):
  q=p+Vector((R.uniform(-1.6,1.6),R.uniform(-.9,.9),.15));cylinder('Spectator body',q+Vector((0,0,.17)),q+Vector((0,0,.62)),.12,flagm[j%4],.09,8);ball('Spectator head',q+Vector((0,0,.76)),(.115,.105,.13),skin,10,6)
 q=p+Vector((1.9,.9,0));cylinder('Festival flag pole',q,q+Vector((0,0,2.5)),.035,metal,.027);a=q+Vector((0,0,2.4));mesh('Vivid waving flag',[tuple(a),tuple(a+Vector((.95,.09,-.11))),tuple(a+Vector((.88,-.04,-.68))),tuple(a+Vector((0,0,-.6)))],[(0,1,2,3)],[flagm[k%4]])

# Car groups linked from approved original. Place a pack around both elevation tiers.
roots=sorted(roots,key=lambda o:int(o.name.split()[2]))
indices=[30,43,57,71,87,103]
for k,root in enumerate(roots):
 i=indices[k];d=P[(i+2)%N]-P[(i-2)%N];root.location=pos(i,(-1.25 if k%2 else 1.25),.055);root.rotation_euler=(-math.atan2(d[2],math.hypot(d[0],d[1])),BANK[i],math.atan2(d[1],d[0])+pi/2+.08*sin(k))
for k,i in enumerate([155,188,235,281,325,367,421,466,510,556,615,684,763,899]):
 src=roots[k%6];root=src.copy();root.name='GT3 hero extra '+str(k);S.collection.objects.link(root);d=P[(i+2)%N]-P[(i-2)%N];root.location=pos(i,(-1.35 if k%2 else 1.25),.055);root.rotation_euler=(-math.atan2(d[2],math.hypot(d[0],d[1])),BANK[i],math.atan2(d[1],d[0])+pi/2+.12*sin(k))
 for child in src.children:
  c=child.copy();c.data=child.data;S.collection.objects.link(c);c.parent=root
# Warm sunlight and real HDRI environment, no unrelated purple reflections.
S.world.use_nodes=True;n=S.world.node_tree.nodes;l=S.world.node_tree.links;n.clear();env=n.new('ShaderNodeTexEnvironment');env.image=bpy.data.images.load(os.path.join(D,'../pbr/meadow_2_2k.hdr'),check_existing=True);env.image.pack();bg=n.new('ShaderNodeBackground');bg.inputs['Strength'].default_value=.45;l.new(env.outputs[0],bg.inputs[0]);out=n.new('ShaderNodeOutputWorld');l.new(bg.outputs[0],out.inputs[0])
sun=next((o for o in S.objects if o.type=='LIGHT' and o.data.type=='SUN'),None)
if not sun:bpy.ops.object.light_add(type='SUN');sun=bpy.context.object
sun.location=(-65,-50,89);sun.rotation_euler=(Vector((15,5,4))-sun.location).to_track_quat('-Z','Y').to_euler();sun.data.energy=3.4;sun.data.angle=math.radians(4.5);sun.data.color=(1,.91,.76)
S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=.35
cam=S.camera;focus=Vector((17,-1,10));cam.location=focus+Vector((15,-90,77));cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='PERSP';cam.data.lens=39;cam.data.dof.use_dof=False
S.render.engine='CYCLES';S.cycles.samples=40;S.cycles.use_denoising=False;S.cycles.max_bounces=5;S.cycles.transmission_bounces=4;S.render.resolution_x=1600;S.render.resolution_y=1100;S.render.filepath=os.path.join(D,'Hero-dry-v3.png')
print('Scene:',len(S.objects),'objects; tree instances',count,'rock instances',rocks,'grass clumps',accepted,flush=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D,'Cascade-Hero-v3.blend'));bpy.ops.render.render(write_still=True)
