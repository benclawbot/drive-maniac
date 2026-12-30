// Weather-colored atmospheric depth, no volumetric volume or screen pass.
// Applied after the existing material's shade/visibility code and before no
// depth changes: a cutaway remains a cutaway and the car stays opaque.
import * as T from 'three';
export const AIR_LOOKS=Object.freeze({
 sun:{color:0xa1c6df,density:.0075},
 rain:{color:0x879fb6,density:.0155},
 snow:{color:0xc4dae9,density:.0145},
 night:{color:0x263b60,density:.012}
});
export const AIR_CLEAR_DISTANCE=43;
const smooth=(a,b,x)=>{let t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export function airAmount(depth,worldY,cameraY,density){
 const band=Math.max(0,depth-AIR_CLEAR_DISTANCE);
 const relief=.26+.74*2**(-Math.max(0,(worldY+cameraY)*.5)*.055);
 const overview=1-.66*smooth(62,140,cameraY);
 return Math.min(.94,(1-2**(-band*density*relief*1.442695))*smooth(43,51,depth)*overview);
}
// Equivalent optical-depth approximation for the exact rendered surface.
// Use existing camera-space depth and one height interpolator. No new texture,
// light, geometry, depth pass or alpha changes.
export const AIR_GLSL=`
float dmAirAmount(float depth,float worldY,float cameraY,float density){
 if(depth<=43.)return 0.;
 float band=depth-43.;
 float relief=.26+.74*exp2(-max(0.,(worldY+cameraY)*.5)*.055);
 float overview=1.-.66*smoothstep(62.,140.,cameraY);
 return min(.94,(1.-exp2(-band*density*relief*1.442695))*smoothstep(43.,51.,depth)*overview);
}
`;
const VARY='\n#ifdef USE_FOG\nvarying float dmAirWorldY;\n#endif\n';
export function installAtmosphere(material){
 if(!material||material.userData?.dmAtmosphere||material.fog===false||material.isShaderMaterial||!material.isMaterial)return false;
 const old=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.userData.dmAtmosphere=true;
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  if(!shader.vertexShader.includes('#include <fog_vertex>')||!shader.fragmentShader.includes('#include <fog_fragment>'))return;
  shader.vertexShader=VARY+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
   #ifdef USE_FOG
   dmAirWorldY=cameraPosition.y+dot(viewMatrix[1].xyz,mvPosition.xyz);
   #endif`);
  shader.fragmentShader=VARY+AIR_GLSL+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`#ifdef USE_FOG
   float dmAirMix=dmAirAmount(vFogDepth,dmAirWorldY,cameraPosition.y,fogDensity);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,dmAirMix);
   #endif`);
 };
 material.customProgramCacheKey=()=>key+'|dm-air-height-v1';material.needsUpdate=true;return true;
}
export function addAtmosphere(scene){
 // Three supplies the correct fogColor encoding for HDR and display targets.
 scene.fog=new T.FogExp2(AIR_LOOKS.sun.color,AIR_LOOKS.sun.density);
 scene.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])installAtmosphere(m);});
}
export function setAtmosphere(scene,weather){
 const a=AIR_LOOKS[weather]||AIR_LOOKS.sun;if(!scene?.fog)return;
 scene.fog.color.setHex(a.color);scene.fog.density=a.density;
}
