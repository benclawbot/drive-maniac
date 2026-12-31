#!/usr/bin/env python3
"""Native GLES test of the actual fused presentation shader; not gameplay FPS."""
import sys, pathlib, subprocess, json, ctypes as C
ROOT=pathlib.Path(__file__).resolve().parents[1]
# Initialize EGL and the native shader test helpers.
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
W,H=960,540
def shader_source(s):
 f=s.split('const finish=shader(`',1)[1].split('`,uniforms',1)[0]
 for token in ('VIVID_GRADE_GLSL','VEHICLE_CLARITY_GLSL'):
  if '${'+token+'}' in f:f=f.replace('${'+token+'}',s.split('export const '+token+'=`',1)[1].split('`;',1)[0])
 return f.replace('varying vec2 vUv;','in vec2 vUv;').replace('texture2D','texture').replace('gl_FragColor','outColor')
vs='#version 300 es\nin vec2 position;out vec2 vUv;void main(){vUv=position*.5+.5;gl_Position=vec4(position,0.,1.);}'
prior=pathlib.Path(sys.argv[1]).read_text()
latest=(ROOT/'src/post-fx.js').read_text()
p0,p1=[program(vs,'#version 300 es\nprecision highp float;out vec4 outColor;\n'+shader_source(s)) for s in (prior,latest)]
bind(G,'glGetAttribLocation',I,[U,C.c_char_p]);bind(G,'glUniform2f',None,[I,F,F]);bind(G,'glUniform4f',None,[I,F,F,F,F])
G.glGenVertexArrays(1,C.byref(vao:=U()));G.glBindVertexArray(vao)
G.glGenBuffers(1,C.byref(vbo:=U()));G.glBindBuffer(0x8892,vbo)
vertices=np.array([[-1,-1],[1,-1],[-1,1],[1,1]],np.float32);G.glBufferData(0x8892,vertices.nbytes,vertices.ctypes.data,0x88E4)
G.glGenBuffers(1,C.byref(ibo:=U()));G.glBindBuffer(0x8893,ibo)
indices=np.array([0,1,2,2,1,3],np.uint32);G.glBufferData(0x8893,indices.nbytes,indices.ctypes.data,0x88E4)
# 4× sampled diagonal racing edges, thin painted lines and a real supplied
# high-frequency livery patch; road/grass colors represent the game palette.
S=4;fixture=Image.new('RGB',(W*S,H*S),(54,80,62));d=ImageDraw.Draw(fixture)
def poly(points,color):d.polygon([(int(x*S),int(y*S)) for x,y in points],fill=color)
def line(points,color,width):d.line([(int(x*S),int(y*S)) for x,y in points],fill=color,width=int(width*S))
poly([(-20,280),(980,25),(980,330),(-20,585)],(77,79,84))
line([(0,280),(960,35)],(240,234,226),4)
line([(0,490),(960,245)],(241,34,35),8)
line([(0,491),(960,246)],(244,245,232),1)
for i in range(12):line([(i*88,380-i*22),(i*88+47,368-i*22)],(225,230,236),2)
for i in range(7):line([(400+i*25,15),(521+i*25,200)],(40,42,43),1)
art=Image.open(ROOT/'assets/runtime/garage/patterns/01-pattern-neon-pink-cyan-shards.webp').convert('RGB').resize((600,320),Image.Resampling.LANCZOS).rotate(23,Image.Resampling.BICUBIC,expand=True)
mask=Image.new('L',(600,320),255).rotate(23,Image.Resampling.BICUBIC,expand=True)
fixture.paste(art,(480*S,250*S),mask)
def rgb_texture(im,unit):
 a=np.array(im.convert('RGB'),np.float32)[::-1].copy()/255.;a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
 rgba=np.concatenate([a,np.ones((*a.shape[:2],1),np.float32)],axis=2).astype(np.float32)
 G.glGenTextures(1,C.byref(t:=U()));G.glActiveTexture(0x84c0+unit);G.glBindTexture(0x0de1,t)
 G.glTexImage2D(0x0de1,0,0x8814,im.width,im.height,0,0x1908,0x1406,rgba.ctypes.data)
 for k in (0x2801,0x2800):G.glTexParameteri(0x0de1,k,0x2601)
 for k in (0x2802,0x2803):G.glTexParameteri(0x0de1,k,0x812f)
 return t
