#!/usr/bin/env python3
"""Depth-tested native GLES scene coverage. Diagnostic only: actual positions,
indices, instances, alpha-cutout leaves and pigments, not full game PBR,
shadows, water, animation shaders, bridge cutaway or post processing."""
import ctypes as C, json, os, pathlib, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
os.environ.setdefault('EGL_PLATFORM','surfaceless')
os.environ.setdefault('LP_NUM_THREADS','3')
os.environ.setdefault('MESA_SHADER_CACHE_DISABLE','true')
ROOT=pathlib.Path(__file__).resolve().parents[1]
W,H=(506,284) if os.environ.get('DM_COVERAGE_PROFILE')=='desktop' else (234,506)
I,U,F,P,B=C.c_int,C.c_uint,C.c_float,C.c_void_p,C.c_ubyte
E,G=C.CDLL('libEGL.so.1'),C.CDLL('libGLESv2.so.2')
def bind(lib,n,r,args):
 f=getattr(lib,n);f.restype=r;f.argtypes=args;return f
for n,r,a in [('eglGetDisplay',P,[P]),('eglInitialize',U,[P,C.POINTER(I),C.POINTER(I)]),('eglBindAPI',U,[U]),('eglChooseConfig',U,[P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)]),('eglCreatePbufferSurface',P,[P,P,C.POINTER(I)]),('eglCreateContext',P,[P,P,P,C.POINTER(I)]),('eglMakeCurrent',U,[P,P,P,P])]:bind(E,n,r,a)
D=E.eglGetDisplay(None);major=I();minor=I();assert E.eglInitialize(D,C.byref(major),C.byref(minor));assert E.eglBindAPI(0x30A0)
config=P();cnt=I();attr=(I*15)(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3025,24,0x3021,8,0x3038)
assert E.eglChooseConfig(D,attr,C.byref(config),1,C.byref(cnt)) and cnt.value
surf=E.eglCreatePbufferSurface(D,config,(I*5)(0x3057,W,0x3056,H,0x3038));ctx=E.eglCreateContext(D,config,None,(I*3)(0x3098,3,0x3038));assert E.eglMakeCurrent(D,surf,surf,ctx)
for n,r,a in [
 ('glGetString',C.c_char_p,[U]),('glGetError',U,[]),('glCreateShader',U,[U]),('glShaderSource',None,[U,I,C.POINTER(C.c_char_p),C.POINTER(I)]),('glCompileShader',None,[U]),('glGetShaderiv',None,[U,U,C.POINTER(I)]),('glGetShaderInfoLog',None,[U,I,C.POINTER(I),P]),('glDeleteShader',None,[U]),('glCreateProgram',U,[]),('glAttachShader',None,[U,U]),('glLinkProgram',None,[U]),('glGetProgramiv',None,[U,U,C.POINTER(I)]),('glGetProgramInfoLog',None,[U,I,C.POINTER(I),P]),('glUseProgram',None,[U]),
 ('glGetUniformLocation',I,[U,C.c_char_p]),('glUniform1f',None,[I,F]),('glUniform1i',None,[I,I]),('glUniform3f',None,[I,F,F,F]),('glUniform4fv',None,[I,I,C.POINTER(F)]),('glUniformMatrix4fv',None,[I,I,B,P]),
 ('glGenVertexArrays',None,[I,C.POINTER(U)]),('glBindVertexArray',None,[U]),('glGenBuffers',None,[I,C.POINTER(U)]),('glBindBuffer',None,[U,U]),('glBufferData',None,[U,C.c_ssize_t,P,U]),('glDeleteBuffers',None,[I,C.POINTER(U)]),
 ('glEnableVertexAttribArray',None,[U]),('glVertexAttribPointer',None,[U,I,U,B,I,P]),('glVertexAttribDivisor',None,[U,U]),('glDrawElementsInstanced',None,[U,I,U,P,I]),
 ('glGenTextures',None,[I,C.POINTER(U)]),('glDeleteTextures',None,[I,C.POINTER(U)]),('glActiveTexture',None,[U]),('glBindTexture',None,[U,U]),('glTexImage2D',None,[U,I,I,I,I,I,U,U,P]),('glTexParameteri',None,[U,U,I]),('glGenerateMipmap',None,[U]),('glGenFramebuffers',None,[I,C.POINTER(U)]),('glBindFramebuffer',None,[U,U]),('glFramebufferTexture2D',None,[U,U,U,U,I]),('glCheckFramebufferStatus',U,[U]),('glDrawBuffers',None,[I,C.POINTER(U)]),('glReadBuffer',None,[U]),('glGenRenderbuffers',None,[I,C.POINTER(U)]),('glBindRenderbuffer',None,[U,U]),('glRenderbufferStorage',None,[U,U,I,I]),('glFramebufferRenderbuffer',None,[U,U,U,U]),
 ('glViewport',None,[I,I,I,I]),('glClearBufferfv',None,[U,I,C.POINTER(F)]),('glClear',None,[U]),('glEnable',None,[U]),('glDisable',None,[U]),('glCullFace',None,[U]),('glDepthFunc',None,[U]),('glFinish',None,[]),('glReadPixels',None,[I,I,I,I,U,U,P])
]:bind(G,n,r,a)
VS='''#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor; layout(location=3) in vec2 aUV;
layout(location=4) in mat4 aWorld; layout(location=8) in vec3 aInstanceColor;
uniform mat4 uPV; uniform vec3 uBaseColor; uniform int uUseVertexColor;
out vec3 vPosition; out vec3 vNormal; out vec3 vColor; out vec2 vUV;
void main(){vec4 w=aWorld*vec4(aPos,1.);vPosition=w.xyz;
 vec3 scale2=vec3(dot(aWorld[0].xyz,aWorld[0].xyz),dot(aWorld[1].xyz,aWorld[1].xyz),dot(aWorld[2].xyz,aWorld[2].xyz));
 vNormal=normalize(mat3(aWorld)*(aNormal/max(scale2,vec3(.00001))));vColor=uBaseColor*aInstanceColor*(uUseVertexColor==1?aColor:vec3(1.));vUV=aUV;gl_Position=uPV*w;}'''
