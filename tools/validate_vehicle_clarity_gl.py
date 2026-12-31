#!/usr/bin/env python3
"""Run the actual before/after finish shader on a livery-resolution fixture.
This is native GLES, not a browser gameplay screenshot or physical FPS test."""
import sys, pathlib, subprocess, json, ctypes as C
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
W,H=960,540
def shader_source(s):
 f=s.split('const finish=shader(`',1)[1].split('`,uniforms',1)[0]
 for token in ('VIVID_GRADE_GLSL','VEHICLE_CLARITY_GLSL'):
  if '${'+token+'}' in f:f=f.replace('${'+token+'}',s.split('export const '+token+'=`',1)[1].split('`;',1)[0])
 return f.replace('varying vec2 vUv;','in vec2 vUv;').replace('texture2D','texture').replace('gl_FragColor','outColor')
vs='#version 300 es\nin vec2 position;out vec2 vUv;void main(){vUv=position*.5+.5;gl_Position=vec4(position,0.,1.);}'
prior=subprocess.check_output(['git','show','6ae813056a99761d46e316f445f6af79f2b1adfd:src/post-fx.js'],cwd=ROOT,text=True)
latest=(ROOT/'src/post-fx.js').read_text()
p0,p1=[program(vs,'#version 300 es\nprecision highp float;out vec4 outColor;\n'+shader_source(s)) for s in (prior,latest)]
bind(G,'glGetAttribLocation',I,[U,C.c_char_p]);bind(G,'glUniform2f',None,[I,F,F]);bind(G,'glUniform4f',None,[I,F,F,F,F])
G.glGenVertexArrays(1,C.byref(vao:=U()));G.glBindVertexArray(vao)
G.glGenBuffers(1,C.byref(vbo:=U()));G.glBindBuffer(0x8892,vbo)
vertices=np.array([[-1,-1],[1,-1],[-1,1],[1,1]],np.float32);G.glBufferData(0x8892,vertices.nbytes,vertices.ctypes.data,0x88E4)
G.glGenBuffers(1,C.byref(ibo:=U()));G.glBindBuffer(0x8893,ibo)
indices=np.array([0,1,2,2,1,3],np.uint32);G.glBufferData(0x8893,indices.nbytes,indices.ctypes.data,0x88E4)
# A genuine supplied high-frequency artwork patch at off-centre screen position.
x0,y0,x1,y1=660,95,900,265
art=Image.open(ROOT/'assets/runtime/garage/patterns/01-pattern-neon-pink-cyan-shards.webp').convert('RGB').resize((x1-x0,y1-y0),Image.Resampling.LANCZOS)
fixture=Image.new('RGB',(W,H),(65,68,78))
d=ImageDraw.Draw(fixture)
for x in range(0,W,36):d.line((x,0,x+80,H),fill=(86,89,97),width=3)
fixture.paste(art,(x0,H-y1))
def rgb_texture(im,unit):
 a=np.array(im.convert('RGB'),np.float32)[::-1].copy()/255.;a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
 rgba=np.concatenate([a,np.ones((*a.shape[:2],1),np.float32)],axis=2).astype(np.float32)
 G.glGenTextures(1,C.byref(t:=U()));G.glActiveTexture(0x84c0+unit);G.glBindTexture(0x0de1,t)
 G.glTexImage2D(0x0de1,0,0x8814,im.width,im.height,0,0x1908,0x1406,rgba.ctypes.data)
 for k in (0x2801,0x2800):G.glTexParameteri(0x0de1,k,0x2601)
 for k in (0x2802,0x2803):G.glTexParameteri(0x0de1,k,0x812f)
 return t
glow=rgb_texture(Image.new('RGB',(1,1)),1)
def draw(p,scale,output,protect=False,strength=0,speed=1):
 sw,sh=round(W*scale),round(H*scale);ow,oh=round(W*output),round(H*output)
 tex=rgb_texture(fixture.resize((sw,sh),Image.Resampling.LANCZOS),0)
 G.glUseProgram(p);loc=G.glGetAttribLocation(p,b'position');G.glEnableVertexAttribArray(loc);G.glVertexAttribPointer(loc,2,0x1406,0,0,None)
 for k,v in {'map':0,'glow':1,'bloom':0.,'exposure':1.,'saturation':1.,'contrast':1.,'vignette':0.,'speed':float(speed),'aspect':W/H,'shadows':(1.,1.,1.),'highlights':(1.,1.,1.),'vehicleFocusCount':int(protect),'upscaleStrength':float(strength)}.items():uniform(p,k,v)
 G.glUniform2f(attr(p,'sceneTexel'),1/sw,1/sh);G.glUniform4f(attr(p,'vehicleFocus[0]'),x0/W,y0/H,x1/W,y1/H)
 G.glViewport(0,0,ow,oh);G.glDrawElements(4,6,0x1405,None);G.glFinish()
 a=np.empty((oh,ow,4),np.uint8);G.glReadPixels(0,0,ow,oh,0x1908,0x1401,a.ctypes.data);assert G.glGetError()==0
 return Image.fromarray(a[::-1,:,:3]).resize((W,H),Image.Resampling.BILINEAR)
ref=draw(p1,1,1,True,0,0)
before=draw(p0,.55,.55)
after=draw(p1,.72,1,True,.336)
afterStationary=draw(p1,.72,1,True,.336,0)
region=(slice(H-y1+15,H-y0-15),slice(x0+15,x1-15))
arr=lambda im:np.array(im,np.float32)
baseError=np.abs(arr(before)[region]-arr(ref)[region]).mean()
newError=np.abs(arr(after)[region]-arr(ref)[region]).mean()
assert newError<baseError*.85,(baseError,newError)
assert np.array_equal(np.array(after)[region],np.array(afterStationary)[region]),'Motion blur leaked into car'
outside=(slice(15,70),slice(0,200));assert np.any(np.array(after)[outside]!=np.array(afterStationary)[outside])
print('Livery patch vs native reference, MAE:',round(baseError,3),'→',round(newError,3),'improvement',round(100*(1-newError/baseError),1),'%')
print('Protected patch at maximum speed is pixel-identical to stationary; edge motion blur retained.')
sheet=Image.new('RGB',(720,300),'#132533')
for i,(name,im) in enumerate([('V53 LOW RES + BLUR',before),('V54 SHARP PRESENTATION',after),('NATIVE REFERENCE',ref)]):
 crop=im.crop((x0,H-y1,x1,H-y0)).resize((232,246),Image.Resampling.NEAREST)
 sheet.paste(crop,(i*240+4,35));ImageDraw.Draw(sheet).text((i*240+4,12),name,fill='white')
sheet.save('/tmp/drive-v54-clarity.png')
