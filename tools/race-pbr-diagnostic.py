"""Native GLES material coupon: actual packed scans, metric projection and profile shader formula.
Not a gameplay screenshot; controlled same light and geometry on both sides.
"""
import pathlib,subprocess,json,ctypes as C
import numpy as np
from PIL import Image,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads',1)[0])
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {FINISH_PROFILES,RACE_FINISH_GLSL} from './src/race-surface-pbr.js';console.log(JSON.stringify([FINISH_PROFILES,RACE_FINISH_GLSL]));"],cwd=ROOT,text=True))
profiles,helpers=data
bind(G,'glDrawArrays',None,[U,I,I]);bind(G,'glUniform4f',None,[I,F,F,F,F])
vs='''#version 300 es
precision highp float;out vec2 uv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}
'''
fs='''#version 300 es
precision highp float;in vec2 uv;out vec4 fragColor;uniform sampler2D scan;uniform vec4 profile;uniform vec3 baseColor;uniform float baseRoughness;uniform int enabled;'''+helpers+'''
void main(){
 // Convex section of a material coupon: 2m x 1.1m, flat geometry unchanged.
 vec2 pos=uv*vec2(2.0,1.10);float x=(pos.x-1.0)*.99;vec3 geo=normalize(vec3(x,0.0,sqrt(max(.02,1.-x*x))));
 vec3 world=vec3(pos.x,pos.y,(geo.z-1.)*.22);vec3 a=dmRacePbrAxis(geo);
 vec4 tex=texture(scan,dmRacePbrUV(world,a,1./profile.x));
 vec3 color=baseColor;float rough=baseRoughness;vec3 N=geo;
 if(enabled==1){color*=1.+(tex.b-.5)*profile.z;rough=clamp(rough+(tex.a-.5)*profile.w,.12,.99);N=normalize(geo+dmRacePbrBump(tex.rg,a,geo)*profile.y);}
 vec3 L=normalize(vec3(-.35,.58,.75));vec3 H=normalize(L+vec3(0.,0.,1.));float diff=.31+.69*max(0.,dot(N,L));
 float spec=pow(max(0.,dot(N,H)),max(1.,2./(rough*rough)-2.))*(1.-rough)*.50;
 vec3 col=color*diff+spec*.58+vec3(.04,.05,.06);fragColor=vec4(pow(col/(col+1.),vec3(1./2.2)),1.);
}
'''
p=program(vs,fs);G.glUseProgram(p);G.glViewport(0,0,W,H);vao=U();G.glGenVertexArrays(1,C.byref(vao));G.glBindVertexArray(vao)
out=Image.new('RGB',(960,660),(22,27,34));d=ImageDraw.Draw(out);d.text((12,8),'Race infrastructure | metric CC0 PBR scan coupon | native GLES',fill='white');d.text((185,30),'V62 uniform material',fill='white');d.text((650,30),'V63 scan microfinish',fill='white')
for row,(kind,color,roughness) in enumerate([('kerb',(.65,.016,.023),.34),('concrete',(.27,.30,.33),.87),('metal',(.26,.29,.31),.46),('wood',(.23,.12,.045),.72),('rubber',(.055,.059,.058),.78)]):
 profile=profiles[kind];texture=U();G.glGenTextures(1,C.byref(texture));G.glActiveTexture(0x84C0);G.glBindTexture(0x0DE1,texture)
 im=np.array(Image.open(ROOT/'generated/pbr/race-finish-v63'/f"{profile['pack']}.png").convert('RGBA').transpose(Image.Transpose.FLIP_TOP_BOTTOM),dtype=np.uint8)
 G.glTexImage2D(0x0DE1,0,0x8058,512,512,0,0x1908,0x1401,im.ctypes.data);G.glGenerateMipmap(0x0DE1)
 for n,v in [(0x2801,0x2703),(0x2800,0x2601),(0x2802,0x2901),(0x2803,0x2901)]:G.glTexParameteri(0x0DE1,n,v)
 G.glUniform1i(attr(p,'scan'),0);G.glUniform4f(attr(p,'profile'),profile['tileMetres'],profile['normal'],profile['albedo'],profile['roughness']);G.glUniform3f(attr(p,'baseColor'),*color);G.glUniform1f(attr(p,'baseRoughness'),roughness)
 images=[]
 for enabled in [0,1]:
  G.glUniform1i(attr(p,'enabled'),enabled);G.glDrawArrays(4,0,3);G.glFinish();raw=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,raw.ctypes.data);images.append(raw[::-1,:,:3].copy())
 delta=np.abs(images[1].astype(int)-images[0]);print(kind,'tile metres',profile['tileMetres'],'changed pixels',round(float((delta.max(axis=2)>1).mean()*100),2),'mean difference',round(float(delta.mean()),2))
 for j,im in enumerate(images):out.paste(Image.fromarray(im).resize((466,110)),(8+j*478,49+row*121))
 d.text((15,52+row*121),kind.upper()+f" / {profile['tileMetres']} m",fill='white')
assert G.glGetError()==0
out.save(ROOT/'race-pbr-diagnostic.png')
