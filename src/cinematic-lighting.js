// V37: weather-conditioned CC0 HDRI and biome-calibrated indirect sky fill.
// Never add a new light or screen pass. Static direct visibility only replaces
// missing mobile sunlight shadows; existing real shadow maps remain authoritative.
import * as T from 'three';
export const WORLD_LIGHTS=Object.freeze({
 sun:{sky:0xb5d8ff,ground:0x637743,hemisphere:.68,occlusion:.88,staticSun:.92,leaf:1.0},
 rain:{sky:0xb4c6e4,ground:0x455a4b,hemisphere:.75,occlusion:.94,staticSun:.40,leaf:.38},
 snow:{sky:0xcddfff,ground:0xb4c5cd,hemisphere:.74,occlusion:.88,staticSun:.62,leaf:.24},
 night:{sky:0x7294c8,ground:0x263341,hemisphere:.23,occlusion:.72,staticSun:0,leaf:0}
});
export const roadLightingControl={value:new T.Vector2(WORLD_LIGHTS.sun.staticSun,WORLD_LIGHTS.sun.occlusion)};
export const leafTransmission={value:WORLD_LIGHTS.sun.leaf};
// Authored ground pigments are a bounded diffuse-bounce approximation, not
// multi-bounce GI. Every palette preserves the same weather light energy.
// Shaded snow and night mostly retain the calibrated weather palette.
export const BIOME_BOUNCE=Object.freeze({
 cascade:{ground:0x637743,sky:0xb5d8ff,top:0x438cd0},vineyard:{ground:0xb9a662,sky:0xb8d5ff,top:0x468ed1},
 alpine:{ground:0xcdd7de,sky:0xc5def5,top:0x569bd7},neon:{ground:0x8b9499,sky:0xbbcfe8,top:0x405f96},
 rainforest:{ground:0x456143,sky:0xc0dae4,top:0x368eaa},canyon:{ground:0xc48c5a,sky:0xdcc7b1,top:0x4f98dc},
 docks:{ground:0x7f928d,sky:0xb2ceec,top:0x498cbb},zen:{ground:0x949f6c,sky:0xd5d9f5,top:0x6994ce},
 autumn:{ground:0xc39556,sky:0xd3d6f3,top:0x588fc7},island:{ground:0x86aa77,sky:0xa4e2ff,top:0x35a7dd}
});
const bounceWeight={sun:.31,rain:.24,snow:.12,night:.08};
const skyWeight={sun:.105,rain:.075,snow:.06,night:.04};
export function weatherLightProfile(weather,biome=null){
 const w=Object.hasOwn(WORLD_LIGHTS,weather)?weather:'sun',base=WORLD_LIGHTS[w],palette=BIOME_BOUNCE[biome];
 if(!palette||biome==='cascade')return base;
 const ground=new T.Color(base.ground).lerp(new T.Color(palette.ground),bounceWeight[w]);
 const sky=new T.Color(base.sky).lerp(new T.Color(palette.sky),skyWeight[w]);
 return {...base,ground:ground.getHex(),sky:sky.getHex()};
}
export function proceduralSkyTint(color,weather,biome){
 const palette=BIOME_BOUNCE[biome];
 if(!palette||biome==='cascade')return color;
 const w=Object.hasOwn(WORLD_LIGHTS,weather)?weather:'sun';
 return new T.Color(color).lerp(new T.Color(palette.top),skyWeight[w]).getHex();
}
export const WEATHER_ENVIRONMENT=Object.freeze({
 sun:{file:'meadow_2_2k.hdr',weight:6.0,intensity:.47,background:.89,blur:.012,legacy:.47},
 rain:{file:'meadow-weather-v37-rain.hdr',weight:.31,intensity:.80,background:.82,blur:.055,legacy:.55},
 snow:{file:'meadow-weather-v37-snow.hdr',weight:.31,intensity:.74,background:.85,blur:.024,legacy:.47},
 night:{file:'meadow-weather-v37-night.hdr',weight:.28,intensity:.95,background:.80,blur:.012,legacy:.14}
});
// Offline weather maps are aligned to the scene light. Original Meadow sun
// is 168/512 turns off-axis; rotate only generated worlds, preserving
// Cascade's approved backdrop and local baked corner reflection probe.
export const MEADOW_SUN_YAW=-2.061670178918302;
export async function loadWeatherEnvironments(loader,basePath,onProgress=()=>{}){
 const progress={},weights=Object.entries(WEATHER_ENVIRONMENT),total=weights.reduce((n,[,v])=>n+v.weight,0);
 const report=(w,f)=>{progress[w]=Math.max(progress[w]||0,Math.max(0,Math.min(1,f)));onProgress(weights.reduce((n,[k,v])=>n+v.weight*(progress[k]||0),0)/total);};
 const rows=await Promise.all(weights.map(async ([weather,def])=>{
  try{const texture=await loader.loadAsync(basePath+def.file,e=>{if(e?.total)report(weather,e.loaded/e.total);});
   texture.mapping=T.EquirectangularReflectionMapping;return [weather,texture];
  }catch(error){if(weather==='sun')throw error;return [weather,null];}
  finally{report(weather,1);}
 }));
 return Object.fromEntries(rows);
}
export function applyWeatherEnvironment(scene,weather,environments,{biome=null,proceduralSky=false}={}){
 if(!scene||!environments?.sun)return null;
 const w=Object.hasOwn(WEATHER_ENVIRONMENT,weather)?weather:'sun',profile=WEATHER_ENVIRONMENT[w],map=environments[w],effective=map||environments.sun;
 scene.environment=effective;
 scene.environmentIntensity=map?profile.intensity:profile.legacy;
 const rotation=effective===environments.sun&&biome&&biome!=='cascade'?MEADOW_SUN_YAW:0;
 scene.environmentRotation.set(0,rotation,0);scene.backgroundRotation.set(0,rotation,0);
 scene.background=proceduralSky?null:((map||w!=='night')?effective:new T.Color(0x0b1a33));
 scene.backgroundIntensity=map?profile.background:w==='night'?.35:w==='rain'?.53:w==='snow'?.73:.89;
 scene.backgroundBlurriness=profile.blur;
 return {weather:w,mapAvailable:!!map,intensity:scene.environmentIntensity,rotation};
}
export function applyWorldLighting(scene,weather,withDynamicShadow,biome=null){
 const look=weatherLightProfile(weather,biome),ambient=scene?.getObjectByName?.('Ambient sky');
 if(ambient){ambient.color.setHex(look.sky);ambient.groundColor.setHex(look.ground);ambient.intensity=look.hemisphere;}
 // x: baked direct shadow amount, only without enabled real shadow maps.
 // y: non-directional static ambient occlusion. Night keeps all headlights.
 roadLightingControl.value.set(withDynamicShadow?0:look.staticSun,look.occlusion);
 leafTransmission.value=look.leaf;
}
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function roadContactAmount(lateral,halfWidth){return smooth(halfWidth-1.15,halfWidth-.42,Math.abs(lateral));}
export function roadLightFactors(sky,sun,edge,direct,ao){
 const ambient=(1-(1-sky)*ao)*(1-.11*edge),solar=1-(1-sun)*direct;
 return [ambient,solar,1-(1-ambient)*.36];
}
export const ROAD_LIGHT_GLSL=`
vec3 dmRoadLightFactors(vec2 field,float edge,vec2 control){
 float ambient=mix(1.,field.r,control.y)*(1.-.11*edge);
 float sunlight=mix(1.,field.g,control.x);
 return vec3(ambient,sunlight,mix(1.,ambient,.36));
}
`;
export const LEAF_TRANS_GLSL=`
// Backlit broadleaf transmission is driven by the existing directional sun.
float dmLeafBacklight(vec3 L,vec3 V,vec3 N,float daylight){
 return daylight*(.025+.15*pow(max(0.,dot(-L,V)),4.)*(.38+.62*max(0.,dot(N,-L))));
}
`;