FS='''#version 300 es
precision highp float;
in vec3 vPosition; in vec3 vNormal; in vec3 vColor; in vec2 vUV;
uniform vec3 uPlayer; uniform vec3 uEye; uniform int uKind;uniform int uLeaf; uniform float uAlpha;
uniform sampler2D uAtlas,uBiomeBase,uBiomeAccent;uniform int uRoad,uTerrainScan;
uniform mat4 uView;
uniform int uGuardEligible,uGuardEnabled;
uniform float uGuardPlayerY,uGuardWidth;
uniform vec4 uGuardCar,uGuardLimits,uGuardAnchor[5],uGuardDelta[4],uGuardBoxMin[4],uGuardBoxMax[4];
float sceneGuard(){
 if(uGuardEnabled==0||uGuardEligible==0)return 1.;
 vec3 v=(uView*vec4(vPosition,1.)).xyz;float depth=-v.z;if(depth<=.001)return 1.;
 vec2 q=v.xy/depth;float k=1.,rise=vPosition.y-uGuardPlayerY;
 if(uGuardCar.z>0.&&depth*uGuardCar.z<1.-.15*uGuardCar.z&&rise>1.){
  float r=length(q-uGuardCar.xy)/uGuardCar.z;
  k=min(k,1.-(1.-smoothstep(2.55,3.85,r))*smoothstep(1.,1.4,rise));
 }
 if(all(greaterThanEqual(q,uGuardLimits.xy))&&all(lessThanEqual(q,uGuardLimits.zw))){
  for(int i=0;i<4;i++){vec4 a=uGuardAnchor[i],s=uGuardDelta[i];
    if(a.z<=0.||a.z+s.z<=0.)continue;
    vec2 w=q-a.xy;float t=clamp(dot(w,s.xy)/max(1.e-8,dot(s.xy,s.xy)),0.,1.);
    float iz=a.z+t*s.z;
    if(depth*iz>=1.-.16*iz)continue;float r=vPosition.y-(a.w+t*s.w)/iz;
    if(r<=.82)continue;float dist=length(w-t*s.xy)/iz;
    k=min(k,1.-(1.-smoothstep(uGuardWidth-1.2,uGuardWidth,dist))*smoothstep(.82,1.32,r));
  }
 }
 if(rise>.82&&uGuardCar.z>0.&&uGuardBoxMin[0].w>0.)for(int i=0;i<4;i++){
  vec4 a=uGuardBoxMin[i],b=uGuardBoxMax[i];
  if(a.w>0.&&all(greaterThanEqual(vPosition,a.xyz))&&all(lessThanEqual(vPosition,b.xyz)))k=min(k,1.-a.w*smoothstep(.82,1.32,rise));
 }
 return k;
}
float sceneThreshold(){vec2 p=mod(floor(gl_FragCoord.xy),4.);float a=mod(p.x,2.)*2.+mod(p.y,2.),b=floor(p.x*.5)*2.+floor(p.y*.5);return (mod(a*3.,4.)*4.+mod(b*3.,4.)+.5)/16.;}

layout(location=0) out vec4 visual; layout(location=1) out vec4 classes;
void main(){
 float pass=sceneGuard();if(pass<.004||(pass<.999&&pass<sceneThreshold()))discard;
 vec3 c=vColor;if(uLeaf==1){vec4 leaf=texture(uAtlas,vUV);if(leaf.a<uAlpha)discard;
 float luma=dot(leaf.rgb,vec3(.21,.72,.07));c*=clamp(.62+luma*.94,.58,1.32);}
 if(uTerrainScan==1){
  float grain=dot(texture(uBiomeBase,vPosition.xz*.20).rgb,vec3(.21,.72,.07));
  float broadScan=dot(texture(uBiomeAccent,vPosition.xz*.045).rgb,vec3(.21,.72,.07));
  c*=clamp(.68+grain*.60+broadScan*.20,.65,1.22);
 }
 vec3 n=normalize(vNormal);if(uRoad==1)c*=vec3(.033,.040,.043);else if(uRoad==2)c*=vec3(.26,.21,.16);
 float light=.56+.53*max(0.,dot(n,normalize(vec3(-.76,.56,.37))));
 if(uKind==3)light=.95;
 c=pow(clamp(c*light,0.,1.2),vec3(1./2.2));
 float distanceToRoad=length((vPosition-uPlayer).xz);
 float bucket=distanceToRoad<35.?0.:distanceToRoad<95.?1.:2.;
 float haze=clamp((length(vPosition-uEye)-75.)/255.,0.,.32);
 visual=vec4(mix(c,vec3(.58,.70,.77),haze),1.);
 classes=vec4(float(uKind)/255.,bucket/255.,0.,1.);
}'''
def shader(kind,src):
 h=G.glCreateShader(kind);s=C.c_char_p(src.encode());G.glShaderSource(h,1,C.byref(s),None);G.glCompileShader(h);ok=I();G.glGetShaderiv(h,0x8B81,C.byref(ok))
 if not ok.value:
  log=C.create_string_buffer(24000);G.glGetShaderInfoLog(h,len(log),None,log);raise RuntimeError(log.value.decode())
 return h
