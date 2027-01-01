#!/usr/bin/env python3
"""Matched 3D native material fixture using actual city geometry and scan maps.
Uses the shipped material functions with a fixed diagnostic light; not full gameplay."""
import pathlib,sys,json,math
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
data=json.loads(pathlib.Path(sys.argv[1]).read_text())
old=(ROOT/'src/architecture-material-v62.js').read_text().split('export const ARCH_FACADE_GLSL=`',1)[1].split('`;',1)[0];old=old.replace('dmArchLuma','oldArchLuma').replace('dmArchRand','oldArchRand')
new=(ROOT/'src/architecture-material-v63.js').read_text().split('export const ARCH_PBR_GLSL=`',1)[1].split('`;',1)[0]
vs='''#version 300 es
layout(location=0)in vec3 pos;layout(location=1)in vec3 norm;layout(location=2)in vec2 uvIn;layout(location=3)in vec3 pigment;layout(location=4)in vec3 local;layout(location=5)in vec2 origin;
uniform mat4 vp;out vec3 world,nrm,col,lp;out vec2 uv,seedOrigin;
void main(){world=pos;nrm=norm;col=pigment;lp=local;uv=uvIn;seedOrigin=origin;gl_Position=vp*vec4(pos,1.);}'''
fs='''#version 300 es
precision highp float;in vec3 world,nrm,col,lp;in vec2 uv,seedOrigin;out vec4 pixel;
uniform sampler2D albedo,normalMap,armMap,oldExtra;
uniform vec3 eye;uniform vec2 repeatMetres;uniform float newVersion,kind,lit,strength,roughness,metallic;
''' + old + new + '''
vec3 srgb(vec3 c){return pow(c,vec3(2.2));}
mat3 frame(vec3 n,vec3 p,vec2 uvv){
 vec3 d1=dFdx(p),d2=dFdy(p);vec2 t1=dFdx(uvv),t2=dFdy(uvv);
 vec3 a=cross(d2,n),b=cross(n,d1),T=a*t1.x+b*t2.x,B=a*t1.y+b*t2.y;
 float s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-8));return mat3(T*s,B*s,n);
}
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 vec3 N=normalize(nrm),surface=col,E=normalize(eye-world),sun=normalize(vec3(-.58,.89,.55));
 vec3 gn=normalize(cross(dFdx(world),dFdy(world)));float top=step(.62,abs(gn.y));
 vec2 metres=dmArchProject(world,gn);float seed=dmArchHash(floor(seedOrigin*.71));
 float r=roughness,m=metallic,ao=1.;vec3 glow=vec3(0.);
 if(kind<.5){
  if(newVersion>.5){vec2 u=metres/repeatMetres+vec2(seed,seed*.3819);vec3 a=srgb(texture(albedo,u).rgb),nr=texture(normalMap,u).rgb*2.-1.;nr.xy*=strength;vec3 arm=texture(armMap,u).rgb;N=normalize(frame(N,world,u)*nr);r=clamp(mix(r,arm.g,.85),.20,.98);m*=arm.b;ao=mix(1.,arm.r,.48);surface=dmArchPigment(col,a,seed,metres,lp.y,top,m>.2?.48:1.);
  }else{vec3 a=srgb(texture(albedo,metres*.71).rgb),b=srgb(texture(oldExtra,metres*.34).rgb);vec4 d=dmArchFinish(metres,lp.y,seed,top,a,b,mix(.10,.92,step(.48,seed)),0.);surface*=d.x;r=mix(r,d.z,.8);}
 }else if(kind<1.5){
  vec4 f=dmArchPane(uv,oldArchRand(floor(seedOrigin*17.)),0.);
  vec3 refl=mix(vec3(.035,.066,.10),vec3(.17,.30,.43),f.z),inside=col*(lit>.5?.09+.28*f.y:.05+.10*f.y),rim=mix(vec3(.045,.06,.072),vec3(.23,.26,.28),f.w);
  surface=mix(rim,inside+refl*.58,f.x);r=mix(.65,.19,f.x);m=mix(.13,.38,f.x);glow=col*lit*f.x*f.y*.19;
 }else if(kind<2.5){if(newVersion>.5)glow=col*.12;}
 else{surface=vec3(.16,.20,.23);r=.94;m=0.;}
 float diffuse=max(dot(N,sun),0.);vec3 halfv=normalize(sun+E);
 float ndh=max(0.,dot(N,halfv)),ndv=max(.001,dot(N,E)),a2=pow(max(.09,r),4.);
 float D=a2/(3.14159*pow(ndh*ndh*(a2-1.)+1.,2.));
 vec3 F=mix(vec3(.04),surface,m);F+= (1.-F)*pow(1.-max(dot(halfv,E),0.),5.);
 vec3 spec=min(D*.24*F*diffuse/max(.20,ndv),vec3(.9));
 vec3 sky=mix(vec3(.26,.32,.38),vec3(.52,.64,.79),max(N.y,0.));
 vec3 c=surface*(sky+.94*diffuse*vec3(1.,.86,.69))*ao+spec+glow;
 pixel=vec4(pow(aces(c*1.1),vec3(1./2.2)),1.);
}'''
pr=program(vs,fs)
bind(G,'glUniform2f',None,[I,F,F])
def normalize(a):return a/np.linalg.norm(a)
def camera(eye,target):
 f=normalize(target-eye);r=normalize(np.cross(f,[0,1,0]));u=np.cross(r,f)
 view=np.eye(4,dtype=np.float32);view[:3,:3]=[r,u,-f];view[:3,3]=-view[:3,:3]@eye
 angle=math.radians(48)/2;near=.2;far=150.;k=1/math.tan(angle)
 proj=np.array([[k/(W/H),0,0,0],[0,k,0,0],[0,0,-(far+near)/(far-near),-2*far*near/(far-near)],[0,0,-1,0]],np.float32)
 return proj@view
