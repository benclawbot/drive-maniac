#!/usr/bin/env python3
"""Native matched front elevation of actual Neon tower instances using real scans.
Isolated material diagnostic, not full gameplay or FPS evidence."""
import pathlib,sys,json,subprocess
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
data=json.loads(subprocess.check_output(['node','tools/architecture-fixture-v62.mjs'],cwd=ROOT,text=True))
g=(ROOT/'src/architecture-material-v62.js').read_text().split('export const ARCH_FACADE_GLSL=`',1)[1].split('`;',1)[0]
vs='''#version 300 es
layout(location=0)in vec2 pos;out vec2 uv;uniform vec3 boxCenter,boxSize,center;uniform float aspect;
void main(){uv=pos*.5+.5;vec2 w=boxCenter.xy+pos*boxSize.xy*.5;gl_Position=vec4((w-center.xy)/vec2(6.*aspect,6.),0.,1.);}'''
fs='''#version 300 es
precision highp float;in vec2 uv;out vec4 outColor;uniform sampler2D plaster,brick,metal,pavers;
uniform vec3 boxCenter,boxSize,pigment;uniform float upgrade,kind,lit;
''' + g + '''
vec3 decode(vec3 c){return pow(c,vec3(2.2));}
void main(){
 vec2 metres=boxCenter.xy+(uv-.5)*boxSize.xy;
 float seed=dmArchRand(floor(boxCenter.xz*.71)),shade=1.;
 vec3 rgb=pigment;
 if(kind<.5){
  if(upgrade>.5){
   vec3 a=decode(texture(plaster,metres*.71).rgb),b=decode(texture(brick,metres*.34).rgb);
   vec4 d=dmArchFinish(metres,uv.y-.5,seed,0.,a,b,mix(.10,.92,step(.48,seed))*(1.-smoothstep(.25,.46,uv.y-.5)*.42),0.);
   vec3 n=normalize(vec3(-dFdx(d.y)*54.,-dFdy(d.y)*54.,1.));
   shade=d.x*(.76+.30*max(0.,dot(n,normalize(vec3(-.38,.63,1.)))));
   rgb*=shade;
  }else rgb*=decode(texture(plaster,uv).rgb)*1.9;
 }else if(kind<1.5){
  if(upgrade>.5){vec4 f=dmArchPane(uv,dmArchRand(floor(boxCenter.xz*17.)),boxSize.x>3.?1.:0.);
   vec3 reflection=mix(vec3(.035,.066,.100),vec3(.17,.30,.43),f.z);
   vec3 interior=pigment*(lit>.5?.09+.28*f.y:.05+.10*f.y);
   vec3 frame=mix(vec3(.045,.060,.072),vec3(.23,.26,.28),f.w);
   rgb=mix(frame,interior+reflection*.58,f.x)+pigment*lit*f.x*f.y*.37;
  }else rgb=pigment*(lit>.5?1.12:.70);
 } else if(upgrade>.5){float value=clamp(.47+dmArchLuma(decode(texture(metal,metres*.72).rgb))*1.8,.52,1.34);rgb*=value;}
 outColor=vec4(pow(clamp(rgb,0.,1.),vec3(1./2.2)),1.);
}'''
# Rename the sampler 'metal' if a driver reserves it; it is legal GLSL ES.
pr=program(vs,fs)
G.glGenVertexArrays(1,C.byref(vao:=U()));G.glBindVertexArray(vao)
G.glGenBuffers(1,C.byref(vbo:=U()));G.glBindBuffer(0x8892,vbo)
quad=np.array([[-1,-1],[1,-1],[-1,1],[1,1]],np.float32);G.glBufferData(0x8892,quad.nbytes,quad.ctypes.data,0x88E4)
G.glEnableVertexAttribArray(0);G.glVertexAttribPointer(0,2,0x1406,0,0,None)
G.glGenBuffers(1,C.byref(ibo:=U()));G.glBindBuffer(0x8893,ibo)
idx=np.array([0,1,2,2,1,3],np.uint32);G.glBufferData(0x8893,idx.nbytes,idx.ctypes.data,0x88E4)
for i,(name,file) in enumerate([('plaster','ground-v31/plaster.jpg'),('brick','detail-v32/brick-alt-diff.jpg'),('metal','detail-v32/metal-diff.jpg'),('pavers','ground-v31/pavers.jpg')]):
 im=np.ascontiguousarray(Image.open(ROOT/'assets/pbr'/file).convert('RGBA'),dtype=np.uint8)
 G.glGenTextures(1,C.byref(tx:=U()));G.glActiveTexture(0x84c0+i);G.glBindTexture(0x0de1,tx);G.glTexImage2D(0x0de1,0,0x8058,im.shape[1],im.shape[0],0,0x1908,0x1401,im.ctypes.data)
 for k,v in [(0x2801,0x2703),(0x2800,0x2601),(0x2802,0x2901),(0x2803,0x2901)]:G.glTexParameteri(0x0de1,k,v)
 G.glGenerateMipmap(0x0de1);G.glUseProgram(pr);uniform(pr,name,i)
def draw(new):
 G.glUseProgram(pr);G.glViewport(0,0,W,H);G.glClearColor(.09,.13,.19,1.);G.glClear(0x4000)
 uniform(pr,'upgrade',float(new));uniform(pr,'center',data['tower']['p']);uniform(pr,'aspect',float(W/H))
 def box(o,kind,lit=0.):
  uniform(pr,'boxCenter',o['p']);uniform(pr,'boxSize',o['s']);uniform(pr,'pigment',o['c']);uniform(pr,'kind',float(kind));uniform(pr,'lit',float(lit));G.glDrawElements(4,6,0x1405,None)
 box(data['tower'],0)
 if data.get('cap'):box(data['cap'],2)
 for o in data['windows']:box(o,1,o['key']!='officeWindowDark')
 G.glFinish();a=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);assert G.glGetError()==0
 return a[::-1,:,:3].copy()
a,b=draw(0),draw(1);delta=np.mean(np.any(a!=b,axis=-1));assert delta>.10
crop=(W//2-190,40,W//2+190,H-40)
out=Image.new('RGB',(760,500),'#202229');d=ImageDraw.Draw(out)
for i,(im,label) in enumerate([(a,'Before: flat UV / uniform glass'),(b,'After: scan detail / framed glass')]):
 out.paste(Image.fromarray(im).crop(crop),(i*380,32));d.text((i*380+10,10),label,fill='white')
out.save(sys.argv[1]);print('Matched real tower fixture: %.2f%% pixels changed; %s window instances.'%(delta*100,len(data['windows'])))
