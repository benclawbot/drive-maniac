// Coastal water: depth-tinted shallows, rolling surf, procedural swell normals
// (no tiling grid) and sun or moon glitter that feeds the bloom pass.
import * as T from 'three';
export const OCEAN_LOOKS=Object.freeze({
 sun:{shallows:0x35d6bf,deep:0x06406b,glitter:0xfff0c4,strength:1.5,foam:0xdff6ee},
 rain:{shallows:0x2f7674,deep:0x0a2336,glitter:0xc7dcf2,strength:.3,foam:0xc2d6da},
 snow:{shallows:0x72bfc6,deep:0x17456a,glitter:0xf2f7ff,strength:1.3,foam:0xf4fbff},
 night:{shallows:0x0c4658,deep:0x020d1f,glitter:0xa9c8ff,strength:3.2,foam:0x5b7d92}
});
export function createOceanMaterial(time){
 const uniforms={natureTime:time,oceanShallow:{value:new T.Color()},oceanDeep:{value:new T.Color()},oceanFoam:{value:new T.Color()},oceanGlitter:{value:new T.Color()},oceanStrength:{value:1},oceanSun:{value:new T.Vector3(-.68,.55,.48).normalize()}};
 const m=new T.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.38,metalness:0,clearcoat:.18,clearcoatRoughness:.30,envMapIntensity:.6,specularIntensity:.45,transparent:true,depthWrite:false,side:T.FrontSide});
 m.name='Living coastal water';
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uniforms);
  s.vertexShader='uniform float natureTime; varying vec3 coastWorld;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 float shore=min(1.0,color.r*5.0);transformed.y+=shore*(.045*sin(position.x*.65+position.z*.42-natureTime*1.45)+.020*sin(position.x*-.49+position.z*1.3-natureTime*2.3));coastWorld=(modelMatrix*vec4(transformed,1.0)).xyz;`);
  s.fragmentShader=`uniform float natureTime,oceanStrength; uniform vec3 oceanShallow,oceanDeep,oceanFoam,oceanGlitter,oceanSun; varying vec3 coastWorld;
 float seaHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float seaNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(seaHash(i),seaHash(i+vec2(1,0)),f.x),mix(seaHash(i+vec2(0,1)),seaHash(i+1.),f.x),f.y);}
 float seaHeight(vec2 p){float t=natureTime;return seaNoise(p*.16+vec2(t*.11,t*.07))*1.25+seaNoise(mat2(.8,.6,-.6,.8)*p*.47-vec2(t*.22,-t*.13))*.46+seaNoise(mat2(.28,-.96,.96,.28)*p*1.31+vec2(-t*.41,t*.33))*.13;}
`+s.fragmentShader
  .replace('#include <color_fragment>',`
 float wobble=seaNoise(coastWorld.xz*.11)*.6+seaNoise(coastWorld.xz*.37)*.4-.5;
 float depth=clamp(vColor.r+wobble*.20*smoothstep(.02,.3,vColor.r),0.0,1.0);
 // Round off the square bathymetry export into an organic reef edge.
 depth=max(depth,smoothstep(.84,1.14,length((coastWorld.xz-vec2(-2.0,0.0))/vec2(73.0,56.0))+wobble*.22));
 vec3 sea=mix(oceanShallow,oceanDeep,smoothstep(.04,.86,depth));
 sea*=.90+.20*seaNoise(coastWorld.xz*.045+natureTime*.02);
 float surf=sin(depth*44.0-natureTime*1.7+seaNoise(coastWorld.xz*.23)*5.0);
 float foam=(1.0-smoothstep(.03,.24,depth))*smoothstep(.55,.96,surf);
 foam=max(foam,1.0-smoothstep(.0,.055,depth));
 foam*=smoothstep(.22,.75,seaNoise(coastWorld.xz*1.9+natureTime*.35)+.18);
 diffuseColor.rgb=mix(sea,oceanFoam,foam*.9);
 diffuseColor.a=mix(.52,.98,smoothstep(.035,.60,depth));diffuseColor.a=max(diffuseColor.a,foam*.92);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 {float e=.22;float h=seaHeight(coastWorld.xz),hx=seaHeight(coastWorld.xz+vec2(e,0.)),hz=seaHeight(coastWorld.xz+vec2(0.,e));
 float fade=1.0-smoothstep(.25,1.6,length(fwidth(coastWorld.xz)));
 vec3 wn=normalize(vec3((h-hx)/e*.85*fade,1.0,(h-hz)/e*.85*fade));
 normal=normalize((viewMatrix*vec4(wn,0.0)).xyz);
 vec3 eye=normalize(cameraPosition-coastWorld);float spec=max(0.0,dot(reflect(-oceanSun,wn),eye));
 float spark=smoothstep(.62,.95,seaNoise(coastWorld.xz*3.1+vec2(natureTime*.9,-natureTime*.7)));
 totalEmissiveRadiance+=oceanGlitter*oceanStrength*(pow(spec,90.0)*(.35+spark*1.6)+pow(spec,14.0)*.012)*fade;}`)
  .replace('#include <emissivemap_fragment>','');
  // three.js declares the emissive accumulator before the normal chunks.
 };
 m.customProgramCacheKey=()=>'coastal-swell-v3';
 m.userData.setWeather=w=>{const look=OCEAN_LOOKS[w]||OCEAN_LOOKS.sun;uniforms.oceanShallow.value.setHex(look.shallows);uniforms.oceanDeep.value.setHex(look.deep);uniforms.oceanFoam.value.setHex(look.foam);uniforms.oceanGlitter.value.setHex(look.glitter);uniforms.oceanStrength.value=look.strength;};
 m.userData.setWeather('sun');
 return m;
}
