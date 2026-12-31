#!/usr/bin/env python3
"""V37: native GLES3 diagnostic of baseline, analytic fallback, and baked grade on identical linear HDR surfaces. Not a gameplay screenshot."""
import sys, pathlib, subprocess, json, re, ctypes as C
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
# Exercise exact shader with linear HDR textures, not replicated grading code.
new=(ROOT/'src/post-fx.js').read_text()
old=pathlib.Path(sys.argv[1]).read_text() if len(sys.argv)>1 else subprocess.check_output(['git','show','HEAD:src/post-fx.js'],cwd=ROOT,text=True)
def get(s,baked=False):
    grade=(s if 'export const GRADES=Object.freeze(' in s else (ROOT/'src/color-grade-v37.js').read_text()).split('export const GRADES=Object.freeze(',1)[1].split(');',1)[0]
    g=json.loads(subprocess.check_output(['node','-e','console.log(JSON.stringify('+grade+'))'],text=True))
    f=s.split('const finish=shader(`',1)[1].split('`,uniforms',1)[0]
    if '${VIVID_GRADE_GLSL}' in f:f=f.replace('${VIVID_GRADE_GLSL}',s.split('export const VIVID_GRADE_GLSL=`',1)[1].split('`;',1)[0])
    if '${VEHICLE_CLARITY_GLSL}' in f:f=f.replace('${VEHICLE_CLARITY_GLSL}',s.split('export const VEHICLE_CLARITY_GLSL=`',1)[1].split('`;',1)[0])
    f=f.replace('varying vec2 vUv;','in vec2 vUv;').replace('texture2D','texture').replace('gl_FragColor','outColor')
    return g,program('#version 300 es\nin vec2 position;out vec2 vUv;void main(){vUv=position*.5+.5;gl_Position=vec4(position,0.,1.);}', '#version 300 es\nprecision highp float;out vec4 outColor;\n'+('#define DM_GRADE_LUT 1\n#define GRADE_SIZE 48\n#define GRADE_MAX 32\n#define GRADE_SHAPER 32\n' if baked else '')+f)
# Representative HDR surfaces in linear values before tone mapping: foliage,
# clearcoat red/blue/yellow paint, ocean, warm sandstone, road and snow/rain glints.
colors=np.array([[.13,.32,.045],[.22,.56,.08],[.62,.035,.025],[.035,.20,.60],[.75,.38,.025],[.025,.48,.65],[.48,.22,.083],[.24,.32,.15],[.19,.29,.38],[.35,.24,.19],[.12,.13,.14],[.72,.77,.85],[1.,1.,1.],[2.4,2.4,2.4]],dtype=np.float32)
rows=len(colors);ramp=np.geomspace(.075,4,W).astype(np.float32)
hdr=np.ones((H,W,4),np.float32)
for y in range(H):hdr[y,:,:3]=colors[min(rows-1,y*rows//H)]*ramp[:,None]
G.glGenVertexArrays(1,C.byref(vao:=U()));G.glBindVertexArray(vao)
G.glGenBuffers(1,C.byref(vbo:=U()));G.glBindBuffer(0x8892,vbo)
quad=np.array([[-1,-1],[1,-1],[-1,1],[1,1]],np.float32);G.glBufferData(0x8892,quad.nbytes,quad.ctypes.data,0x88E4)
G.glGenBuffers(1,C.byref(ibo:=U()));G.glBindBuffer(0x8893,ibo);idx=np.array([0,1,2,2,1,3],np.uint32);G.glBufferData(0x8893,idx.nbytes,idx.ctypes.data,0x88E4)
bind(G,'glGetAttribLocation',I,[U,C.c_char_p])
def texture(img,unit):
    G.glGenTextures(1,C.byref(t:=U()));G.glActiveTexture(0x84c0+unit);G.glBindTexture(0x0de1,t)
    G.glTexImage2D(0x0de1,0,0x8814,img.shape[1],img.shape[0],0,0x1908,0x1406,img.ctypes.data)
    G.glTexParameteri(0x0de1,0x2801,0x2600);G.glTexParameteri(0x0de1,0x2800,0x2600)
    return t
tex=texture(hdr,0);glow=texture(np.zeros((1,1,4),np.float32),1)
def upload_grade(weather):
    data=(ROOT/'assets/pbr/grade-v37'/f'{weather}.rgba').read_bytes()
    arr=np.frombuffer(data,np.uint8).copy();G.glGenTextures(1,C.byref(t:=U()));G.glActiveTexture(0x84c2);G.glBindTexture(0x806f,t)
    G.glTexImage3D(0x806f,0,0x8058,48,48,48,0,0x1908,0x1401,arr.ctypes.data)
    for param in (0x2801,0x2800):G.glTexParameteri(0x806f,param,0x2601)
    for param in (0x2802,0x2803,0x8072):G.glTexParameteri(0x806f,param,0x812f)
    assert G.glGetError()==0
    return t
def draw(p,g,grade=False):
    G.glUseProgram(p);loc=G.glGetAttribLocation(p,b'position');G.glEnableVertexAttribArray(loc);G.glVertexAttribPointer(loc,2,0x1406,0,0,None)
    for name,val in g.items():uniform(p,name,float(val) if isinstance(val,(float,int)) else val)
    uniform(p,'map',0);uniform(p,'glow',1);
    if grade:uniform(p,'gradeLut',2)
    uniform(p,'speed',0.);uniform(p,'aspect',float(W/H))
    G.glViewport(0,0,W,H);G.glDrawElements(4,6,0x1405,None);G.glFinish();im=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,im.ctypes.data);assert G.glGetError()==0
    return im[:,:,:3]
before,p=get(old);after,q=get(new);_,qLUT=get(new,True)
images=[]
for w in after:
    a=draw(p,before[w]);b=draw(q,after[w]);tex3d=upload_grade(w);c=draw(qLUT,after[w],True)
    delta=np.abs(c.astype(float)-b.astype(float));assert delta.mean()<1.0 and np.quantile(delta,.99)<=3.0
    print(w,"baked vs analytic, mean / p99 / peak",round(delta.mean(),3),np.quantile(delta,.99),delta.max())
    # Representative normal surface colors remain vivid, bright neutral stays neutral.
    sample=(slice(0,H*10//rows),slice(W//4,W*3//4))
    chroma=lambda x:x.max(-1)-x.min(-1)
    print(" mid-range chroma old/new",chroma(a[sample]).mean(),chroma(c[sample]).mean())
    assert chroma(c[sample]).mean()>=chroma(a[sample]).mean()*.8
    images.append(np.concatenate([a,b,c],axis=1)[::-1])
Image.fromarray(np.concatenate(images,axis=0)).save('/tmp/dm37-grade-ramp.png')
print('Native GLES3 exact finish shader: V36, V37 analytic, V37 baked passed.')
