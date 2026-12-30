#!/usr/bin/env python3
"""Actual generated island geometry + exact V36/V37 water shader blocks,
same simplified inspection light. Material diagnostic, not full gameplay."""
import pathlib,subprocess,json,re,os,sys,ctypes as C,numpy as np
from PIL import Image,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/preview_bloodshot_ocean.py').read_text().split('oldpath=os.environ')[0])
data=json.loads(pathlib.Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else json.loads(subprocess.check_output(['node','tools/circuit-water-diagnostic.mjs'],cwd=ROOT,text=True))
source=(ROOT/'src/ocean-material.js').read_text();sections={k:v for k,v in re.findall(r'(?:export )?const (CIRCUIT_(?:BED|WATER_VERTEX|WATER_COLOR)_GLSL)=`(.*?)`;',source,re.S)}
baseline=os.environ.get('CIRCUIT_WATER_BASELINE','2720baac8422df5aa7c43a8f9c8eb85f061fd83b');oldfile=subprocess.check_output(['git','show',baseline+':src/circuit-world.js'],cwd=ROOT,text=True);oldfile=oldfile.split('function makeWater(')[1].split('function addStuntMarkings(')[0]
oldcolor=re.search(r"replace\('#include <color_fragment>',`(.*?)`\)",oldfile,re.S).group(1).replace('#include <color_fragment>','')
oldnorm=re.search(r"replace\('#include <normal_fragment_maps>',`(.*?)`\)",oldfile,re.S).group(1).replace('#include <normal_fragment_maps>','')
oldcolor=oldcolor.replace('dmCircuitWaterWorld','coastWorld')
oldnorm=oldnorm.replace('dmCircuitWaterWorld','coastWorld')
oldhead='uniform float dmWaterTime,dmWaterRain;uniform sampler2D dmWaterDepth;uniform vec2 dmWaterDepthMin,dmWaterDepthSize;uniform vec3 oceanSun;'
def make_mesh(d):
 pos=np.array(d['position'],np.float32).reshape(-1,3);nr=np.array(d['normal'],np.float32).reshape(-1,3);col=np.array(d['color'],np.float32).reshape(-1,3)
 v=np.ascontiguousarray(np.concatenate([pos,nr,col],axis=1),dtype=np.float32);ix=np.ascontiguousarray(d['index'],dtype=np.uint32)
 va=U();G.glGenVertexArrays(1,C.byref(va));G.glBindVertexArray(va)
 vb=U();G.glGenBuffers(1,C.byref(vb));G.glBindBuffer(0x8892,vb);G.glBufferData(0x8892,v.nbytes,v.ctypes.data,0x88E4)
 ib=U();G.glGenBuffers(1,C.byref(ib));G.glBindBuffer(0x8893,ib);G.glBufferData(0x8893,ix.nbytes,ix.ctypes.data,0x88E4)
 for i in range(3):G.glEnableVertexAttribArray(i);G.glVertexAttribPointer(i,3,0x1406,0,36,P(i*12))
 return va,len(ix)
terrain=make_mesh(data['terrain']);water=make_mesh(data['water'])
bed=sections['CIRCUIT_BED_GLSL'];newhead=new['OCEAN_COMMON_GLSL']+bed
vs=lambda body,head:hdr+prefix+head+'\nvoid main(){vec3 transformed=position;vColor=color;'+body+'\ngl_Position=mvp*vec4(transformed,1.);}\n'
fs=lambda body,norm,head,rough,base:hdr+fprefix+head+'\nvoid main(){vec4 diffuseColor=vec4('+base+',1.);vec3 normal=vec3(0.,1.,0.);vec3 totalEmissiveRadiance=vec3(0.);float roughnessFactor=baseRoughness;'+body+rough+norm+commonend
oldp=program(vs('coastWorld=position;',''),fs(oldcolor,oldnorm,oldhead,'','vec3(.0252,.402,.467)'))
newp=program(vs(sections['CIRCUIT_WATER_VERTEX_GLSL'],newhead),fs(sections['CIRCUIT_WATER_COLOR_GLSL'],new['OCEAN_NORMAL_GLSL'],newhead+new['OCEAN_FRAGMENT_HELPERS'],'roughnessFactor=mix(roughnessFactor,.62,seaFoam);','vec3(1.)'))
terrainp=program(hdr+'''
layout(location=0) in vec3 position;layout(location=1) in vec3 n;layout(location=2) in vec3 color;uniform mat4 mvp;out vec3 c,vn,p;
void main(){gl_Position=mvp*vec4(position,1.);c=color;vn=n;p=position;}
''',hdr+'''
in vec3 c,vn,p;out vec4 fragColor;
void main(){float l=.52+.64*max(0.,dot(normalize(vn),normalize(vec3(-.8,.68,.39))));float grain=.96+.04*sin(p.x*6.1+p.z*9.2)*sin(p.z*7.7);fragColor=vec4(pow(max(c*l*grain,vec3(0.)),vec3(1./2.2)),1.);}
''')
def localtex(raw,N):
 t=U();G.glGenTextures(1,C.byref(t));G.glBindTexture(0x0DE1,t);b=np.asarray(raw,np.uint8);G.glTexImage2D(0x0DE1,0,0x8058,N,N,0,0x1908,0x1401,b.ctypes.data)
 for p in [0x2802,0x2803]:G.glTexParameteri(0x0DE1,p,0x812F)
 for p in [0x2801,0x2800]:G.glTexParameteri(0x0DE1,p,0x2601)
 return t
wtex=tex('ocean-fft-v1.bin',0x8C1A,64,64,128);ctex=localtex(data['field'],data['N']);otex=localtex(data['oldField'],data['oldN'])
G.glUniform2f=bind(G,'glUniform2f',None,[I,F,F])
def vec2(p,n,v):G.glUniform2f(attr(p,n),*map(float,v))
# attr() expects str; above handles actual calls as str.
eye=np.array(data['eye']);target=np.array(data['target']);z=eye-target;z/=np.linalg.norm(z);x=np.cross([0.,1.,0.],z);x/=np.linalg.norm(x);y=np.cross(z,x)
v=np.eye(4);v[:3,:3]=np.array([x,y,z]);v[:3,3]=-v[:3,:3]@eye
p=np.zeros((4,4));h=1/np.tan(np.radians(55)/2);p[0,0]=h/(W/H);p[1,1]=h;p[2,2]=(420+.15)/(.15-420);p[2,3]=(2*420*.15)/(.15-420);p[3,2]=-1;mvp=p@v
G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glBlendFunc(0x0302,0x0303)
def drawone(new,t):
 G.glDepthMask(1);G.glDisable(0x0be2);G.glClearColor(.38,.61,.72,1);G.glClear(0x4100);G.glUseProgram(terrainp);uniform(terrainp,'mvp',mvp);draw(terrain)
 p=newp if new else oldp;G.glUseProgram(p);uniform(p,'mvp',mvp);uniform(p,'modelMatrix',np.eye(4));uniform(p,'viewMatrix',np.eye(4));uniform(p,'cameraPosition',eye);uniform(p,'oceanSun',data['look']['oceanSun']);uniform(p,'baseRoughness',.19 if new else .18)
 if new:
  for name,val in data['look'].items():uniform(p,name,val)
  uniform(p,'oceanStrength',data['strength']);uniform(p,'oceanWaveStrength',1.);uniform(p,'natureTime',t);uniform(p,'oceanReady',1.)
  vec2(p,'dmCircuitBedMin',data['min']);vec2(p,'dmCircuitBedSize',data['extent']);vec2(p,'dmWaterCenter',data['center']);vec2(p,'dmWaterHalf',data['half'])
  uniform(p,'dmCircuitBedResolution',float(data['N']));uniform(p,'dmWaterMarine',1.);uniform(p,'dmWaterAmplitude',data['amplitude'])
  G.glActiveTexture(0x84c0);G.glBindTexture(0x8C1A,wtex);uniform(p,'oceanFFT',0);G.glActiveTexture(0x84c1);G.glBindTexture(0x0DE1,ctex);uniform(p,'dmCircuitBed',1)
  G.glEnable(0x0be2);G.glDepthMask(0)
 else:
  uniform(p,'dmWaterTime',t);uniform(p,'dmWaterRain',0.);vec2(p,'dmWaterDepthMin',data['min']);vec2(p,'dmWaterDepthSize',data['extent']);G.glActiveTexture(0x84c1);G.glBindTexture(0x0DE1,otex);uniform(p,'dmWaterDepth',1)
 draw(water);G.glFinish();assert G.glGetError()==0
 a=np.empty((H,W,4),dtype='u1');G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);return a[::-1,:,:3].copy()
out=pathlib.Path('/tmp/dm37-water-preview');out.mkdir(exist_ok=True)
frames=[drawone(False,2.375),drawone(True,2.375),drawone(True,3.875)];board=Image.new('RGB',(W*2,H+40),'#101b24');draw_=ImageDraw.Draw(board)
for i,(frame,label) in enumerate(zip(frames,['V36 flat sine water','V37 spectral + true shoreline','V37 later frame'])):
 Image.fromarray(frame).save(out/f'{i}.png')
 if i<2:board.paste(Image.fromarray(frame),(W*i,40));draw_.text((W*i+16,12),label,fill='white')
board.save(out/'comparison.png')
changed=np.linalg.norm(frames[1].astype(float)-frames[2].astype(float),axis=-1)>4
print('Native same-camera generated geometry diagnostic; animated pixels',int(changed.sum()),'of',H*W,'; output',out)
