#!/usr/bin/env python3
"""Native renderer diagnostic using the actual exported terrain, cars and runtime leaf cards. Simplified lighting, no game HUD; not a gameplay screenshot."""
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
data=json.loads(subprocess.check_output(['node','tools/visibility-scene.mjs',os.getenv('VIS_STATION','325'),os.getenv('VIS_YAW','3.141592653589793'),str(W/H)],cwd=ROOT,text=True));V=np.array(data['view']).reshape((4,4),order='F');Pj=np.array(data['projection']).reshape((4,4),order='F')
fn=re.search(r'const fn=`(.*?)`;', (ROOT/'src/bridge-visibility.js').read_text(),re.S).group(1).replace('varying vec4 dmBridgePos;','in vec4 dmBridgePos;')
old=re.search(r'const fn=`(.*?)`;', (pathlib.Path(os.environ['VIS_BASELINE']).read_text() if os.getenv('VIS_BASELINE') else subprocess.check_output(['git','show','9b6f2d683fbfeb0bea2bd5af87417b9c8d7790eb:src/bridge-visibility.js'],cwd=ROOT,text=True)),re.S).group(1).replace('varying vec4 dmBridgePos;','in vec4 dmBridgePos;')
hdr='#version 300 es\nprecision highp float; precision highp int;\n'
vs=hdr+'''layout(location=0)in vec3 position;layout(location=1)in vec3 norm;layout(location=2)in vec3 color;
uniform mat4 view,proj,model;out vec4 dmBridgePos;out vec3 c,n;out vec2 uv;
void main(){vec4 world=model*vec4(position,1.);vec4 mv=view*world;dmBridgePos=vec4(mv.xyz,world.y);gl_Position=proj*mv;c=color;n=mat3(model)*norm;uv=norm.xy;}'''
common='''in vec3 c,n;in vec2 uv;uniform int leafy;uniform sampler2D atlas;out vec4 fragColor;
void main(){vec3 lit=c; if(leafy==1){vec4 t=texture(atlas,vec2(uv.x,1.-uv.y));if(t.a<.29)discard;lit*=t.rgb;}else{lit*=.55+.45*abs(dot(normalize(n),normalize(vec3(-.5,.8,.3))));}'''
fend='fragColor=vec4(pow(max(lit,vec3(0.)),vec3(.4545)),1.);}'
oldp=program(vs,hdr+'#define DM_FLOOR 1.8\n'+old+common+'float dmSafety=dmGuardCoverage();if(dmBridgeOpen<=.02 && dmSafety<.999 && dmSafety<dmGuardThreshold()) discard;float dmPass=dmBridgeCoverage();if(dmPass<.008)discard;'+fend)
newp=program(vs,hdr+'#define DM_FLOOR 1.8\n#define DM_SCENERY\n'+fn+common+'float dmPass=min(min(dmBridgeCoverage(),dmGuardCoverage()),dmSceneryNearCoverage());if(dmPass<.008||(dmPass<.999&&dmPass<dmGuardThreshold()))discard;'+fend)
solid=program(vs,hdr+'in vec4 dmBridgePos;'+common+fend)
def mesh_array(verts,ix):
 v=np.ascontiguousarray(verts,dtype=np.float32);ix=np.ascontiguousarray(ix,dtype=np.uint32)
 va=U();G.glGenVertexArrays(1,C.byref(va));G.glBindVertexArray(va)
 vb=U();G.glGenBuffers(1,C.byref(vb));G.glBindBuffer(0x8892,vb);G.glBufferData(0x8892,v.nbytes,v.ctypes.data,0x88E4)
 ib=U();G.glGenBuffers(1,C.byref(ib));G.glBindBuffer(0x8893,ib);G.glBufferData(0x8893,ix.nbytes,ix.ctypes.data,0x88E4)
 for i in range(3):G.glEnableVertexAttribArray(i);G.glVertexAttribPointer(i,3,0x1406,0,36,P(i*12))
 return va,len(ix)
