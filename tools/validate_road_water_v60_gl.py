#!/usr/bin/env python3
"""Native GLES fixture of the shipped road-water normal function and atlas.
Not a full gameplay screenshot or hardware FPS test."""
import pathlib,sys
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
snippet=(ROOT/'src/road-surface.js').read_text().split('export const ROAD_WATER_GLSL=`',1)[1].split('`;',1)[0]
vs='#version 300 es\nlayout(location=0)in vec2 position;out vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}'
fs='''#version 300 es
precision highp float;in vec2 uv;out vec4 color;
uniform sampler2D fieldMap,scanMap;
uniform float priorWet,snow,deck;
''' + snippet + '''
void main(){
 vec3 world=vec3(uv.x*5.-2.5,deck,(uv.y-.5)*3.);
 vec4 field=texture(fieldMap,vec2(.41+uv.x*.068,uv.y*.4+.3));
 float basin=field.g;
 float pool=roadWater.y*(1.-snow)*smoothstep(mix(.68,.485,roadWater.y),mix(.76,.58,roadWater.y),basin);
 float film=roadWater.x*(1.-snow)*(.52+.31*smoothstep(.14,.53,basin));
 vec2 s=dmWaterSlope(world,pool,film,snow);
 vec3 n=normalize(vec3(s.x,1.,s.y));vec3 view=normalize(vec3(.3,.31,.74));
 vec3 source=pow(texture(scanMap,world.xz*.8).rgb,vec3(2.2))+.008;
 vec3 dry=source*1.8;
 vec3 wet= dry*(1.-.27*film-.31*pool);
 vec3 reflected=vec3(.07,.11,.18)+vec3(.20,.16,.10)*pow(max(dot(reflect(-view,n),normalize(vec3(-.32,.44,-.84))),0.),24.);
 vec3 rgb=mix(wet,reflected,pool*.60+film*.11);
 rgb=mix(rgb,vec3(.67,.76,.85),snow);
 color=vec4(pow(clamp(rgb*1.45,0.,1.),vec3(1./2.2)),1.);
}'''
p=program(vs,fs)
bind(G,'glUniform4f',None,[I,F,F,F,F])
G.glGenVertexArrays(1,C.byref(vao:=U()));G.glBindVertexArray(vao)
G.glGenBuffers(1,C.byref(vbo:=U()));G.glBindBuffer(0x8892,vbo)
quad=np.array([[-1,-1],[1,-1],[-1,1],[1,1]],np.float32);G.glBufferData(0x8892,quad.nbytes,quad.ctypes.data,0x88E4)
G.glEnableVertexAttribArray(0);G.glVertexAttribPointer(0,2,0x1406,0,0,None)
G.glGenBuffers(1,C.byref(ibo:=U()));G.glBindBuffer(0x8893,ibo);idx=np.array([0,1,2,2,1,3],np.uint32);G.glBufferData(0x8893,idx.nbytes,idx.ctypes.data,0x88E4)
for i,file in enumerate(['road-field-v10.png','asphalt_track_diff_2k.jpg']):
 im=np.ascontiguousarray(Image.open(ROOT/'assets/pbr'/file).convert('RGBA'),dtype=np.uint8)
 G.glGenTextures(1,C.byref(t:=U()));G.glActiveTexture(0x84c0+i);G.glBindTexture(0x0de1,t)
 G.glTexImage2D(0x0de1,0,0x8058,im.shape[1],im.shape[0],0,0x1908,0x1401,im.ctypes.data)
 G.glTexParameteri(0x0de1,0x2801,0x2703);G.glTexParameteri(0x0de1,0x2800,0x2601);G.glTexParameteri(0x0de1,0x2802,0x2901);G.glTexParameteri(0x0de1,0x2803,0x2901);G.glGenerateMipmap(0x0de1)
def draw(params,wake=False,deck=0.,snow=0.):
 G.glUseProgram(p)
 uniform(p,'fieldMap',0);uniform(p,'scanMap',1)
 uniform(p,'deck',deck);uniform(p,'snow',snow)
 uniform(p,'roadWakeFocus',(0.,0.,0.))
 G.glUniform4f(attr(p,'roadWater'),*params)
 for i in range(8):
  side=(-.7 if i%2 else .7)
  G.glUniform4f(attr(p,f'roadWakePoints[{i}]'),side,0.,.92-.20*(i//2),.09+.08*(i//2))
  G.glUniform4f(attr(p,f'roadWakeDirections[{i}]'),0.,1.,1. if wake else 0.,0.)
 G.glViewport(0,0,W,H);G.glDrawElements(4,6,0x1405,None);G.glFinish()
 a=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);assert G.glGetError()==0
 return a[::-1,:,:3].copy()
dry=draw((0.,0.,0.,1.));raining=draw((1.,1.,1.,1.));stopped=draw((.78,.91,0.,3.));wave=draw((1.,1.,1.,1.),True)
changed=lambda a,b:float(np.mean(np.any(a!=b,axis=-1)))
assert changed(dry,stopped)>.15
assert changed(raining,wave)>.0001
assert changed(raining,draw((1.,1.,1.,1.22)))>.001
assert np.array_equal(draw((1.,1.,1.,1.),False,5.),draw((1.,1.,1.,1.),True,5.))
assert np.array_equal(draw((1.,1.,1.,1.),True,snow=1.),draw((0.,0.,0.,1.),False,snow=1.))
print('Retained pool changed %.2f%% pixels; wake changed %.2f%%; advancing rain phase %.2f%%; separate deck and snow identical.'%(100*changed(dry,stopped),100*changed(raining,wave),100*changed(raining,draw((1.,1.,1.,1.22)))))
out=Image.new('RGB',(W,H+52),'#181818');d=ImageDraw.Draw(out)
for i,(a,label) in enumerate([(dry,'Before: instant dry'),(stopped,'After: retained water'),(raining,'Rain / expanding rings'),(wave,'Rain + wheel wakes')]):
 x=i%2*W//2;y=i//2*(H//2+26);d.text((x+8,y+7),label,fill='white');out.paste(Image.fromarray(a).resize((W//2,H//2)),(x,y+26))
out.save(sys.argv[1] if len(sys.argv)>1 else '/tmp/drive-water-v60.png')
