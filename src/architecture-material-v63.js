// V63: actual matched albedo, GL tangent normal and AO/roughness/metalness
// maps with a shared, world-metre UV transform. Existing authored colour is
// a paint pigment; not a substitute for surface texture.
import {installArchitectureFinish as installWindows} from './architecture-material-v62.js';
import {installSceneryRelief} from './scenery-relief-v37.js';
const windows=new Set(['officeWindow','officeWindowDark','lobbyGlass','window']);
export const ARCH_PBR=Object.freeze({
 tower:{scan:'plaster',repeat:[2,2],normal:.30,metal:0,rough:.80},
 towerBrick:{scan:'brick',repeat:[1.90,1.50],normal:.64,metal:0,rough:.87},
 towerConcrete:{scan:'brickAlt',repeat:[1.60,1.60],normal:.55,metal:0,rough:.82},
 towerMetal:{scan:'metal',repeat:[1.65,2.35],normal:.42,metal:.55,rough:.53},
 plaster:{scan:'plaster',repeat:[2,2],normal:.35,metal:0,rough:.85},
 pagodaPlaster:{scan:'plaster',repeat:[2,2],normal:.30,metal:0,rough:.85},
 villageAnnex:{scan:'plaster',repeat:[2,2],normal:.35,metal:0,rough:.85},
 towerTrim:{scan:'plaster',repeat:[1.8,1.8],normal:.14,metal:0,rough:.73},
 urbanRoof:{scan:'pavers',repeat:[1.65,1.65],normal:.48,metal:0,rough:.88},
 urbanParapet:{scan:'plaster',repeat:[1.8,1.8],normal:.28,metal:0,rough:.83},
 urbanMetal:{scan:'metal',repeat:[1.65,2.35],normal:.24,metal:.58,rough:.47},
 urbanService:{scan:'metal',repeat:[1.65,2.35],normal:.42,metal:.55,rough:.55},
 warehouse:{scan:'metal',repeat:[1.65,2.35],normal:.44,metal:.58,rough:.58},
 warehouseDoor:{scan:'metal',repeat:[1.65,2.35],normal:.34,metal:.60,rough:.50},
 warehouseDoorTrim:{scan:'metal',repeat:[1.65,2.35],normal:.12,metal:.45,rough:.51},
 warehouseRoof:{scan:'metal',repeat:[1.65,2.35],normal:.48,metal:.55,rough:.57},
 slate:{scan:'roof',repeat:[1.70,1.70],normal:.58,metal:0,rough:.82},
 pagodaRoof:{scan:'roof',repeat:[1.70,1.70],normal:.46,metal:0,rough:.76},
 gardenPavilion:{scan:'roof',repeat:[1.70,1.70],normal:.46,metal:0,rough:.76},
 wood:{scan:'wood',repeat:[2.80,1.80],normal:.34,metal:0,rough:.79},
 shutter:{scan:'wood',repeat:[2.80,1.80],normal:.29,metal:0,rough:.78},
 pagodaRed:{scan:'wood',repeat:[2.80,1.80],normal:.28,metal:0,rough:.76},
 shelter:{scan:'wood',repeat:[2.80,1.80],normal:.40,metal:0,rough:.82},
 metal:{scan:'metal',repeat:[1.65,2.35],normal:.08,metal:.38,rough:.45},
 container:{scan:'metal',repeat:[1.65,2.35],normal:.33,metal:.40,rough:.60},
 containerRib:{scan:'metal',repeat:[1.65,2.35],normal:.13,metal:.35,rough:.58},
 silo:{scan:'metal',repeat:[1.65,2.35],normal:.38,metal:.51,rough:.57},
 siloRoof:{scan:'metal',repeat:[1.65,2.35],normal:.31,metal:.42,rough:.56},

});
export const ARCH_PBR_GLSL=`
float dmArchLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float dmArchHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 dmArchProject(vec3 p,vec3 n){
 vec3 a=abs(n);
 return a.y>max(a.x,a.z)?p.xz:a.x>a.z?p.zy:p.xy;
}
vec3 dmArchPigment(vec3 pigment,vec3 texel,float seed,vec2 metres,float localY,float top,float stain){
 float l=dmArchLuma(texel);
 // Retain colour separation. Scan luminance modulates actual surface colour;
 // a narrow range of the source chroma avoids applying a second paint layer.
 vec3 chroma=clamp(texel/max(.045,l),vec3(.45),vec3(1.85));
 float grain=clamp(.60+l*1.56,.56,1.36);
 float broad=.5+.5*sin(metres.x*.73+seed*9.+sin(metres.y*.39)*1.2);
 float streak=pow(.5+.5*sin(metres.x*8.7+seed*14.+sin(metres.x*3.3)),5.)*(.20+.80*broad);
 float base=(1.-smoothstep(-.5,-.22,localY))*(.12+.12*broad);
 float drip=smoothstep(.28,.50,localY)*(.05+.12*streak);
 float dirt=(base+drip+.10*streak)*(1.-top)*stain;
 return pigment*grain*mix(vec3(1.),chroma,.18)*(1.-dirt)*(.94+.11*broad);
}
`;
export function architecturePBR(material,key,textures,night={value:0}){
 if(windows.has(key))return installWindows(material,key,textures,night);
 const a=ARCH_PBR[key];if(!a)return false;
 const t=textures||{},map=t[a.scan]||t.plaster||t.rock||material.map||null;
 material.map=map;material.normalMap=t[a.scan+'Normal']||null;material.roughnessMap=t[a.scan+'Arm']||null;
 material.normalScale?.set(a.normal,a.normal);material.roughness=a.rough;material.metalness=a.metal;
 material.emissive?.setHex(0);material.emissiveIntensity=0;
 material.userData.architectureFinish=key;
 material.userData.pbrScan=a.scan;material.userData.pbrRepeatMetres=a.repeat.slice();
 const old=material.onBeforeCompile,prior=material.customProgramCacheKey();
 material.onBeforeCompile=function(s,r){
  old.call(this,s,r);
  s.vertexShader='varying vec3 dmArchPbrWorld,dmArchPbrLocal;varying vec2 dmArchPbrOrigin;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec4 dmAP=vec4(position,1.),dmAC=vec4(0.,0.,0.,1.);
 #ifdef USE_INSTANCING
 dmAP=instanceMatrix*dmAP;dmAC=instanceMatrix*dmAC;
 #endif
 dmArchPbrWorld=(modelMatrix*dmAP).xyz;dmArchPbrOrigin=(modelMatrix*dmAC).xz;dmArchPbrLocal=position;`);
  s.fragmentShader='varying vec3 dmArchPbrWorld,dmArchPbrLocal;varying vec2 dmArchPbrOrigin;\n'+ARCH_PBR_GLSL+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
 vec3 dmArchPbrN=normalize(cross(dFdx(dmArchPbrWorld),dFdy(dmArchPbrWorld)));
 vec2 dmArchMetres=dmArchProject(dmArchPbrWorld,dmArchPbrN);
 vec2 dmArchPbrUV=dmArchMetres/vec2(${a.repeat.map(v=>v.toFixed(3)).join(',')});
 float dmArchSeed=dmArchHash(floor(dmArchPbrOrigin*.71));
 // All three channels use exactly this same orientation, scale and offset.
 dmArchPbrUV+=vec2(dmArchSeed,dmArchSeed*.3819);
 #ifdef USE_MAP
 vec3 dmArchAlbedo=texture2D(map,dmArchPbrUV).rgb;
 diffuseColor.rgb=dmArchPigment(diffuseColor.rgb,dmArchAlbedo,dmArchSeed,dmArchMetres,dmArchPbrLocal.y,step(.62,abs(dmArchPbrN.y)),${a.metal>.2?'.48':'1.'});
 #endif`).replace('#include <roughnessmap_fragment>',`
 float roughnessFactor=roughness;
 #ifdef USE_ROUGHNESSMAP
 vec3 dmArchArm=texture2D(roughnessMap,dmArchPbrUV).rgb;
 roughnessFactor=clamp(mix(roughness,dmArchArm.g,.85),.20,.98);
 diffuseColor.rgb*=mix(1.,dmArchArm.r,.48);
 #endif`).replace('#include <metalnessmap_fragment>',`
 float metalnessFactor=metalness;
 #ifdef USE_ROUGHNESSMAP
 metalnessFactor*=dmArchArm.b;
 #endif`).replace('#include <normal_fragment_maps>',`
 #ifdef USE_NORMALMAP_TANGENTSPACE
 vec3 dmArchNormal=texture2D(normalMap,dmArchPbrUV).xyz*2.-1.;
 dmArchNormal.xy*=normalScale;
 normal=normalize(getTangentFrame(-vViewPosition,normal,dmArchPbrUV)*dmArchNormal);
 #else
 #include <normal_fragment_maps>
 #endif`);
 };
 material.customProgramCacheKey=()=>prior+'-architecture-v63-'+key+'-'+Boolean(material.normalMap)+'-'+Boolean(material.roughnessMap);
 if(!material.normalMap)installSceneryRelief(material,t,{scale:1/a.repeat[0],strength:a.normal});
 material.needsUpdate=true;return true;
}
