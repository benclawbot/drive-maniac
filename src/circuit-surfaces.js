// A sector is a real continuous road surface, not a race hazard painted on
// a side lane. Built-in dirt sectors occupy hundreds of metres of full road
// width. The matching station field drives rendering, tyres, audio, and dust.
import * as T from 'three';
import {feedbackSurface,contactMix} from './race-feedback.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
const mod=(x,n)=>((x%n)+n)%n;
const SECTORS=Object.freeze({
 vineyard:[[.25,.47],[.60,.83]],
 rainforest:[[.28,.50],[.70,.90]],
 autumn:[[.25,.43],[.56,.85]],
 island:[[.30,.49],[.67,.84]]
});
const SOIL_TINT={
 vineyard:[.78,.64,.44],rainforest:[.62,.43,.29],
 autumn:[.72,.53,.35],island:[.96,.90,.76],
 default:[.78,.66,.48]
};
const DUST_TINT={
 vineyard:[.69,.50,.29],rainforest:[.57,.36,.22],
 autumn:[.68,.44,.25],island:[.79,.68,.43],
 canyon:[.67,.38,.23],default:[.65,.49,.32]
};
/** Full gravel already has a global grip multiplier and a separate mesh
 * material; do not double multiply or duplicate its whole-road sectors. */
export function planCircuitSurfaces(track,spec={}){
 if(!track||track.gravel||spec.gravel||track.length<100||track.stuntGap!==false)return [];
 const ranges=SECTORS[spec.id??track.id]||(spec.surface==='mixed'||track.surface==='mixed'?SECTORS.vineyard:null);
 if(!ranges)return [];
 const n=track.n;
 if(!Number.isInteger(n)||n<32)return [];
 const metres=track.length/n;
 return ranges.map(([a,b])=>({start:Math.round(a*n),end:Math.round(b*n),kind:'dirt',fadeMetres:Math.min(7,track.length*(b-a)/5)})).filter(z=>(z.end-z.start)*metres>12);
}
const fallbackSectors=new WeakMap();
function sectorsFor(track){
 if(!track)return [];if(Array.isArray(track.surfaceSectors))return track.surfaceSectors;
 let sectors=fallbackSectors.get(track);if(!sectors){sectors=planCircuitSurfaces(track,{id:track.id,surface:track.surface});fallbackSectors.set(track,sectors);}return sectors;
}
/** Continuous exact station-lateral invariant field; zero at the edges,
 * smoothstep shoulders and one over the substantial unpaved core. */
export function dirtAt(track,progress){
 if(!track)return 0;
 if(track.gravel)return 1;
 if(!Number.isFinite(progress)||!track.n||!track.length)return 0;
 const p=mod(progress,track.n),m=track.length/track.n;
 let amount=0;
 for(const z of sectorsFor(track)){
  if(p<=z.start||p>=z.end)continue;
  amount=Math.max(amount,smooth(Math.min(p-z.start,z.end-p)*m/z.fadeMetres));
 }
 return amount;
}
/** Each 2.04 m wheelbase contact advances along the route tangent. Tilting
 * sideways in a drift puts the left/right wheels at different stations.
 * Same field everywhere on road; no fake one-wheel velocity intervention. */
