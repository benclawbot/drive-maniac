// Baked directional scenic reflections: physical clearcoat keeps its HDRI,
// while nearby world geometry replaces a restrained fraction of covered sky.
import * as T from 'three';
import {routeLightingKey} from './circuit-baked-light.js';
import {LOCAL_REFLECTION_FIELDS} from './local-reflection-fields.js';
const cached=new WeakMap(),bindings=new WeakMap();
export function reflectionField(track){
 if(!track)return null;
 if(cached.has(track))return cached.get(track);
 const raw=LOCAL_REFLECTION_FIELDS[track.id];
 const result=raw&&routeLightingKey(track,false)===raw.key?{...raw,data:Uint8Array.from(atob(raw.data),c=>c.charCodeAt(0))}:null;
 cached.set(track,result);return result;
}
export function sampleReflection(field,progress,n,out,offset=0){
 if(!field||!Number.isFinite(progress)||!(n>0)){out.fill(0,offset,offset+24);return;}
 const x=((progress%n+n)%n)/n*field.count,i=Math.floor(x),a=i*24,b=((i+1)%field.count)*24,t=x-i;
 // Smoothstep prevents sharp interpolation derivatives at adjacent probes.
 const f=t*t*(3-2*t);
 for(let k=0;k<24;k++)out[offset+k]=(field.data[a+k]*(1-f)+field.data[b+k]*f)/255;
}
export function reflectionWeather(w){return w==='night'?[.22,.76]:w==='rain'?[.57,.9]:w==='snow'?[.83,.82]:[1,1];}
export const LOCAL_REFLECTION_GLSL=`
flat varying int dmProbeSlot;
uniform vec4 dmProbeLobes[60];
uniform vec2 dmProbeWeather;
vec3 dmLocalReflection(vec3 globalRadiance,vec3 dir,float roughness,float envIntensity){
 int k=clamp(dmProbeSlot,0,9)*6;
 vec3 weights=dir*dir;
 vec4 x=dmProbeLobes[k+(dir.x<0.0?1:0)];
 vec4 y=dmProbeLobes[k+(dir.y<0.0?3:2)];
 vec4 z=dmProbeLobes[k+(dir.z<0.0?5:4)];
 float coverage=dot(weights,vec3(x.a,y.a,z.a));
 vec3 localRGB=(x.rgb*x.a*weights.x+y.rgb*y.a*weights.y+z.rgb*z.a*weights.z)/max(.001,coverage);
 // The bake contains scene-linear diffuse albedo and approximate visibility,
 // not a full radiance HDRI. Use bounded sky-relative brightness for energy.
 float skyEnergy=max(.04,dot(globalRadiance,vec3(.2126,.7152,.0722)));
 vec3 local=localRGB*(.65*skyEnergy+.45*dmProbeWeather.x*envIntensity);
 float strength=coverage*.58*dmProbeWeather.y*(1.0-.3*roughness);
 return mix(globalRadiance,local,strength);
}
`;
export function bindLocalReflection(material){
 if(!material?.isMeshStandardMaterial||bindings.has(material))return;
 const data={lobes:{value:new Float32Array(240)},weather:{value:new T.Vector2(1,1)}};
 bindings.set(material,data);const before=material.onBeforeCompile,priorKey=material.customProgramCacheKey();
 material.onBeforeCompile=function(s,r){
  before.call(this,s,r);
  s.uniforms.dmProbeLobes=data.lobes;s.uniforms.dmProbeWeather=data.weather;
  s.vertexShader='flat varying int dmProbeSlot;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_INSTANCING\ndmProbeSlot=gl_InstanceID;\n#else\ndmProbeSlot=0;\n#endif');
  s.fragmentShader=LOCAL_REFLECTION_GLSL+s.fragmentShader;
  const chunk=T.ShaderChunk.envmap_physical_pars_fragment.replace('return envMapColor.rgb * envMapIntensity;','return dmLocalReflection(envMapColor.rgb * envMapIntensity,reflectVec,roughness,envMapIntensity);');
  s.fragmentShader=s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',chunk);
 };
 material.customProgramCacheKey=()=>priorKey+'|dm-local-probe-v60';
 material.needsUpdate=true;
}
const scratch=new Float32Array(240);
export function syncLocalReflection(parts,cars,track,w){
 const field=reflectionField(track),weather=reflectionWeather(w);
 scratch.fill(0);
 for(let i=0;i<Math.min(cars.length,10);i++)sampleReflection(field,cars[i].progress,track?.n,scratch,i*24);
 for(const p of parts){for(const m of p.materials||[p.batch.material]){
  const b=bindings.get(m);if(b){b.lobes.value.set(scratch);b.weather.value.set(...weather);}
 }}
}
