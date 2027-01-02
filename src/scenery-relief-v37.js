// Compact offline-derived surface relief: no runtime image decoding/height
// generation. RG is a GL-oriented tangent normal, B is multiscale noise and A
// is roughness. Never used on drivable road geometry.
export const RELIEF_HELPERS_GLSL=`
vec3 dmReliefWorld(vec2 rg, vec3 axis){
 vec2 v=(rg*2.-1.);
 return axis.x>.5?vec3(0.,v.y,v.x):axis.y>.5?vec3(v.x,0.,v.y):vec3(v.x,v.y,0.);
}
vec3 dmReliefApply(vec3 base,vec3 worldBump,float strength){
 vec3 v=(viewMatrix*vec4(worldBump,0.)).xyz;
 v-=base*dot(v,base);
 return normalize(base+v*strength);
}
vec3 dmReliefAxis(vec3 w){
 return w.x>w.y&&w.x>w.z?vec3(1.,0.,0.):w.y>w.z?vec3(0.,1.,0.):vec3(0.,0.,1.);
}
vec2 dmReliefUV(vec3 wp,vec3 axis,float scale){
 return (axis.x>.5?wp.zy:axis.y>.5?wp.xz:wp.xy)*scale;
}
`;
export const reliefAvailable=t=>!!(t?.rockRelief&&t?.grassRelief&&t?.sandRelief);
export function bindRelief(shader,t,{biome=false}={}){
 shader.uniforms.dmReliefRock={value:t.rockRelief};
 shader.uniforms.dmReliefBase={value:biome?(t.biomeBaseRelief||t.grassRelief):t.grassRelief};
 shader.uniforms.dmReliefAccent={value:biome?(t.biomeAccentRelief||t.sandRelief):t.sandRelief};
 shader.fragmentShader='uniform sampler2D dmReliefRock,dmReliefBase,dmReliefAccent;\n'+RELIEF_HELPERS_GLSL+'\n'+shader.fragmentShader;
}
export function reliefForTexture(tex,t){
 if(!tex||!t)return null;
 for(const key of ['rock','grass','sand','biomeBase','biomeAccent','plaster','roof','pavers'])if(t[key]===tex&&t[key+'Relief'])return t[key+'Relief'];
 return null;
}
// Legacy world prop batches and off-track paving. Keep existing color and
// material logic, add one packed detail sample and world-aligned bump.
export function installSceneryRelief(material,t,{scale=.47,strength=.55,pack:override=null}={}){
 const pack=override||reliefForTexture(material?.map,t);if(!pack||material.normalMap||(!material.isMeshStandardMaterial&&!material.isMeshPhysicalMaterial))return false;
 const old=material.onBeforeCompile,oldKey=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  // Architecture V63 expands roughness/metalness chunks. Never introduce
  // a normal reference unless this same insertion declares the relief sample.
  // Other custom materials with missing standard anchors get a safe no-op.
  if(!shader.vertexShader.includes('#include <begin_vertex>')||
     !shader.fragmentShader.includes('#include <normal_fragment_maps>')||
     (!shader.fragmentShader.includes('#include <roughnessmap_fragment>')&&!/float\s+roughnessFactor\s*=/.test(shader.fragmentShader)))return;
  shader.uniforms.dmPropRelief={value:pack};
  shader.vertexShader='varying vec3 dmReliefPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  vec4 dmReliefP=vec4(position,1.);
  #ifdef USE_INSTANCING
   dmReliefP=instanceMatrix*dmReliefP;
  #endif
  dmReliefPos=(modelMatrix*dmReliefP).xyz;`);
  shader.fragmentShader='varying vec3 dmReliefPos;uniform sampler2D dmPropRelief;\n'+RELIEF_HELPERS_GLSL+'\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 dmReliefGeo=normalize(cross(dFdx(dmReliefPos),dFdy(dmReliefPos)));
   vec3 dmReliefAxisP=dmReliefAxis(abs(dmReliefGeo));
   vec4 dmReliefSample=texture2D(dmPropRelief,dmReliefUV(dmReliefPos,dmReliefAxisP,${scale.toFixed(3)}));
   diffuseColor.rgb*=.88+.24*dmReliefSample.b;
   roughnessFactor=clamp(mix(roughnessFactor,dmReliefSample.a,.52),.24,.99);
   normal=dmReliefApply(normal,dmReliefWorld(dmReliefSample.rg,dmReliefAxisP),${strength.toFixed(3)});`);
 };
 material.customProgramCacheKey=()=>oldKey+'-baked-surface-relief-v66-safe-'+scale+'-'+strength;material.needsUpdate=true;return true;
}