export function wheelDirtAt(track,car,longitudinal=0,lateral=0){
 if(!track||!car)return 0;
 if(track.gravel)return 1;
 if(!track.n||!track.length||!Number.isFinite(car.progress))return 0;
 const r=Number.isFinite(car.roadYaw)?car.roadYaw:car.yaw,d=Number.isFinite(car.yaw)&&Number.isFinite(r)?car.yaw-r:0;
 return dirtAt(track,car.progress+(longitudinal*Math.cos(d)-lateral*Math.sin(d))*track.n/track.length);
}
export function contactDirtBlend(track,car){
 if(!track||!car)return 0;
 if(track.gravel)return 1;
 if(!sectorsFor(track).length)return 0;
 return (wheelDirtAt(track,car,1.02,-.70)+wheelDirtAt(track,car,1.02,.70)+wheelDirtAt(track,car,-1.02,-.70)+wheelDirtAt(track,car,-1.02,.70))/4;
}
export const isDirtContact=(track,car)=>contactDirtBlend(track,car)>=.5;
export function mixedDirtGrip(track,car){
 // The existing whole-gravel route already applies .82 in circuitGrip().
 if(!track||track.gravel||car?.air)return 1;
 if(Number.isFinite(car))return 1-.18*dirtAt(track,car);
 return 1-.18*contactDirtBlend(track,car);
}
export function surfaceLabel(track,car,weather='sun'){
 const dirt=isDirtContact(track,car);
 return weather==='snow'?(dirt?'Snow-covered dirt':'Snow-covered asphalt'):weather==='rain'?(dirt?'Mud':'Wet asphalt'):dirt?(track?.gravel?'Gravel':'Dirt'):'Asphalt';
}
export function dirtDustColor(track){return DUST_TINT[track?.biome]||DUST_TINT.default;}
export function raceSurfaceKind(track,car,weather='sun',override=null){
 return feedbackSurface(weather,isDirtContact(track,car),override);
}
/** Audio gain controls interpolate continuously across mixed material. A
 * local separate hazard still provides the existing material override. */
export function mixedContactAudio(track,car,weather='sun',override,args={}){
 const dirt=contactDirtBlend(track,car);
 if(override)return contactMix({...args,surface:feedbackSurface(weather,dirt>=.5,override)});
 if(dirt<=0||dirt>=1)return contactMix({...args,surface:feedbackSurface(weather,dirt>=.5)});
 const a=contactMix({...args,surface:feedbackSurface(weather,false)}),b=contactMix({...args,surface:feedbackSurface(weather,true)}),out={};
 for(const key of Object.keys(a))out[key]=a[key]+(b[key]-a[key])*dirt;
 return out;
}

/** Install on the same exact road mesh used by track physics, after
 * tuneRoadSurface. This is one extra reused PBR scan sampler and one vertex
 * scalar, not a second overlapping road plane. Existing asphalt wear, AO,
 * snow, weather, lighting and normal mapping remain intact on untouched
 * asphalt. All painted lines disappear naturally into the dirt sectors. */