def tex(path):
 im=np.ascontiguousarray(Image.open(ROOT/'assets/pbr'/path).convert('RGBA'),dtype=np.uint8)
 G.glGenTextures(1,C.byref(t:=U()));G.glBindTexture(0x0de1,t)
 G.glTexImage2D(0x0de1,0,0x8058,im.shape[1],im.shape[0],0,0x1908,0x1401,im.ctypes.data)
 for k,v in [(0x2801,0x2703),(0x2800,0x2601),(0x2802,0x2901),(0x2803,0x2901)]:G.glTexParameteri(0x0de1,k,v)
 G.glGenerateMipmap(0x0de1);return t
maps={}
for key in ['plaster','roof','pavers','brick','brickAlt','metal','stone','wood']:
 if key in ['plaster','roof','pavers']:paths=[f'ground-v31/{key}.jpg',f'ground-v31/{key}-normal.jpg',f'ground-v31/{key}-arm.jpg']
 else:
  p='brick-alt' if key=='brickAlt' else key;paths=[f'detail-v32/{p}-diff.jpg',f'detail-v32/{p}-normal.jpg',f'detail-v32/{p}-arm.jpg']
 maps[key]=list(map(tex,paths))
G.glUseProgram(pr)
for i,u in enumerate(['albedo','normalMap','armMap','oldExtra']):uniform(pr,u,i)
G.glEnable(0x0b71)
eye=np.array(data['eye'],np.float32);target=np.array(data['target'],np.float32)
uniform(pr,'vp',camera(eye,target));uniform(pr,'eye',eye)
bind(G,'glDrawArrays',None,[U,I,I])
def drawVertices(rows):
 verts=np.ascontiguousarray(rows,np.float32)
 G.glGenVertexArrays(1,C.byref(vao:=U()));G.glBindVertexArray(vao);G.glGenBuffers(1,C.byref(vbo:=U()));G.glBindBuffer(0x8892,vbo);G.glBufferData(0x8892,verts.nbytes,verts.ctypes.data,0x88e4)
 for i,(count,off) in enumerate([(3,0),(3,3),(2,6),(3,8),(3,11),(2,14)]):
  G.glEnableVertexAttribArray(i);G.glVertexAttribPointer(i,count,0x1406,0,16*4,C.c_void_p(off*4))
 G.glDrawArrays(4,0,len(rows)//16)
def setTextureSet(scan):
 for i,t in enumerate(maps[scan]+[maps['brickAlt'][0]]):G.glActiveTexture(0x84c0+i);G.glBindTexture(0x0de1,t)
def render(key):
 G.glClearColor(.44,.58,.73,1.);G.glClear(0x4000|0x0100);G.glViewport(0,0,W,H);uniform(pr,'newVersion',float(key=='after'))
 # Neutral diagnostic ground plane beneath actual buildings.
 setTextureSet('pavers');uniform(pr,'kind',3.);uniform(pr,'roughness',.95);uniform(pr,'metallic',0.);uniform(pr,'strength',0.);uniform(pr,'lit',0.);G.glUniform2f(attr(pr,'repeatMetres'),1.65,1.65)
 x,y,z=data['focus'];yy=data['ground'];P=[(x-70,yy,z-70),(x-70,yy,z+70),(x+70,yy,z+70),(x+70,yy,z-70)];ground=[]
 for i in [0,1,2,0,2,3]:ground.extend([*P[i],0,1,0,0,0,.22,.25,.28,0,0,0,x,z])
 drawVertices(ground)
 for b in data[key]:
  role=b['role'];kind=1. if ('Window'in role or role=='lobbyGlass') else 2. if role=='neonLight' else 0.
  scan=b['scan'] or ('pavers' if 'Trim'in role or 'Roof'in role else 'plaster')
  if scan not in maps:scan='plaster'
  setTextureSet(scan);uniform(pr,'kind',kind);uniform(pr,'lit',float(role!='officeWindowDark'));uniform(pr,'strength',float(b['normal']));uniform(pr,'roughness',float(b['rough']));uniform(pr,'metallic',float(b['metal']));G.glUniform2f(attr(pr,'repeatMetres'),*(b['repeat'] or [2.,2.]));drawVertices(b['data'])
 G.glFinish();a=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);assert G.glGetError()==0
 return a[::-1,:,:3].copy()
a,b=render('before'),render('after')
out=Image.new('RGB',(W,H+56),'#1d242b');d=ImageDraw.Draw(out)
for i,(im,label) in enumerate([(a,'V62: original tower geometry'),(b,'V63: 3D facade / PBR / realistic storeys')]):
 out.paste(Image.fromarray(im).resize((W//2,H//2)),(i*W//2,28));d.text((i*W//2+8,8),label,fill='white')
# Use a taller comparison: retain both panels at their original resolution in a 2-up sheet.
out=Image.new('RGB',(W*2,H+30),'#1d242b');d=ImageDraw.Draw(out)
for i,(im,label) in enumerate([(a,'V62: original city geometry'),(b,'V63: detailed architectural kits')]):out.paste(Image.fromarray(im),(i*W,30));d.text((i*W+10,8),label,fill='white')
out.save(sys.argv[2]);print('Matched city native geometry: %.2f%% changed pixels, %d / %d triangles'%(100*np.mean(np.any(a!=b,axis=-1)),sum(len(x['data'])//48 for x in data['before']),sum(len(x['data'])//48 for x in data['after'])))
