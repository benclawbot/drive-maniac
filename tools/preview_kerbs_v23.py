#!/usr/bin/env python3
"""Native kerb proof: original GLB or KERB_BASELINE_JSON runtime snapshot vs current rounded block geometry, with actual material parameters and controlled lighting. Not gameplay or hardware FPS."""
import ctypes as C, os, pathlib, re, json, struct, time, subprocess
import numpy as np
from PIL import Image,ImageDraw
os.environ.setdefault('EGL_PLATFORM','surfaceless')
os.environ.setdefault('LP_NUM_THREADS','2')
os.environ.setdefault('MESA_SHADER_CACHE_DISABLE','true')
ROOT=pathlib.Path(__file__).resolve().parents[1];ASSET=ROOT/'assets/runtime'
W,H=int(os.getenv('VIS_WIDTH','960')),int(os.getenv('VIS_HEIGHT','540'))
E=C.CDLL('libEGL.so.1');G=C.CDLL('libGLESv2.so.2')
I=C.c_int;P=C.c_void_p;U=C.c_uint;F=C.c_float;B=C.c_ubyte
def bind(lib,n,r,args):
 f=getattr(lib,n);f.restype=r;f.argtypes=args;return f
for n,r,a in [('eglGetDisplay',P,[P]),('eglInitialize',U,[P,C.POINTER(I),C.POINTER(I)]),('eglBindAPI',U,[U]),('eglChooseConfig',U,[P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)]),('eglCreatePbufferSurface',P,[P,P,C.POINTER(I)]),('eglCreateContext',P,[P,P,P,C.POINTER(I)]),('eglMakeCurrent',U,[P,P,P,P])]:bind(E,n,r,a)
D=E.eglGetDisplay(None);a=I();b=I();assert E.eglInitialize(D,C.byref(a),C.byref(b));assert E.eglBindAPI(0x30A0)
config=P();cnt=I();attr=(I*15)(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3025,24,0x3021,8,0x3038)
assert E.eglChooseConfig(D,attr,C.byref(config),1,C.byref(cnt)) and cnt.value
surf=E.eglCreatePbufferSurface(D,config,(I*5)(0x3057,W,0x3056,H,0x3038));ctx=E.eglCreateContext(D,config,None,(I*3)(0x3098,3,0x3038))
assert E.eglMakeCurrent(D,surf,surf,ctx)
for n,r,a in [
 ('glGetString',C.c_char_p,[U]),('glGetError',U,[]),('glCreateShader',U,[U]),('glShaderSource',None,[U,I,C.POINTER(C.c_char_p),C.POINTER(I)]),
 ('glCompileShader',None,[U]),('glGetShaderiv',None,[U,U,C.POINTER(I)]),('glGetShaderInfoLog',None,[U,I,C.POINTER(I),P]),
 ('glCreateProgram',U,[]),('glAttachShader',None,[U,U]),('glLinkProgram',None,[U]),('glGetProgramiv',None,[U,U,C.POINTER(I)]),('glGetProgramInfoLog',None,[U,I,C.POINTER(I),P]),('glUseProgram',None,[U]),
 ('glGetUniformLocation',I,[U,C.c_char_p]),('glUniform1f',None,[I,F]),('glUniform1i',None,[I,I]),('glUniform3f',None,[I,F,F,F]),('glUniformMatrix4fv',None,[I,I,B,P]),
 ('glGenVertexArrays',None,[I,C.POINTER(U)]),('glBindVertexArray',None,[U]),('glGenBuffers',None,[I,C.POINTER(U)]),('glBindBuffer',None,[U,U]),('glBufferData',None,[U,C.c_ssize_t,P,U]),
 ('glEnableVertexAttribArray',None,[U]),('glVertexAttribPointer',None,[U,I,U,B,I,P]),('glDrawElements',None,[U,I,U,P]),
 ('glGenTextures',None,[I,C.POINTER(U)]),('glActiveTexture',None,[U]),('glBindTexture',None,[U,U]),('glTexImage2D',None,[U,I,I,I,I,I,U,U,P]),('glTexImage3D',None,[U,I,I,I,I,I,I,U,U,P]),('glTexParameteri',None,[U,U,I]),('glGenerateMipmap',None,[U]),
 ('glViewport',None,[I,I,I,I]),('glClearColor',None,[F,F,F,F]),('glClear',None,[U]),('glEnable',None,[U]),('glDisable',None,[U]),('glBlendFunc',None,[U,U]),('glDepthMask',None,[B]),('glFinish',None,[]),('glReadPixels',None,[I,I,I,I,U,U,P])
 ]:bind(G,n,r,a)