program=G.glCreateProgram()
for kind,s in [(0x8B31,VS),(0x8B30,FS)]:
 h=shader(kind,s);G.glAttachShader(program,h);G.glDeleteShader(h)
G.glLinkProgram(program);ok=I();G.glGetProgramiv(program,0x8B82,C.byref(ok))
if not ok.value:
 log=C.create_string_buffer(24000);G.glGetProgramInfoLog(program,len(log),None,log);raise RuntimeError(log.value.decode())
G.glUseProgram(program);location={n:G.glGetUniformLocation(program,n.encode()) for n in ('uPV','uBaseColor','uUseVertexColor','uKind','uPlayer','uEye','uLeaf','uAlpha','uAtlas','uRoad','uTerrainScan','uBiomeBase','uBiomeAccent','uView','uGuardEligible','uGuardEnabled','uGuardPlayerY','uGuardWidth','uGuardCar','uGuardLimits','uGuardAnchor[0]','uGuardDelta[0]','uGuardBoxMin[0]','uGuardBoxMax[0]')}
def texture(w,h,data=None):
 t=U();G.glGenTextures(1,C.byref(t));G.glBindTexture(0x0DE1,t);G.glTexImage2D(0x0DE1,0,0x8058,w,h,0,0x1908,0x1401,None if data is None else data.ctypes.data)
 for q,v in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812F),(0x2803,0x812F)]:G.glTexParameteri(0x0DE1,q,v)
 return t