forest=[]
for leaf in data['foliage']:
 v=np.array(leaf['verts'],dtype=np.float32).reshape(-1,5);a=np.zeros((len(v),9),dtype=np.float32);a[:,:3]=v[:,:3];a[:,3:5]=v[:,3:];a[:,6:]=leaf['color'];forest.append(mesh_array(a,leaf['indices']))
j,get=glb('hero-course-ao.glb');land=[];roads=[]
for ni in [0,1,2,35,36]:
 for prim in j['meshes'][ni]['primitives']:
  (land if 'Hero terrain' in j['materials'][prim['material']]['name'] else roads).append(mesh(prim,j,get))
j,get=glb('gt3-high.glb');cars=[]
player=data['player'];yaw=player['yaw'];cs=np.cos(yaw);sn=np.sin(yaw);carM=np.eye(4);carM[:3,:3]=.84*np.array([[cs,0,sn],[0,1,0],[-sn,0,cs]]);carM[:3,3]=[player['x'],player['y'],player['z']]
for node in j['nodes']:
 if 'mesh' not in node:continue
 m=np.eye(4);m[:3,3]=node.get('translation',[0,0,0])
 for prim in j['meshes'][node['mesh']]['primitives']:
  if j['materials'][prim['material']]['name']=='Runtime Missing author decal transparent':continue
  cars.append((carM@m,mesh(prim,j,get)))
im=Image.open(ROOT/'assets/pbr/leaf-cluster-original.png').convert('RGBA');a=np.array(im,dtype='u1');tex=U();G.glGenTextures(1,C.byref(tex));G.glBindTexture(0x0DE1,tex);G.glTexImage2D(0x0DE1,0,0x8058,im.width,im.height,0,0x1908,0x1401,a.ctypes.data)
G.glTexParameteri(0x0DE1,0x2800,0x2601);G.glTexParameteri(0x0DE1,0x2801,0x2601)
def render(mode):
 G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glDisable(0x0be2);G.glClearColor(.35,.57,.64,1);G.glClear(0x4100)
 p=newp if mode==1 else oldp
 for pr in [solid,p]:
  G.glUseProgram(pr);uniform(pr,'view',V);uniform(pr,'proj',Pj);uniform(pr,'model',np.eye(4));uniform(pr,'leafy',0)
 G.glUseProgram(p)
 for k,v in data['uniforms'].items():upload(p,k,v)
 # Original gate never opened when ordinary trees were in front of car.
 if mode!=1:uniform(p,'dmGuardEnabled',0.);uniform(p,'dmBridgeOpen',0.)
 for m in land:draw(m)
 G.glUseProgram(solid)
 for m in roads:draw(m)
 for m,d in cars:uniform(solid,'model',m);draw(d)
 if mode!=2:
  G.glUseProgram(p);uniform(p,'model',np.eye(4));uniform(p,'leafy',1);G.glActiveTexture(0x84c0);G.glBindTexture(0x0DE1,tex);uniform(p,'atlas',0)
  for m in forest:draw(m)
 G.glFinish();assert G.glGetError()==0
 a=np.empty((H,W,4),dtype='u1');G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);return a[::-1,:,:3].copy()
out=pathlib.Path(os.getenv('VIS_OUTPUT','/tmp/dm-visibility-fixture'));out.mkdir(exist_ok=True)
imgs=[render(i) for i in (0,1,2)]
for name,img in zip(['before','after','without-foreground-leaves'],imgs):Image.fromarray(img).save(out/(name+'.png'))
# Compare actual player center against clear scene reference. This is a
# visibility diagnostic, not a claim about the actual game art/lighting.
roi=(slice(H//2-50,H//2+50),slice(W//2-80,W//2+80))
for name,img in zip(['before','after','without-foreground-leaves'],imgs):
 a=img[roi].astype(float);ref=imgs[2][roi].astype(float);print(name,'reference pixel agreement',float((np.max(abs(a-ref),axis=2)<4).mean()),flush=True)
before=(np.max(abs(imgs[0][roi].astype(float)-imgs[2][roi].astype(float)),axis=2)<4).mean()
after=(np.max(abs(imgs[1][roi].astype(float)-imgs[2][roi].astype(float)),axis=2)<4).mean()
assert before<.25 and after>.95,(before,after)
print('fixture',out,flush=True)
