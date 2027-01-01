#!/usr/bin/env python3
"""Native diagnostic of exact Three r188 light attenuation, zero radiance,
and actual WebGLLights GPU uniforms across active/parked slot variants."""
import json,pathlib,subprocess
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
programData=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import * as T from 'three';import {WebGLLights} from 'three/src/renderers/webgl/WebGLLights.js';import {createHeadlights} from './src/headlights.js';
const scene=new T.Scene(),h=createHeadlights(scene),gpu=WebGLLights(),cam=new T.PerspectiveCamera(50,16/9,.15,420);cam.position.set(0,16,10);cam.lookAt(0,0,6);cam.updateMatrixWorld();
const cars=Array.from({length:5},(_,i)=>({id:i,x:(i-2)*3.5,y:0,z:i*3,yaw:(i-2)*.15}));h.setNight(true,cars);const variants=[];
for(const mask of [31,15,5,1,0,31]){
 const active=cars.filter((_,i)=>mask&(1<<i));h.update(active,cars.length);scene.updateMatrixWorld(true);const lights=h.beams.filter(l=>l.visible);
 gpu.setup(lights);gpu.setupView(lights,cam);
 const slot=gpu.state.spot.map(s=>({position:s.position.toArray(),direction:s.direction.toArray(),color:s.color.toArray(),distance:s.distance,decay:s.decay,coneCos:s.coneCos,penumbraCos:s.penumbraCos}));
 variants.push({mask,active:h.activeCount,slots:slot});
}
console.log(JSON.stringify({variants,view:cam.matrixWorldInverse.elements}));
"""],cwd=ROOT,text=True))
chunk=(ROOT/'node_modules/three/src/renderers/shaders/ShaderChunk/lights_pars_begin.glsl.js').read_text().split(chr(96))[1]
light_code=chunk[:chunk.index('#if NUM_RECT_AREA_LIGHTS > 0')]
prefix='''#version 300 es
precision highp float;
#define NUM_SUN_LIGHTS 0
#define NUM_DIR_LIGHTS 0
#define NUM_POINT_LIGHTS 0
#define saturate(a) clamp(a,0.,1.)
float pow2(float x){return x*x;}float pow4(float x){float y=x*x;return y*y;}
struct IncidentLight {vec3 color;vec3 direction;bool visible;};
'''
vs='''#version 300 es
precision highp float;
out vec3 world;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);world=vec3(p.x*14.,0.,(p.y+1.)*16.);gl_Position=vec4(p,0.,1.);}'''
fs='''uniform mat4 view;
in vec3 world;out vec4 pixel;
void main(){
 vec3 g=(view*vec4(world,1.)).xyz,N=normalize(mat3(view)*vec3(0.,1.,0.)),V=normalize(-g),rgb=vec3(0.);
 #if NUM_SPOT_LIGHTS>0
 for(int i=0;i<NUM_SPOT_LIGHTS;i++){
  IncidentLight L;getSpotLightInfo(spotLights[i],g,L);
  vec3 H=normalize(L.direction+V);
  vec3 irradiance=saturate(dot(N,L.direction))*L.color;
  rgb+=irradiance*(vec3(.7,.5,.4)+vec3(.24)*pow(saturate(dot(N,H)),18.));
 }
 #endif
 pixel=vec4(rgb/(1.+rgb),1.);
}'''
bind(G,'glDrawArrays',None,[U,I,I]);vao=U();G.glGenVertexArrays(1,C.byref(vao));G.glBindVertexArray(vao);G.glViewport(0,0,W,H)
programs={}
def capture(slots,n):
 if n not in programs:programs[n]=program(vs,prefix+'\n#define NUM_SPOT_LIGHTS '+str(n)+'\n'+light_code+fs)
 p=programs[n];G.glUseProgram(p);m=np.array(programData['view'],np.float32);G.glUniformMatrix4fv(attr(p,'view'),1,0,m.ctypes.data)
 for i,slot in enumerate(slots[:n]):
  for k,v in slot.items():uniform(p,'spotLights[%d].%s'%(i,k),v if isinstance(v,list) else float(v))
 G.glDrawArrays(4,0,3);G.glFinish();a=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);return a
for case in programData['variants']:
 before=capture(case['slots'],case['active']);after=capture(case['slots'],len(case['slots']))
 assert np.array_equal(before,after),case['mask'];print('mask',case['mask'],'active slots',case['active'],'reserved slots',len(case['slots']),'nonzero RGB pixels',int(np.count_nonzero(np.any(before[:,:,:3],axis=2))),'identical RGBA')
assert G.glGetError()==0