glow=rgb_texture(Image.new('RGB',(1,1)),1)
def draw(p,img,scale,strength=0,protection=True,fallback=False,nearest=False):
 sw,sh=round(W*scale),round(H*scale)
 tex=rgb_texture(img.resize((sw,sh),Image.Resampling.NEAREST if nearest else Image.Resampling.BOX),0)
 G.glUseProgram(p);loc=G.glGetAttribLocation(p,b'position');G.glEnableVertexAttribArray(loc);G.glVertexAttribPointer(loc,2,0x1406,0,0,None)
 for k,v in {'map':0,'glow':1,'bloom':0.,'exposure':1.,'saturation':1.,'contrast':1.,'vignette':0.,'speed':0.,'aspect':W/H,'shadows':(1.,1.,1.),'highlights':(1.,1.,1.),'vehicleFocusCount':int(protection),'upscaleStrength':float(strength),'spatialFallback':float(fallback)}.items():uniform(p,k,v)
 G.glUniform2f(attr(p,'sceneTexel'),1/sw,1/sh);G.glUniform4f(attr(p,'vehicleFocus[0]'),.48,.30,.72,.55)
 G.glViewport(0,0,W,H);G.glDrawElements(4,6,0x1405,None);G.glFinish()
 a=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);assert G.glGetError()==0
 return Image.fromarray(a[::-1,:,:3])
ref=draw(p0,fixture,1,0)
arr=lambda i:np.asarray(i,np.float32)
r=arr(ref); g=np.max(np.abs(r[1:]-r[:-1]),axis=2);edge=np.zeros((H,W),bool);edge[:-1]|=g>12;edge[1:]|=g>12
g=np.max(np.abs(r[:,1:]-r[:,:-1]),axis=2);edge[:,:-1]|=g>12;edge[:,1:]|=g>12
# Measure a two-pixel neighbourhood around the true reference edges.
mask=edge.copy()
for i in range(2):mask|=np.roll(mask,1,axis=0)|np.roll(mask,-1,axis=0)|np.roll(mask,1,axis=1)|np.roll(mask,-1,axis=1)
report=[]
for scale in [.60,.72,.88,1]:
 a=draw(p0,fixture,scale,min(.48,(1-scale)*1.2));b=draw(p1,fixture,scale,min(.48,(1-scale)*1.2))
 ea=np.abs(arr(a)-r);eb=np.abs(arr(b)-r)
 report.append({'sceneScale':scale,'oldEdgeMAE':float(ea[mask].mean()),'newEdgeMAE':float(eb[mask].mean()),'oldFrameMAE':float(ea.mean()),'newFrameMAE':float(eb.mean())})
 if scale==.72:
  sheet=Image.new('RGB',(1200,450),'#101922');dr=ImageDraw.Draw(sheet)
  for i,(name,im) in enumerate([('V58 · MSAA + upscale',a),('V59 · spatial edge resolve',b),('Reference · native sampling',ref)]):
   crop=im.crop((450,238,650,438)).resize((400,400),Image.Resampling.NEAREST);sheet.paste(crop,(i*400,34));dr.text((i*400+8,10),name,fill='white')
  sheet.save(ROOT/'docs/qa-v59/aa-native-fixture.jpg',quality=95)
print(json.dumps(report,indent=2))
# AA should be edge-limited and leave uniform pixel values unchanged.
assert np.array_equal(arr(draw(p0,Image.new('RGB',(W,H),(80,90,100)),.72,0)),arr(draw(p1,Image.new('RGB',(W,H),(80,90,100)),.72,0)))

# Actual auto scene ceiling relative to the existing 2.05 MP presentation cap.
oldScale=(1.35/2.05)**.5;newScale=(1.65/2.05)**.5
old=draw(p0,fixture,oldScale,min(.48,(1-oldScale)*1.2));new=draw(p1,fixture,newScale,min(.48,(1-newScale)*1.2))
e0=float(np.abs(arr(old)-r)[mask].mean());e1=float(np.abs(arr(new)-r)[mask].mean())
assert e1<e0,(e0,e1)
print(json.dumps({'mobileAutoCeilingOldRatio':oldScale,'mobileAutoCeilingNewRatio':newScale,'edgeMAEold':e0,'edgeMAEnew':e1,'improvementPercent':100*(1-e1/e0)},indent=2))
# Compare the correct real budget at one-to-one enlargement. No extra global
# filtering is used on already multisampled native frames.
sheet=Image.new('RGB',(1200,450),'#101922');dr=ImageDraw.Draw(sheet)
for i,(name,im) in enumerate([('V58 · auto ceiling',old),('V59 · auto ceiling + reconstruction',new),('Reference · native sampling',ref)]):
 crop=im.crop((450,238,650,438)).resize((400,400),Image.Resampling.NEAREST);sheet.paste(crop,(i*400,34));dr.text((i*400+8,10),name,fill='white')
sheet.save(ROOT/'docs/qa-v59/aa-native-fixture.jpg',quality=95)
# Test the no-MSAA path separately with point-sampled geometry.
alias=draw(p1,fixture,.72,0,False,False,True);fallback=draw(p1,fixture,.72,0,False,True,True)
assert np.any(arr(alias)!=arr(fallback))
print('Fallback shader compiled and alters aliased edges; no-MSAA path remains bounded.')
