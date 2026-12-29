#!/usr/bin/env python3
"""Native GLES3, matched shader-material comparison on actual island meshes.
Not a whole-game screenshot: same camera, terrain, ocean, common preview light
and actual injected V19/new shader blocks (not an offline artistic rendering).
Run from repo root; Mesa EGL llvmpipe suitable for repeatable software testing.
"""
import ctypes as C, os, pathlib, re, json, struct, time, subprocess
import numpy as np
from PIL import Image,ImageDraw
os.environ.setdefault('EGL_PLATFORM','surfaceless')
os.environ.setdefault('LP_NUM_THREADS','2')
os.environ.setdefault('MESA_SHADER_CACHE_DISABLE','true')
ROOT=pathlib.Path(__file__).resolve().parents[1];ASSET=ROOT/'assets/runtime'
W,H=960,540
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
  mat=j['materials'][p['material']];color=np.tile([.115,.12,.125] if 'Scanned asphalt' in mat['name'] else mat.get('pbrMetallicRoughness',{}).get('baseColorFactor',[.28,.28,.28,1])[:3],(len(pos),1))
 v=np.ascontiguousarray(np.concatenate([pos,nr,color],axis=1),dtype=np.float32);ix=np.ascontiguousarray(get(p['indices']).reshape(-1),dtype=np.uint32)
 va=U();G.glGenVertexArrays(1,C.byref(va));G.glBindVertexArray(va)
 vb=U();G.glGenBuffers(1,C.byref(vb));G.glBindBuffer(0x8892,vb);G.glBufferData(0x8892,v.nbytes,v.ctypes.data,0x88E4)
 ib=U();G.glGenBuffers(1,C.byref(ib));G.glBindBuffer(0x8893,ib);G.glBufferData(0x8893,ix.nbytes,ix.ctypes.data,0x88E4)
 for i in range(3):G.glEnableVertexAttribArray(i);G.glVertexAttribPointer(i,3,0x1406,0,36,P(i*12))
 return va,len(ix)
def draw(m):G.glBindVertexArray(m[0]);G.glDrawElements(0x0004,m[1],0x1405,None)
def tex(name,target,w,h,d=1):
 t=U();G.glGenTextures(1,C.byref(t));G.glBindTexture(target,t);x=np.frombuffer((ASSET/name).read_bytes(),'u1')
 if target==0x8C1A:G.glTexImage3D(target,0,0x8058,w,h,d,0,0x1908,0x1401,x.ctypes.data)
 else:G.glTexImage2D(target,0,0x8058,w,h,0,0x1908,0x1401,x.ctypes.data)
 G.glTexParameteri(target,0x2802,0x2901 if d>1 else 0x812F);G.glTexParameteri(target,0x2803,0x2901 if d>1 else 0x812F);G.glTexParameteri(target,0x2800,0x2601);G.glTexParameteri(target,0x2801,0x2703 if d>1 else 0x2601)
 if d>1:G.glGenerateMipmap(target)
 return t
