#!/usr/bin/env python3
"""Compare the exact V34 wear snippet on real scanned asphalt in native GLES.
This is an isolated material diagnostic, not a full gameplay/PBR screenshot.
"""
import pathlib,sys,ctypes as C
import numpy as np
from PIL import Image,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
snippet=(ROOT/'src/road-surface.js').read_text().split('export const ASPHALT_WEAR_GLSL=`',1)[1].split('`;',1)[0].replace('texture2D','texture')
vs='#version 300 es\nlayout(location=0)in vec2 position;out vec2 vUv;void main(){vUv=position*.5+.5;gl_Position=vec4(position,0.,1.);}'
base='''#version 300 es
precision highp float;in vec2 vUv;out vec4 color;
uniform sampler2D scanMap,bloodMap,roadWear,fieldMap;
uniform vec3 offset;
uniform float wet,dirt,snow;
void main(){
 vec3 roadWorld=vec3(vUv.x*30.,0.,(vUv.y-.5)*8.4)+offset;
 float rdLat=(vUv.y-.5)*8.4;
 vec4 fields=texture(fieldMap,vec2(fract((roadWorld.x+87.)/431.),vUv.y));
 float rdPatch=fields.b,rdRubber=fields.r;
 float rdVerge=smoothstep(2.8,3.8,abs(rdLat));
 vec3 oldColor=pow(texture(scanMap,roadWorld.xz*.42).rgb,vec3(2.2))*1.38;
 vec3 rdBlood=texture(bloodMap,roadWorld.xz*.55).rgb;
 float rdAggregate=smoothstep(.008,.060,dot(oldColor,vec3(.2126,.7152,.0722)));
 const mat2 rdTurn=mat2(.515,.857,-.857,.515);
 float gravel=clamp((dot(pow(texture(scanMap,rdTurn*roadWorld.xz*.092+vec2(.376,.617)).rgb,vec3(2.2)),vec3(.2126,.7152,.0722))-.010)*24.,-.16,1.);
 vec3 rdAsphalt=oldColor*vec3(1.27,1.39,1.48)+vec3(.008,.0095,.011);
 rdAsphalt*=1.+(rdBlood.r-.516)*.28;
 rdAsphalt*=mix(.54,1.47,rdPatch)*(1.-.59*rdRubber);
 rdAsphalt+=vec3(.029,.031,.031)*gravel*(1.-rdRubber*.61);
 rdAsphalt+=vec3(.022,.017,.012)*rdVerge*(.22+rdAggregate*.78);
 INSERT
 // Identical visual-weather guards in this isolated material fixture.
 rdAsphalt*=1.-.31*wet;
 rdAsphalt=mix(rdAsphalt,vec3(.50,.59,.68),snow);
 rdAsphalt=mix(rdAsphalt,vec3(.24,.13,.056),dirt);
 color=vec4(pow(clamp(rdAsphalt*1.8,0.,1.),vec3(1./2.2)),1.);
}'''
before=program(vs,base.replace('INSERT',''));after=program(vs,base.replace('INSERT',snippet))
G.glGenVertexArrays(1,C.byref(vao:=U()));G.glBindVertexArray(vao)
G.glGenBuffers(1,C.byref(vbo:=U()));G.glBindBuffer(0x8892,vbo)
quad=np.array([[-1,-1],[1,-1],[-1,1],[1,1]],np.float32);G.glBufferData(0x8892,quad.nbytes,quad.ctypes.data,0x88E4)
G.glEnableVertexAttribArray(0);G.glVertexAttribPointer(0,2,0x1406,0,0,None)
G.glGenBuffers(1,C.byref(ibo:=U()));G.glBindBuffer(0x8893,ibo);idx=np.array([0,1,2,2,1,3],np.uint32);G.glBufferData(0x8893,idx.nbytes,idx.ctypes.data,0x88E4)
for unit,file in enumerate(['asphalt_track_diff_2k.jpg','bloodshot-asphalt-v1.png','asphalt-weathering-v34.jpg','road-field-v10.png']):
 im=np.ascontiguousarray(Image.open(ROOT/'assets/pbr'/file).convert('RGBA'),dtype=np.uint8)
 G.glGenTextures(1,C.byref(t:=U()));G.glActiveTexture(0x84c0+unit);G.glBindTexture(0x0de1,t)
 G.glTexImage2D(0x0de1,0,0x8058,im.shape[1],im.shape[0],0,0x1908,0x1401,im.ctypes.data)
 G.glTexParameteri(0x0de1,0x2801,0x2703);G.glTexParameteri(0x0de1,0x2800,0x2601);G.glTexParameteri(0x0de1,0x2802,0x2901);G.glTexParameteri(0x0de1,0x2803,0x2901);G.glGenerateMipmap(0x0de1)
def draw(p,off,wet=0.,snow=0.,dirt=0.):
 G.glUseProgram(p)
 for i,key in enumerate(['scanMap','bloodMap','roadWear','fieldMap']):uniform(p,key,i)
 uniform(p,'offset',off);uniform(p,'wet',wet);uniform(p,'snow',snow);uniform(p,'dirt',dirt)
 G.glViewport(0,0,W,H);G.glDrawElements(4,6,0x1405,None);G.glFinish();a=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);assert G.glGetError()==0
 return a[::-1,:,:3].copy()
pairs=[]
for off in [(7.,0.,13.),(81.,0.,-39.),(-102.,0.,56.)]:
 a,b=draw(before,off),draw(after,off)
 lum=lambda x:np.mean(x.astype(float),axis=-1)
 delta=lum(b)-lum(a)
 assert np.std(delta)>4
 assert abs(np.mean(delta))<16
 print('World patch',off,'added variation',round(np.std(delta),2),'mean shift',round(np.mean(delta),2))
 pairs.append((a,b))
assert np.array_equal(draw(before,(7.,0.,13.),snow=1.),draw(after,(7.,0.,13.),snow=1.))
assert np.array_equal(draw(before,(7.,0.,13.),dirt=1.),draw(after,(7.,0.,13.),dirt=1.))
a,b=draw(before,(7.,0.,13.),wet=1.),draw(after,(7.,0.,13.),wet=1.);assert np.std(lum(b)-lum(a))>3;pairs.append((a,b))
out=Image.new('RGB',(W,H//2*len(pairs)+30),'#141515');d=ImageDraw.Draw(out);d.text((10,8),'V33 scan only      |      V34 irregular asphalt weathering (material diagnostic)',fill='white')
for i,(a,b) in enumerate(pairs):
 out.paste(Image.fromarray(a).resize((W//2,H//2)),(0,i*H//2+30));out.paste(Image.fromarray(b).resize((W//2,H//2)),(W//2,i*H//2+30))
target=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/dm34-asphalt-comparison.png');out.save(target)
print('Native asphalt diagnostic passed; snow/dirt full masks unchanged.')