print('renderer',G.glGetString(0x1f02),G.glGetString(0x1f01),flush=True)
def shader(kind,src):
 h=G.glCreateShader(kind);s=C.c_char_p(src.encode());G.glShaderSource(h,1,C.byref(s),None);G.glCompileShader(h);ok=I();G.glGetShaderiv(h,0x8B81,C.byref(ok))
 if not ok.value:
  log=C.create_string_buffer(24000);G.glGetShaderInfoLog(h,len(log),None,log);raise RuntimeError(log.value.decode())
 return h
def program(vs,fs):
 p=G.glCreateProgram()
 for kind,s in [(0x8B31,vs),(0x8B30,fs)]:G.glAttachShader(p,shader(kind,s))
 G.glLinkProgram(p);ok=I();G.glGetProgramiv(p,0x8B82,C.byref(ok))
 if not ok.value:
  log=C.create_string_buffer(24000);G.glGetProgramInfoLog(p,len(log),None,log);raise RuntimeError(log.value.decode())
 return p
def attr(p,n):return G.glGetUniformLocation(p,n.encode())
def uniform(p,n,v):
 if isinstance(v,np.ndarray) and v.shape==(4,4):
  q=np.ascontiguousarray(v.T,dtype=np.float32);G.glUniformMatrix4fv(attr(p,n),1,0,q.ctypes.data)
 elif isinstance(v,(tuple,list,np.ndarray)):G.glUniform3f(attr(p,n),*map(float,v))
 elif isinstance(v,int):G.glUniform1i(attr(p,n),v)
 else:G.glUniform1f(attr(p,n),float(v))