fbo=U();G.glGenFramebuffers(1,C.byref(fbo));G.glBindFramebuffer(0x8D40,fbo)
attachments=[texture(W,H),texture(W,H)]
for i,t in enumerate(attachments):G.glFramebufferTexture2D(0x8D40,0x8CE0+i,0x0DE1,t,0)
depth=U();G.glGenRenderbuffers(1,C.byref(depth));G.glBindRenderbuffer(0x8D41,depth);G.glRenderbufferStorage(0x8D41,0x81A6,W,H);G.glFramebufferRenderbuffer(0x8D40,0x8D00,0x8D41,depth)
G.glDrawBuffers(2,(U*2)(0x8CE0,0x8CE1));assert G.glCheckFramebufferStatus(0x8D40)==0x8CD5
atlas=np.ascontiguousarray(np.array(Image.open(ROOT/'assets/pbr/leaf-cluster-original.png').convert('RGBA'))[::-1])
G.glActiveTexture(0x84C0);atlasTexture=texture(atlas.shape[1],atlas.shape[0],atlas);G.glGenerateMipmap(0x0DE1);G.glTexParameteri(0x0DE1,0x2801,0x2703);G.glUniform1i(location['uAtlas'],0)
vao=U();G.glGenVertexArrays(1,C.byref(vao));G.glBindVertexArray(vao)
G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glDepthFunc(0x0203);G.glDisable(0x0BE2);G.glDisable(0x0BD0)
for a in range(9):G.glEnableVertexAttribArray(a);G.glVertexAttribDivisor(a,0 if a<4 else 1)
sky=(F*4)(.49,.70,.79,1);empty=(F*4)(0,0,0,1)
def read(attachment):
 pixels=np.empty((H,W,4),dtype=np.uint8);G.glReadBuffer(0x8CE0+attachment);G.glReadPixels(0,0,W,H,0x1908,0x1401,pixels.ctypes.data);return np.ascontiguousarray(pixels[::-1])
def fraction(num,den):return float(num/max(1,den))
def measure(mask):
 kind=mask[:,:,0];bucket=mask[:,:,1];scenic=(kind>=4)&(kind<=7);land=(kind==1)|scenic
 top=np.arange(H)[:,None]<H*.50
 coverage=fraction(scenic.sum(),land.sum())
 return {'sceneryCoverage':coverage,'upperCoverage':fraction((scenic&top).sum(),(land&top).sum()),'nearCoverage':fraction((scenic&(bucket==0)).sum(),(land&(bucket==0)).sum()),'midCoverage':fraction((scenic&(bucket==1)).sum(),(land&(bucket==1)).sum()),'farCoverage':fraction((scenic&(bucket==2)).sum(),(land&(bucket==2)).sum()),'bareLandPixels':int((kind==1).sum()),'scenicPixels':int(scenic.sum()),'classes':[int((kind==i).sum()) for i in range(9)]}
def use_scan(filename,unit):
 path=ROOT/'assets/pbr'/filename
 img=Image.open(path).convert('RGB');img.thumbnail((512,512),Image.Resampling.LANCZOS)
 rgba=np.ascontiguousarray(np.array(img.convert('RGBA'))[::-1])
 G.glActiveTexture(0x84C0+unit);t=texture(img.width,img.height,rgba);G.glGenerateMipmap(0x0DE1)
 G.glTexParameteri(0x0DE1,0x2801,0x2703);G.glTexParameteri(0x0DE1,0x2802,0x2901);G.glTexParameteri(0x0DE1,0x2803,0x2901)
 return t