export function installDirtSurfaceShader(material,mesh,track,landTextures={},scan={}){
 if(track?.gravel||!sectorsFor(track).length)return false;
 const n=track.n,position=mesh?.geometry?.attributes?.position,rows=position?.count/n;
 if(!Number.isInteger(rows)||rows<2)return false;
 const map=landTextures.sand||landTextures.rock||scan.map;
 if(!map||!material?.isMeshStandardMaterial)return false;
 const field=new Float32Array(position.count);
 for(let i=0;i<n;i++)field.fill(dirtAt(track,i),i*rows,(i+1)*rows);
 mesh.geometry.setAttribute('dirtSector',new T.BufferAttribute(field,1));
 if(material._dmDirtHook===material.onBeforeCompile)return true;
 const previous=material.onBeforeCompile,priorKey=material.customProgramCacheKey.bind(material);
 const soil=SOIL_TINT[track.biome]||SOIL_TINT.default;
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.dmDirtScan={value:map};shader.uniforms.dmDirtTint={value:new T.Vector3(...soil)};
  shader.vertexShader='attribute float dirtSector; varying float dmDirtSector;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n dmDirtSector=dirtSector;');
  shader.fragmentShader='varying float dmDirtSector; uniform sampler2D dmDirtScan; uniform vec3 dmDirtTint;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('float rdAsphaltFoundation=1.;','float rdAsphaltFoundation=1.-clamp(dmDirtSector,0.,1.);');
  shader.fragmentShader=shader.fragmentShader.replace('diffuseColor.rgb=mix(rdDryPaint,rdSnowColour,rdSnow)*(1.-.075*rdEdgeOcc);',`
   diffuseColor.rgb=mix(rdDryPaint,rdSnowColour,rdSnow)*(1.-.075*rdEdgeOcc);
   float dmDirtBlend=clamp(dmDirtSector,0.,1.);
   // Actual scan at two scales: compacted wheel tracks through shaded grain,
   // rough lighter verge and irregular earth stains. Preserve a visible
   // shoulder and grade rather than overlaying flat brown paint.
   vec3 dmDirtFine=texture2D(dmDirtScan,roadWorld.xz*.83).rgb;
   vec3 dmDirtBroad=texture2D(dmDirtScan,mat2(.83,.56,-.56,.83)*roadWorld.xz*.16).rgb;
   float dmEarthGrain=dot(dmDirtFine,vec3(.30,.59,.11));
   float dmEarthWheel=clamp(rdRubber*.72+.24,0.,1.);
   vec3 dmEarth=dmDirtFine*dmDirtTint*(.62+dot(dmDirtBroad,vec3(.30,.59,.11))*.37);
   dmEarth=mix(dmEarth*.86,dmEarth*.64,dmEarthWheel*.67);
   dmEarth=mix(dmEarth,dmEarth*1.19,rdVerge*.72);
   dmEarth*=1.-rdRain*(.24+.16*rdBasin);
   vec3 dmEarthSnow=mix(dmEarth,rdSnowColour,.83-rdCompaction*.20);
   diffuseColor.rgb=mix(diffuseColor.rgb,mix(dmEarth,dmEarthSnow,rdSnow),dmDirtBlend);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('roughnessFactor=mix(roughnessFactor,mix(.89,.53,rdCompaction),rdSnow);',`
   roughnessFactor=mix(roughnessFactor,mix(.89,.53,rdCompaction),rdSnow);
   float dmEarthRough=mix(.91-rdRubber*.12,.58-rdBasin*.12,rdRain);
   dmEarthRough=mix(dmEarthRough,.76,rdSnow);
   roughnessFactor=mix(roughnessFactor,dmEarthRough,dmDirtBlend);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('normal=normalize(mix(normal,rdGeometricNormal,clamp(rdPuddle*.94+rdFilm*.07+rdSnow*.32,0.,.98)));',`
   normal=normalize(mix(normal,rdGeometricNormal,clamp(rdPuddle*.94+rdFilm*.07+rdSnow*.32,0.,.98)));
   vec3 dmDirtDx=dFdx(-vViewPosition),dmDirtDy=dFdy(-vViewPosition);
   vec3 dmDirtN=normalize(mix(normal,rdGeometricNormal,.76));
   vec3 dmDirtR1=cross(dmDirtDy,dmDirtN),dmDirtR2=cross(dmDirtN,dmDirtDx);
   float dmDirtDet=dot(dmDirtDx,dmDirtR1);
   vec3 dmDirtGradient=sign(dmDirtDet)*(dFdx(dmEarthGrain)*dmDirtR1+dFdy(dmEarthGrain)*dmDirtR2);
   vec3 dmBumpyEarth=normalize(max(abs(dmDirtDet),1e-8)*dmDirtN-dmDirtGradient*.009);
   normal=normalize(mix(normal,dmBumpyEarth,dmDirtBlend*(1.-rdSnow*.45)));
  `);
  // Less shiny than wet tarmac. Standing pools still reflect the sky where
  // they genuinely form, but porous wet soil does not become a mirror.
  shader.fragmentShader=shader.fragmentShader.replace('clamp((rdPuddle*.87+rdFilm*.19)*rdFresnel,0.,.74)','clamp((rdPuddle*.87+rdFilm*.19)*rdFresnel*(1.-dmDirtBlend*.65),0.,.74)');
 };
 material._dmDirtHook=material.onBeforeCompile;material.customProgramCacheKey=()=>priorKey()+'-dm-dirt-sector-v30';material.needsUpdate=true;
 return true;
}