def glb(name):
 raw=(ASSET/name).read_bytes();n=struct.unpack_from('<I',raw,12)[0];j=json.loads(raw[20:20+n]);base=n+28
 def acc(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]);m={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
  return np.ndarray((a['count'],m),dtype=dt,buffer=raw,offset=base+v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',m*dt.itemsize),dt.itemsize))
 return j,acc
def mesh(p,j,get):
 pos=get(p['attributes']['POSITION']);nr=get(p['attributes']['NORMAL'])
 if 'COLOR_0' in p['attributes']:color=get(p['attributes']['COLOR_0'])[:,:3]
 else:
  mat=j['materials'][p['material']];color=np.tile([.60,.015,.02] if 'Scarlet' in mat['name'] else [.115,.12,.125] if 'Scanned asphalt' in mat['name'] else mat.get('pbrMetallicRoughness',{}).get('baseColorFactor',[.28,.28,.28,1])[:3],(len(pos),1))
 v=np.ascontiguousarray(np.concatenate([pos,nr,color],axis=1),dtype=np.float32);ix=np.ascontiguousarray(get(p['indices']).reshape(-1),dtype=np.uint32)
 va=U();G.glGenVertexArrays(1,C.byref(va));G.glBindVertexArray(va)
 vb=U();G.glGenBuffers(1,C.byref(vb));G.glBindBuffer(0x8892,vb);G.glBufferData(0x8892,v.nbytes,v.ctypes.data,0x88E4)
 ib=U();G.glGenBuffers(1,C.byref(ib));G.glBindBuffer(0x8893,ib);G.glBufferData(0x8893,ix.nbytes,ix.ctypes.data,0x88E4)
 for i in range(3):G.glEnableVertexAttribArray(i);G.glVertexAttribPointer(i,3,0x1406,0,36,P(i*12))
 return va,len(ix)
def draw(m):G.glBindVertexArray(m[0]);G.glDrawElements(0x0004,m[1],0x1405,None)
G.glUniform4fv=bind(G,'glUniform4fv',None,[I,I,P]);G.glUniform2fv=bind(G,'glUniform2fv',None,[I,I,P])
def upload(p,k,v):
 a=np.array(v,dtype=np.float32)
 if a.shape==(4,):G.glUniform4fv(attr(p,k),1,a.ctypes.data)
 elif a.shape==(3,4):G.glUniform4fv(attr(p,k+'[0]'),3,a.ctypes.data)
 elif a.shape==(2,):G.glUniform2fv(attr(p,k),1,a.ctypes.data)
 elif a.shape==(3,):uniform(p,k,a)
 else:uniform(p,k,float(v))
data=json.loads(subprocess.check_output(['node','tools/kerb-scene-v23.mjs',str(W/H)],cwd=ROOT,text=True))
comparison=os.getenv('KERB_BASELINE_JSON');previous=json.loads(pathlib.Path(comparison).read_text()) if comparison else None
if previous:
 for key in ['view','projection','eye']:
  assert np.allclose(previous[key],data[key]),'Unmatched baseline camera '+key
V=np.array(data['view']).reshape((4,4),order='F');Pj=np.array(data['projection']).reshape((4,4),order='F');eye=data['eye']
hdr='#version 300 es\nprecision highp float; precision highp int;\n'
vs=hdr+'''layout(location=0)in vec3 position;layout(location=1)in vec3 norm;layout(location=2)in vec3 color;
uniform mat4 view,proj,model;out vec3 c,n,p;
void main(){vec4 q=model*vec4(position,1.);gl_Position=proj*view*q;c=color;n=normalize(mat3(model)*norm);p=q.xyz;}'''
fs=hdr+'''in vec3 c,n,p;uniform vec3 eye;uniform float rough,coat,coatR;uniform int kind;out vec4 fragColor;
float directSpec(vec3 N,vec3 L,vec3 V,float roughness){
 vec3 H=normalize(L+V);float nl=max(.00001,dot(N,L)),nv=max(.00001,dot(N,V)),nh=max(.00001,dot(N,H)),vh=max(.00001,dot(V,H));
 float a=roughness*roughness,a2=a*a,denom=nh*nh*(a2-1.)+1.;float D=a2/(3.14159*denom*denom);float k=(roughness+1.)*(roughness+1.)/8.;
 float G=nv/(nv*(1.-k)+k)*nl/(nl*(1.-k)+k);float F=.04+.96*pow(1.-vh,5.);
 return min(2.,D*G*F/(4.*nv));
}
void main(){
 vec3 N=normalize(n),V=normalize(eye-p),L=normalize(vec3(-80.,46.,39.));if(dot(N,V)<0.)N=-N;
 float sun=max(0.,dot(N,L));vec3 lit=c*(.30+.90*sun)+c*vec3(.14,.19,.24)*(.45+.55*max(0.,N.y));
 if(kind==1){
  float edge=.04+.96*pow(1.-max(0.,dot(N,V)),5.);
  vec3 R=reflect(-V,N);
  float broad=pow(max(0.,dot(R,normalize(vec3(-.30,.80,.52)))),10.);
  float rim=pow(max(0.,dot(R,normalize(vec3(.35,.82,-.45)))),24.);
  lit+=vec3(1.,.92,.80)*(directSpec(N,L,V,rough)*.85+coat*directSpec(N,L,V,coatR)*.75);
  lit+=coat*vec3(.64,.78,.94)*(edge*.28+.22*broad+.18*rim);
 }
 fragColor=vec4(pow(clamp(lit,vec3(0.),vec3(1.)),vec3(.4545)),1.);
}'''
prog=program(vs,fs)
def mesh_array(verts,ix):
 v=np.ascontiguousarray(verts,dtype=np.float32);ix=np.ascontiguousarray(ix,dtype=np.uint32)
 va=U();G.glGenVertexArrays(1,C.byref(va));G.glBindVertexArray(va)
 vb=U();G.glGenBuffers(1,C.byref(vb));G.glBindBuffer(0x8892,vb);G.glBufferData(0x8892,v.nbytes,v.ctypes.data,0x88E4)
 ib=U();G.glGenBuffers(1,C.byref(ib));G.glBindBuffer(0x8893,ib);G.glBufferData(0x8893,ix.nbytes,ix.ctypes.data,0x88E4)
 for i in range(3):G.glEnableVertexAttribArray(i);G.glVertexAttribPointer(i,3,0x1406,0,36,P(i*12))
 return va,len(ix)
new=[mesh_array(k['packed'],k['indices']) for k in data['kerbs']]
j,get=glb('hero-course-ao.glb');old=[];base=[]
for ni in [0,1,2,35,36]:
 for prim in j['meshes'][ni]['primitives']:
  (old if 'Curb ' in j['materials'][prim['material']]['name'] else base).append(mesh(prim,j,get))
if previous:old=[mesh_array(k['packed'],k['indices']) for k in previous['kerbs']]
j,get=glb('gt3-high.glb');cars=[]
car=data['car'];yaw=car['yaw'];cs=np.cos(yaw);sn=np.sin(yaw);carM=np.eye(4);carM[:3,:3]=.84*np.array([[cs,0,sn],[0,1,0],[-sn,0,cs]]);carM[:3,3]=[car['x'],car['y'],car['z']]
for node in j['nodes']:
 if 'mesh' not in node:continue
 m=np.eye(4);m[:3,3]=node.get('translation',[0,0,0])
 for prim in j['meshes'][node['mesh']]['primitives']:
  if j['materials'][prim['material']]['name']=='Runtime Missing author decal transparent':continue
  cars.append((carM@m,mesh(prim,j,get)))
def render(useNew):
 G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glDisable(0x0be2);G.glClearColor(.35,.57,.64,1);G.glClear(0x4100)
 G.glUseProgram(prog);uniform(prog,'view',V);uniform(prog,'proj',Pj);uniform(prog,'model',np.eye(4));uniform(prog,'eye',eye);uniform(prog,'kind',0)
 for m in base:draw(m)
 for m,d in cars:uniform(prog,'model',m);draw(d)
 uniform(prog,'model',np.eye(4));uniform(prog,'kind',1);finish=data['finish'] if useNew else previous['finish'] if previous else {'roughness':.72,'clearcoat':0.,'clearcoatRoughness':.10}
 uniform(prog,'rough',finish['roughness']);uniform(prog,'coat',finish['clearcoat']);uniform(prog,'coatR',finish['clearcoatRoughness'])
 for m in new if useNew else old:draw(m)
 G.glFinish();assert G.glGetError()==0
 a=np.empty((H,W,4),dtype='u1');G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);return a[::-1,:,:3].copy()
out=pathlib.Path(os.getenv('VIS_OUTPUT','/tmp/dm23-kerb-proof'));out.mkdir(exist_ok=True)
before,after=render(False),render(True);delta=np.max(abs(after.astype(float)-before.astype(float)),axis=2)
change=float((delta>4).mean());assert change>(.003 if previous else .015),change
Image.fromarray(before).save(out/'before.png');Image.fromarray(after).save(out/'after.png')
canvas=Image.new('RGB',(W*2,H+50),(12,18,27));txt=ImageDraw.Draw(canvas)
labels=['V38 | broad shallow-crowned kerb','V39 | 35% narrower elliptical dome'] if previous else ['V22 | original angular painted strip','Runtime | closed rounded enamel blocks']
for k,(img,label) in enumerate(zip([before,after],labels)):
 canvas.paste(Image.fromarray(img),(k*W,50));txt.text((12+k*W,11),label,fill='white');txt.text((12+k*W,29),'Actual geometry + controlled material/light diagnostic (not gameplay)',fill=(185,204,223))
canvas.save(out/'comparison.jpg',quality=94)
print('changed pixels >4 levels',change,'native GL errors zero',flush=True)
(out/'result.json').write_text(json.dumps({'station':data['station'],'close':data['close'],'pixel_change_fraction':change,'width':W,'height':H,'matched':('previous live runtime mesh vs current runtime mesh, same camera and actual clearcoat constants' if previous else 'original GLB vs runtime closed blocks')+'; controlled native lighting, no gameplay HUD or full HDRI'},indent=2)+'\n')