def chunks(source):return {k:v for k,v in re.findall(r'export const (OCEAN_\w+)=`(.*?)`;',source,re.S)}
hdr='#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray;\n#define texture2D texture\n'
prefix='layout(location=0) in vec3 position; layout(location=1) in vec3 inNormal; layout(location=2) in vec3 color; uniform mat4 mvp,modelMatrix; out vec3 coastWorld,vColor;\n'
fprefix='in vec3 coastWorld,vColor; uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform float baseRoughness; out vec4 fragColor;\n'
commonend='''
 vec3 v=normalize(cameraPosition-coastWorld), n=normalize(normal);
 vec3 reflected=reflect(-v,n);
 float fresnel=.02037+.97963*pow(1.-clamp(dot(n,v),0.,1.),5.);
 vec3 sky=mix(vec3(.10,.21,.31),vec3(.37,.59,.77),clamp(reflected.y,0.,1.));
 float diffuse=.77+.34*max(0.,dot(oceanSun,n));
 float h=max(0.,dot(n,normalize(oceanSun+v)));
 float gloss=pow(h,mix(166.,14.,roughnessFactor))*mix(.28,.08,roughnessFactor);
 vec3 lit=diffuseColor.rgb*diffuse*(1.-fresnel)+sky*fresnel*1.05+totalEmissiveRadiance+gloss*vec3(1.,.87,.72);
 fragColor=vec4(pow(max(lit,vec3(0.)),vec3(1./2.2)),diffuseColor.a);
 }
'''
new=chunks((ROOT/'src/ocean-material.js').read_text())
oldpath=os.environ.get('OCEAN_BASELINE');old=pathlib.Path(oldpath).read_text() if oldpath else subprocess.check_output(['git','show','a92a9cac8e8b13c0c9888ea80e7b717455dd6e68:src/ocean-material.js'],cwd=ROOT,text=True)
ov=re.search(r"replace\('#include <begin_vertex>',`(.*?)`\)",old,re.S).group(1).replace('#include <begin_vertex>','')
of=re.search(r's.fragmentShader=`(.*?)`\+s.fragmentShader',old,re.S).group(1).replace('varying vec3 coastWorld;','')
oc=re.search(r"replace\('#include <color_fragment>',`(.*?)`\)",old,re.S).group(1)
on=re.search(r"replace\('#include <normal_fragment_maps>',`(.*?)`\)",old,re.S).group(1).replace('#include <normal_fragment_maps>','')
vs=lambda body,head:hdr+prefix+head+'\nvoid main(){vec3 transformed=position;vColor=color;'+body+'\ngl_Position=mvp*vec4(transformed,1.);}\n'
fs=lambda body,norm,head,rough:hdr+fprefix+head+'\nvoid main(){vec4 diffuseColor=vec4(1.);vec3 normal=vec3(0.,1.,0.);vec3 totalEmissiveRadiance=vec3(0.);float roughnessFactor=baseRoughness;'+body+rough+norm+commonend
oldprog=program(vs(ov,'uniform float natureTime;'),fs(oc,on,of,''))
newprog=program(vs(new['OCEAN_VERTEX_GLSL'],new['OCEAN_COMMON_GLSL']),fs(new['OCEAN_COLOR_GLSL'],new['OCEAN_NORMAL_GLSL'],new['OCEAN_COMMON_GLSL']+new['OCEAN_FRAGMENT_HELPERS'],'roughnessFactor=mix(roughnessFactor,.62,seaFoam);'))
print('Both original and new material vertex/fragment programs linked',flush=True)
for q in json.loads(subprocess.check_output(['node','tools/ocean-three-programs.mjs'],cwd=ROOT,text=True)):
 try:program(q['vertex'],q['fragment']);print('Full Three material program linked:',q['name'],flush=True)
 except RuntimeError as ex:raise RuntimeError('Full Three '+q['name']+': '+str(ex)) from ex
terrainprog=program(hdr+'''
layout(location=0) in vec3 position;layout(location=1) in vec3 n;layout(location=2) in vec3 color;uniform mat4 mvp;out vec3 c,vn,p;
void main(){gl_Position=mvp*vec4(position,1.);c=color;vn=n;p=position;}
''',hdr+'''
in vec3 c,vn,p;out vec4 fragColor;
void main(){float l=.52+.64*max(0.,dot(normalize(vn),normalize(vec3(-.8,.68,.39))));float grain=.96+.04*sin(p.x*6.1+p.z*9.2)*sin(p.z*7.7);fragColor=vec4(pow(max(c*l*grain,vec3(0.)),vec3(1./2.2)),1.);}
''')
j,get=glb('hero-course-ao.glb')
terrain=[mesh(p,j,get) for i in [0,1,2,35,36] for p in j['meshes'][i]['primitives']]
j,get=glb('hero-ocean-depth.glb');ocean=mesh(j['meshes'][0]['primitives'][0],j,get)
wtex=tex('ocean-fft-v1.bin',0x8C1A,64,64,128);ctex=tex('ocean-coast-v1.bin',0x0DE1,256,256)
route=np.array(json.loads((ROOT/'assets/hero/hero-route.json').read_text())['road'])
def camera(sample=200,elev=.98,yaw=-np.pi*.5,distance=44.,fov=47):
 q=route[sample];center=np.array([q[0],q[2]+.76,-q[1]])
 eye=center+distance*np.array([np.cos(elev)*np.sin(yaw),np.sin(elev),np.cos(elev)*np.cos(yaw)])
 if os.getenv("OCEAN_CLOSE")=="1":eye=np.array([-91.,5.0,-14.]);center=np.array([-69.,1.4,-14.]);fov=58
 z=eye-center;z/=np.linalg.norm(z);x=np.cross([0.,1.,0.],z);x/=np.linalg.norm(x);y=np.cross(z,x)
 v=np.eye(4);v[:3,:3]=np.array([x,y,z]);v[:3,3]=-v[:3,:3]@eye
 p=np.zeros((4,4));h=1/np.tan(np.radians(fov)/2);p[0,0]=h/(W/H);p[1,1]=h;p[2,2]=(420+.15)/(.15-420);p[2,3]=(2*420*.15)/(.15-420);p[3,2]=-1
 return eye,p@v