def render_track(manifest,outdir,save_images=True):
 scene=json.loads(manifest.read_text());blob=np.fromfile(manifest.with_suffix('.bin'),dtype=np.uint8)
 scanfiles=scene.get('biomeScans',['meadow-original.jpg','cliff-stone-original.jpg']);scans=[use_scan(f,1+j) for j,f in enumerate(scanfiles[:2])]
 G.glUniform1i(location['uBiomeBase'],1);G.glUniform1i(location['uBiomeAccent'],2);G.glActiveTexture(0x84C0);G.glBindTexture(0x0DE1,atlasTexture)
 gpu=U();G.glGenBuffers(1,C.byref(gpu));G.glBindBuffer(0x8892,gpu);G.glBufferData(0x8892,len(blob),blob.ctypes.data,0x88E4);G.glBindBuffer(0x8893,gpu);del blob
 outdir.mkdir(parents=True,exist_ok=True);records=[];started=time.perf_counter()
 for i,frame in enumerate(scene['frames']):
  G.glClearBufferfv(0x1800,0,sky);G.glClearBufferfv(0x1800,1,empty);G.glClear(0x0100)
  pv=np.asarray(frame['pv'],dtype=np.float32);G.glUniformMatrix4fv(location['uPV'],1,0,pv.ctypes.data)
  G.glUniform3f(location['uPlayer'],*frame['target']);G.glUniform3f(location['uEye'],*frame['eye'])
  guard=frame.get('guard');G.glUniform1i(location['uGuardEnabled'],int(bool(guard)))
  if guard:
   view=np.asarray(frame['viewMatrix'],dtype=np.float32);G.glUniformMatrix4fv(location['uView'],1,0,view.ctypes.data)
   G.glUniform1f(location['uGuardPlayerY'],guard['dmScenePlayerY']);G.glUniform1f(location['uGuardWidth'],guard['dmSceneWidth'])
   for k,n in [('dmSceneGuard','uGuardCar'),('dmSceneLimits','uGuardLimits'),('dmSceneAnchor','uGuardAnchor[0]'),('dmSceneDelta','uGuardDelta[0]'),('dmSceneBoxMin','uGuardBoxMin[0]'),('dmSceneBoxMax','uGuardBoxMax[0]')]:
    a=np.asarray(guard[k],dtype=np.float32).reshape(-1,4);G.glUniform4fv(location[n],len(a),a.ctypes.data_as(C.POINTER(F)))
  for draw in frame['draws']:
   geo=scene['geos'][draw['geometry']];v=geo['vertex'];offset=draw['offset']
   for j,(size,displacement) in enumerate([(3,0),(3,12),(3,24),(2,36)]):G.glVertexAttribPointer(j,size,0x1406,0,44,P(v+displacement))
   for j in range(4):G.glVertexAttribPointer(4+j,4,0x1406,0,76,P(offset+j*16))
   G.glVertexAttribPointer(8,3,0x1406,0,76,P(offset+64))
   G.glUniform3f(location['uBaseColor'],*draw['color']);G.glUniform1i(location['uUseVertexColor'],int(draw['vertexColor']));G.glUniform1i(location['uKind'],draw['kind']);G.glUniform1i(location['uLeaf'],int(draw['leafAtlas']));G.glUniform1f(location['uAlpha'],draw['alpha']);G.glUniform1i(location['uRoad'],1 if draw.get('asphalt') else 2 if draw.get('gravel') else 0);G.glUniform1i(location['uGuardEligible'],int(draw.get('guardEligible',False)));G.glUniform1i(location['uTerrainScan'],int(draw.get('terrainScan',False)))
   if draw['side']==2:G.glDisable(0x0B44)
   else:G.glEnable(0x0B44);G.glCullFace(0x0405 if draw['side']==0 else 0x0404)
   G.glDrawElementsInstanced(0x0004,draw['count'],0x1405,P(geo['index']+draw['start']*4),draw['instances'])
  mask=read(1);measures=measure(mask)
  if save_images:
   rgba=read(0);Image.fromarray(rgba,'RGBA').convert('RGB').save(outdir/f'{i:03d}.png')
  records.append({k:v for k,v in frame.items() if k not in ['draws','pv'] }|measures|{'image':f'{i:03d}.png','frameIndex':i})
  assert G.glGetError()==0,frame['station']
 G.glDeleteBuffers(1,C.byref(gpu));
 for t in scans:G.glDeleteTextures(1,C.byref(t))
 scene.pop('geos');scene['frames']=records
 (outdir/'metrics.json').write_text(json.dumps(scene))
 print(scene['id'],len(records),'frames',round(time.perf_counter()-started,2),'s',flush=True)
def main():
 source=pathlib.Path(sys.argv[1]);output=pathlib.Path(sys.argv[2]);wanted=sys.argv[3:]
 print('Native coverage renderer:',G.glGetString(0x1F02),G.glGetString(0x1F01),flush=True)
 for manifest in sorted(source.glob('*.json')):
  if wanted and manifest.stem not in wanted:continue
  render_track(manifest,output/manifest.stem)
if __name__=='__main__':main()
