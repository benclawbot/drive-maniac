// Measured CC0 PBR microfinish on uncovered race infrastructure.
// World metres, world-aligned projection, one packed mipmapped sampler, no pass.
// Does not touch road/terrain/foliage/architecture or already textured materials.
import * as T from 'three';
import {assetURL} from './asset-revisions.js';
export const FINISH_PROFILES=Object.freeze({
 kerb:{pack:'aggregate',tileMetres:1.2,normal:.24,albedo:.27,roughness:.18},
 concrete:{pack:'aggregate',tileMetres:2.2,normal:.46,albedo:.46,roughness:.36},
 metal:{pack:'metal',tileMetres:1.0,normal:.31,albedo:.27,roughness:.28},
 wood:{pack:'wood',tileMetres:2.0,normal:.38,albedo:.54,roughness:.38},
 rubber:{pack:'aggregate',tileMetres:.84,normal:.25,albedo:.26,roughness:.20},
});
export async function loadRaceSurfaceFinishes(renderer,{includeWood=false,loader=new T.TextureLoader()}={}){
 const a=await Promise.all((includeWood?['aggregate','metal','wood']:['aggregate','metal']).map(async k=>{
  const t=await loader.loadAsync(assetURL('./assets/pbr/race-finish-v63/'+k+'.png')).catch(()=>null);
  if(t){t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;}
  return [k,t];
 }));return Object.fromEntries(a);
}
export function raceSurfaceKind(material,{gantry=false}={}){
 if(!material?.isMeshStandardMaterial||material.normalMap||material.userData?.racePbrFinish)return null;
 const n=(material.name||'').toLowerCase();
 // Deliberately exclude road, architecture, terrain, cars and painted signage.
 if(/curb (ivory|red)/.test(n)&&material.userData?.mouldedKerb)return 'kerb';
 if(/cast grey slab.*(?:concrete|weathered)|concrete bridge piers/.test(n))return 'concrete';
 if(/cast grey slab steel|rail polished steel|galvanized fence|train undercarriage|railcar.*enamel/.test(n)&&!material.map)return 'metal';
 if(/sleepers distressed wood/.test(n)&&!material.map)return 'wood';
 if(/rounded graphite impact barrier|textured tread and bead rubber/.test(n)&&!material.map)return 'rubber';
 if(gantry&&!material.map&&!material.vertexColors){
  if(material.metalness>.25)return 'metal';
  if(material.color?.r>.5&&material.roughness>.6)return 'concrete';
 }
 return null;
}
export const RACE_FINISH_GLSL=`
vec3 dmRacePbrAxis(vec3 n){
 vec3 w=abs(n);return w.x>w.y&&w.x>w.z?vec3(1.,0.,0.):w.y>w.z?vec3(0.,1.,0.):vec3(0.,0.,1.);
}
vec2 dmRacePbrUV(vec3 p,vec3 a,float invMetres){
 return (a.x>.5?p.zy:a.y>.5?p.xz:p.xy)*invMetres;
}
vec3 dmRacePbrBump(vec2 xy,vec3 a,vec3 geoNormal){
 vec2 v=xy*2.-1.;
 vec3 w=a.x>.5?vec3(0.,v.y,v.x):a.y>.5?vec3(v.x,0.,v.y):vec3(v.x,v.y,0.);
 w-=geoNormal*dot(w,geoNormal);return w;
}
`;
export function installRaceSurfaceFinish(material,scans,kind){
 const p=FINISH_PROFILES[kind],pack=scans?.[p?.pack];if(!p||!pack||material.userData.racePbrFinish)return false;
 const old=material.onBeforeCompile,key=material.customProgramCacheKey();
 // Replace the generated slab's coarse cliff-stone diffuse only. It was
 // mapped once per pier instead of metric scale and is not concrete.
 if(kind==='concrete'&&/engineered concrete bridge/.test(material.name))material.map=null;
 material.userData.racePbrFinish=kind;
 material.userData.racePbrMetres=p.tileMetres;
 material.onBeforeCompile=function(s,r){
  old.call(this,s,r);s.uniforms.dmRacePbrScan={value:pack};
  s.vertexShader='varying vec3 dmRacePbrPos;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  vec4 dmRacePbrVertex=vec4(position,1.);
  #ifdef USE_INSTANCING
  dmRacePbrVertex=instanceMatrix*dmRacePbrVertex;
  #endif
  dmRacePbrPos=(modelMatrix*dmRacePbrVertex).xyz;`);
  s.fragmentShader='varying vec3 dmRacePbrPos;uniform sampler2D dmRacePbrScan;\n'+RACE_FINISH_GLSL+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   vec3 dmRPGeo=normalize(cross(dFdx(dmRacePbrPos),dFdy(dmRacePbrPos)));
   vec3 dmRPAxis=dmRacePbrAxis(dmRPGeo);
   vec4 dmRP=texture2D(dmRacePbrScan,dmRacePbrUV(dmRacePbrPos,dmRPAxis,${(1/p.tileMetres).toFixed(6)}));
   diffuseColor.rgb*=1.+(dmRP.b-.5)*${p.albedo.toFixed(3)};
   roughnessFactor=clamp(roughnessFactor+(dmRP.a-.5)*${p.roughness.toFixed(3)},.12,.99);`);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 dmRPB=(viewMatrix*vec4(dmRacePbrBump(dmRP.rg,dmRPAxis,dmRPGeo),0.)).xyz;
   dmRPB-=normal*dot(dmRPB,normal);
   normal=normalize(normal+dmRPB*${p.normal.toFixed(3)});`);
 };
 material.customProgramCacheKey=()=>key+'-race-surface-pbr-v63-'+kind;
 material.needsUpdate=true;return true;
}
export function applyRaceSceneFinishes(scene,scans,gantry=null){
 const done=new Set(),counts={};
 const visit=(o,isGantry)=>{if(!o.isMesh||!o.visible)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
  if(done.has(m))continue;
  const k=raceSurfaceKind(m,{gantry:isGantry});
  if(k&&installRaceSurfaceFinish(m,scans,k)){done.add(m);counts[k]=(counts[k]||0)+1;}
 }};
 if(gantry)gantry.traverse(o=>visit(o,true));scene.traverse(o=>visit(o,false));return counts;
}