def rgb(hex):
 c=np.array([(hex>>16)&255,(hex>>8)&255,hex&255])/255.;return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def unit(x):return np.array(x)/np.linalg.norm(x)
G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glBlendFunc(0x0302,0x0303)
eye,mvp=camera(sample=int(os.getenv("OCEAN_SAMPLE","700")),elev=float(os.getenv("OCEAN_ELEV",".73")),yaw=float(os.getenv("OCEAN_YAW","1.57079632679")),distance=float(os.getenv("OCEAN_DISTANCE","42")))
palettes=[(0x35d6bf,0x06406b,0xdff6ee,0xfff0c4,1.5,.38),(0x47b9b5,0x073e60,0xe7f1ec,0xfff0d0,1.25,.19)]
def render(k,t,save=False,include_terrain=True):
 G.glDepthMask(1);G.glDisable(0x0be2);G.glClearColor(.38,.61,.72,1);G.glClear(0x4100)
 if include_terrain:
  G.glUseProgram(terrainprog);uniform(terrainprog,'mvp',mvp)
  for m in terrain:draw(m)
 p=[oldprog,newprog][k];s,d,f,g,strength,rough=palettes[k]
 G.glUseProgram(p);uniform(p,'mvp',mvp);uniform(p,'modelMatrix',np.eye(4));uniform(p,'viewMatrix',np.eye(4))
 uniform(p,'cameraPosition',eye);uniform(p,'natureTime',float(t));uniform(p,'baseRoughness',rough)
 for name,c in zip(['oceanShallow','oceanDeep','oceanFoam','oceanGlitter'],[s,d,f,g]):uniform(p,name,rgb(c))
 uniform(p,'oceanSun',unit([-80,46,39]));uniform(p,'oceanStrength',strength)
 if k:
  G.glActiveTexture(0x84c0);G.glBindTexture(0x8C1A,wtex);uniform(p,'oceanFFT',0);G.glActiveTexture(0x84c1);G.glBindTexture(0x0DE1,ctex);uniform(p,'oceanCoastMap',1);uniform(p,'oceanReady',1.);uniform(p,'oceanWaveStrength',1.)
 G.glEnable(0x0be2);G.glDepthMask(0);draw(ocean);G.glFinish();G.glDepthMask(1)
 e=G.glGetError();assert e==0,hex(e)
 if save:
  a=np.empty((H,W,4),dtype='u1');G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);return Image.fromarray(a[::-1,:,:3].copy())
out=pathlib.Path(os.environ.get('OCEAN_PREVIEW_OUT','/tmp/bs-pilot/ocean-preview'));out.mkdir(exist_ok=True)
for k in [0,1]:
 im=render(k,2.375,True);im.save(out/f'{"after" if k else "before"}.png')
 if not os.getenv('OCEAN_QUICK'):
  for t in [0.,1.5,3.25,5.5]:render(k,t,True).save(out/f'{"after" if k else "before"}-{t:.2f}.png')
# Draw the same terrain and ocean, stable ABBA timing, not real hardware FPS.
times={0:[],1:[]}
for k in ([] if os.getenv("OCEAN_QUICK") else [0,1,1,0]*3):
 render(k,2.,False);t0=time.perf_counter()
 for n in range(8):render(k,2.+n*.13,False)
 times[k].append((time.perf_counter()-t0)*1000/8)
if times[0]:print('matched GLES software material test milliseconds',times,'medians', {k:float(np.median(v)) for k,v in times.items()},flush=True)
board=Image.new('RGB',(W*2,H+50),'#101b24');draw_=ImageDraw.Draw(board)
for k,name in enumerate(['before','after']):
 board.paste(Image.open(out/f'{name}.png'),(W*k,50))
 draw_.text((W*k+20,12),['V19 original | procedural value noise','New | native Bloodshot spectral swell + coastal SDF'][k],fill='white',stroke_width=0)
board.save(out/'comparison.png');print(out,flush=True)
