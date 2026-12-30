#!/usr/bin/env python3
"""Run the exact production finish shader on identical HDR input rows in GLES3.
The comparison is a shader diagnostic, explicitly not a gameplay screenshot.
Pass previous post-fx.js if the preceding version is not HEAD."""
import sys, pathlib, subprocess, json, re, ctypes as C
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
# Exercise exact shader with linear HDR textures, not replicated grading code.
new=(ROOT/'src/post-fx.js').read_text()
old=pathlib.Path(sys.argv[1]).read_text() if len(sys.argv)>1 else subprocess.check_output(['git','show','HEAD:src/post-fx.js'],cwd=ROOT,text=True)
def get(s):
    grade=s.split('export const GRADES=Object.freeze(',1)[1].split(');',1)[0]
    g=json.loads(subprocess.check_output(['node','-e','console.log(JSON.stringify('+grade+'))'],text=True))
    f=s.split('const finish=shader(`',1)[1].split('`,uniforms)',1)[0]
    if '${VIVID_GRADE_GLSL}' in f:f=f.replace('${VIVID_GRADE_GLSL}',s.split('export const VIVID_GRADE_GLSL=`',1)[1].split('`;',1)[0])
    f=f.replace('varying vec2 vUv;','in vec2 vUv;').replace('texture2D','texture').replace('gl_FragColor','outColor')
    return g,program('#version 300 es\nin vec2 position;out vec2 vUv;void main(){vUv=position*.5+.5;gl_Position=vec4(position,0.,1.);}', '#version 300 es\nprecision highp float;out vec4 outColor;\n'+f)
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
def draw(p,g):
    G.glUseProgram(p);loc=G.glGetAttribLocation(p,b'position');G.glEnableVertexAttribArray(loc);G.glVertexAttribPointer(loc,2,0x1406,0,0,None)
    for name,val in g.items():uniform(p,name,float(val) if isinstance(val,(float,int)) else val)
    uniform(p,'map',0);uniform(p,'glow',1);uniform(p,'speed',0.);uniform(p,'aspect',float(W/H))
    G.glViewport(0,0,W,H);G.glDrawElements(4,6,0x1405,None);G.glFinish();im=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,im.ctypes.data);assert G.glGetError()==0
    return im[:,:,:3]
before,p=get(old);after,q=get(new)
images=[]
for w in after:
    a=draw(p,before[w]);b=draw(q,after[w]);images.append(np.concatenate([a,b],axis=1)[::-1])
    sample=(slice(0,H*10//rows),slice(W//4,W*3//4))
    aa=a[sample].astype(float)/255;bb=b[sample].astype(float)/255
    chroma=lambda x:x.max(-1)-x.min(-1)
    # exclude near black/white; track meaningful surface hues.
    delta=(chroma(bb).mean()/chroma(aa).mean()-1)*100
    white=(slice(H*12//rows,H*13//rows),slice(W//4,W*3//4))
    wa=a[white].astype(float);wb=b[white].astype(float)
    clip=lambda x:np.mean(np.any((x<=0)|(x>=255),axis=-1))*100
    print(w, 'midrange chroma %+0.1f%%, clipped color pixels %.2f%% -> %.2f%%, neutral channel spread %.2f -> %.2f'%(delta,clip(aa*255),clip(bb*255),chroma(wa).mean(),chroma(wb).mean()))
    assert np.isfinite(b).all()
    assert delta>0
    assert clip(bb*255)<clip(aa*255)*.5
    if w=='snow':assert chroma(wb).mean()<5
    if w=='night':assert b[sample].mean()<a[sample].mean()+1
Image.fromarray(np.concatenate(images,axis=0)).save('/tmp/dm32-grade-ramp.png')
print('Production shader ramp native comparison passed.')
