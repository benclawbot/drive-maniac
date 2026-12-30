// V24: material-grounded indirect light and weather-calibrated sky fill.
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
export function applyWorldLighting(scene,weather,withDynamicShadow){
 const look=WORLD_LIGHTS[weather]||WORLD_LIGHTS.sun,ambient=scene?.getObjectByName?.('Ambient sky');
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
