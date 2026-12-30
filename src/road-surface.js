import * as T from 'three';
import {assetURL} from './asset-revisions.js';
import {projectHeroRoute} from './hero-route.js';
import {roadLightingControl,ROAD_LIGHT_GLSL} from './cinematic-lighting.js';

// 0 dry (including night), 1 rain, 2 snow. Only this small uniform changes with weather.
export const surfaceWeather={value:0};
const TAU=Math.PI*2;
// One extra mipmapped material sample; no time-dependent noise, decals,
// extra geometry or draw pass. The field is 64m in world space, so patch
// sizes do not grow with the length of a circuit. The rotated sampling
// and slow second frequency break the appearance of repeated tiles.
// This exact snippet is also used by the native before/after test.
export const ASPHALT_WEAR_GLSL=`
   vec2 rdWeatherUV=mat2(.857,.515,-.515,.857)*roadWorld.xz*(1./64.)+vec2(roadWorld.y*.012,.283);
   vec4 rdWear=texture2D(roadWear,rdWeatherUV);
   float rdMacro=clamp(rdWear.r*.84+.16*(.5+.5*sin(roadWorld.x*.054+cos(roadWorld.z*.041)*1.9)),0.,1.);
   float rdResurface=1.+(rdWear.g-.502)*.78;
   float rdRacingCentre=(rdPatch-.54)*2.1;
   float rdLine=1.-smoothstep(.40,1.75,abs(rdLat-rdRacingCentre));
   float rdWheel=1.-smoothstep(.15,.42,abs(abs(rdLat-rdRacingCentre)-.93));
   float rdTraffic=(rdLine*.075+rdWheel*.095)*(.33+.67*rdWear.r);
   rdAsphalt*=mix(.46,1.62,rdMacro)*rdResurface*(1.-.55*rdWear.b)*(1.-rdTraffic);
   rdWear.a=clamp(.5+(rdBlood.r-.516)*1.85+(rdAggregate-.5)*.23,.08,.92);
   rdAsphalt*=mix(.72,1.29,rdWear.a);
   `;
function fieldSettings(t){
 t.colorSpace=T.NoColorSpace;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;
 t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;return t;
}
function neutralField(){
 const t=new T.DataTexture(new Uint8Array([56,64,138,208]),1,1);t.needsUpdate=true;return fieldSettings(t);
}
export async function loadRoadProbe(){
 const fieldJob=new T.TextureLoader().loadAsync('./assets/pbr/road-field-v10.png').then(fieldSettings).catch(e=>{console.warn('Track wear atlas unavailable',e);return neutralField();});
 const probeJob=(async()=>{try{
  const [p,t]=await Promise.all([fetch(assetURL('./assets/pbr/corner-probe/probe.json')).then(r=>r.json()),new T.CubeTextureLoader().loadAsync(Array.from({length:6},(_,i)=>'./assets/pbr/corner-probe/probe-'+i+'.png'))]);
  t.colorSpace=T.LinearSRGBColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;
  return {texture:t,position:new T.Vector3(...p.position)};
 }catch(e){console.warn('Corner reflection probe unavailable',e);return {};}})();
 const detailJob=new T.TextureLoader().loadAsync('./assets/pbr/bloodshot-asphalt-v1.png').then(t=>{fieldSettings(t);t.wrapT=T.RepeatWrapping;return t;}).catch(()=>null);
 const lightJob=new T.TextureLoader().loadAsync('./assets/pbr/road-lightfield-v24.png').then(t=>{fieldSettings(t);t.flipY=false;return t;}).catch(()=>null);
 const wearJob=new T.TextureLoader().loadAsync('./assets/pbr/asphalt-weathering-v34.jpg').then(t=>{fieldSettings(t);t.wrapT=T.RepeatWrapping;return t;}).catch(()=>null);
 const [field,probe,detail,lightField,wear]=await Promise.all([fieldJob,probeJob,detailJob,lightJob,wearJob]);return {...probe,field,detail,lightField,wear};
}
// The authored road has five vertices in each sample cross-section. Use its
// true branch/index, including exactly overlapping decks. Validate every centre
// before taking this O(vertices) path; other meshes get altitude-aware projection.
export function setRoadCoordinates(mesh,track,span=null){
 const g=mesh.geometry,p=g.getAttribute('position'),ar=new Float32Array(p.count*3),v=new T.Vector3();
 mesh.updateWorldMatrix(true,false);
 const rampRows=span&&Number.isInteger(span.startIndex)&&Number.isInteger(span.endIndex)&&p.count===2*(span.endIndex-span.startIndex+1);
 let ordered=p.count===track.n*5;
 if(ordered)for(let i=0;i<track.n;i++){
  const s=track.samples[i];v.fromBufferAttribute(p,i*5+2).applyMatrix4(mesh.matrixWorld);
  if(Math.hypot(v.x-s.x,v.z-s.z)>.08||Math.abs(v.y-s.y)>.15){ordered=false;break;}
 }
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);let lat,station;
  if(ordered||rampRows){const row=ordered?Math.floor(i/5):(Math.floor(i/2)+span.startIndex)%track.n,s=track.samples[row];station=row/track.n;lat=((v.x-s.x)*s.nx+(v.z-s.z)*s.nz)/(Math.hypot(s.nx,s.nz)||1);}
  else {const r=projectHeroRoute(track,v.x,v.z,{altitude:v.y});lat=r.lateral;station=r.progress/track.n;}
  ar[i*3]=lat;ar[i*3+1]=Math.cos(station*TAU);ar[i*3+2]=Math.sin(station*TAU);
 }
 g.setAttribute('raceSurface',new T.BufferAttribute(ar,3));return Boolean(ordered||rampRows);
}
export function tuneRoadSurface(mesh,track,probe=null,span=null){
 const ordered=setRoadCoordinates(mesh,track,span),m=mesh.material,hasProbe=Boolean(probe?.texture),field=probe?.field||neutralField(),detail=probe?.detail,lightField=probe?.lightField,wear=probe?.wear;
 m.userData.trackSpaceRoad=true;m.userData.authoredRoadCoordinates=ordered;
 // Bitumen is rough dielectric aggregate. A permanent car-paint clearcoat made
 // even sunlit dry asphalt look like a plastic runway; the wet layer is local now.
 if('clearcoat' in m)m.clearcoat=0;
 m.metalness=0;m.color.setScalar(1.38);m.roughness=.78;m.envMapIntensity=.76;
 const hwidth=track.width/2,edge=(hwidth-.73).toFixed(4);
 m.onBeforeCompile=shader=>{
  const u=shader.uniforms;u.surfaceWeather=surfaceWeather;u.roadField={value:field};if(detail)u.bloodRoad={value:detail};if(wear)u.roadWear={value:wear};u.roadLightingControl=roadLightingControl;if(lightField)u.roadLightField={value:lightField};
  if(hasProbe){u.cornerProbe={value:probe.texture};u.cornerProbeCenter={value:probe.position};}
  shader.vertexShader='attribute vec3 raceSurface; varying vec3 roadFrame; varying vec3 roadWorld;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   roadFrame=raceSurface;roadWorld=(modelMatrix*vec4(position,1.0)).xyz;`);
  shader.fragmentShader='varying vec3 roadFrame; varying vec3 roadWorld; uniform float surfaceWeather; uniform sampler2D roadField;\n'+(detail?'uniform sampler2D bloodRoad;\n':'')+(wear?'uniform sampler2D roadWear;\n':'')+(hasProbe?'uniform samplerCube cornerProbe; uniform vec3 cornerProbeCenter;\n':'')+'uniform vec2 roadLightingControl;\n'+(lightField?'uniform sampler2D roadLightField;\n':'')+ROAD_LIGHT_GLSL+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float rdLat=roadFrame.x;
   vec2 rdPhase=roadFrame.yz;
   float rdU=atan(rdPhase.y,rdPhase.x)*.1591549431;
   // Use continuous angular derivatives, not dFdx(fract(u)). A lap seam
   // must not turn into a blurry strip or a discontinuity at the start line.
   vec2 rdGrad=vec2(-rdPhase.y,rdPhase.x)*(.1591549431/max(dot(rdPhase,rdPhase),.001));
   vec2 rdUV=vec2(rdU,.5-rdLat/${track.width.toFixed(5)});
   vec4 rdField=textureGrad(roadField,rdUV,
    vec2(dot(rdGrad,dFdx(rdPhase)),dFdx(rdUV.y)),
    vec2(dot(rdGrad,dFdy(rdPhase)),dFdy(rdUV.y)));
   float rdEdgeOcc=smoothstep(${(hwidth-1.15).toFixed(4)},${(hwidth-.42).toFixed(4)},abs(rdLat));
   ${lightField?`vec2 rdBakedIllum=textureGrad(roadLightField,rdUV,
    vec2(dot(rdGrad,dFdx(rdPhase)),dFdx(rdUV.y)),
    vec2(dot(rdGrad,dFdy(rdPhase)),dFdy(rdUV.y))).rg;`:'vec2 rdBakedIllum=vec2(1.);'}
   vec3 rdLight=dmRoadLightFactors(rdBakedIllum,rdEdgeOcc,roadLightingControl);
   float rdRubber=rdField.r,rdBasin=rdField.g,rdPatch=rdField.b;
   float rdRain=1.-step(.45,abs(surfaceWeather-1.));float rdSnow=step(1.5,surfaceWeather);
   float rdVerge=smoothstep(${(hwidth-1.68).toFixed(4)},${(hwidth-.49).toFixed(4)},abs(rdLat));
   // Second frequency uses the same scanned aggregate, rotated and at a larger
   // scale (no synthetic grain or extra texture allocation). It survives minification.
   #ifdef USE_MAP
   const mat2 rdTurn=mat2(.515,.857,-.857,.515);
   vec3 rdCoarse=texture2D(map,rdTurn*roadWorld.xz*.092+vec2(.376,.617)).rgb;
   float rdGravel=clamp((dot(rdCoarse,vec3(.2126,.7152,.0722))-.010)*24.,-.16,1.);
   #else
   float rdGravel=.2;
   #endif
   float rdY=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   // Mipmapped measured aggregate, not screen noise. Modulates rather
   // than paints every pixel; exposed stones retain their cool neutral hue.
   float rdAggregate=smoothstep(.008,.060,rdY);
   vec3 rdAsphalt=diffuseColor.rgb*vec3(1.27,1.39,1.48)+vec3(.008,.0095,.011);
   ${detail?'vec3 rdBlood=texture2D(bloodRoad,roadWorld.xz*0.55).rgb;rdAsphalt*=1.+(rdBlood.r-.516)*.28;':'vec3 rdBlood=vec3(.516,.495,.759);'}
   rdAsphalt*=mix(.54,1.47,rdPatch)*(1.-.59*rdRubber);
   rdAsphalt+=vec3(.029,.031,.031)*rdGravel*(1.-rdRubber*.61);
   rdAsphalt+=vec3(.022,.017,.012)*rdVerge*(.22+rdAggregate*.78);
   ${wear?`${ASPHALT_WEAR_GLSL}`:'vec4 rdWear=vec4(.5,.502,0.,.5);'}
   ${span?.stunt?'rdAsphalt*=.69;':''}
   float rdAA=max(fwidth(rdLat)*.72,.006);
   float rdStripe=1.-smoothstep(.071-rdAA,.099+rdAA,abs(abs(rdLat)-${edge}));
   ${span&&!span.stunt?`// Position hazards on the ramp shoulders, not across the main racing line.
   float rdHashCoord=(rdU*${track.length.toFixed(5)}+abs(rdLat)*.72)/1.28;
   float rdHash=1.-smoothstep(.16,.24+fwidth(rdHashCoord),abs(fract(rdHashCoord)-.5));
   rdStripe=max(rdStripe,rdHash*smoothstep(2.58,2.76,abs(rdLat))*(1.-smoothstep(3.72,3.90,abs(rdLat))));`:''}
   float rdPaint=rdStripe*rdField.a*(.78+.22*rdAggregate); // crumbly fine edge, no stipple
   float rdPuddle=rdRain*smoothstep(.485,.58,rdBasin);
   float rdFilm=rdRain*(.52+.31*smoothstep(.14,.53,rdBasin));
   rdAsphalt*=1.-.27*rdFilm-.31*rdPuddle;
   rdAsphalt*=mix(vec3(1.),vec3(.81,.93,1.02),rdRain);
   vec3 rdOchre=vec3(.86,.350,.039)*(.87+.16*rdAggregate);
   vec3 rdDryPaint=mix(rdAsphalt,rdOchre,rdPaint*(1.-.23*rdPuddle));
   // Packed areas retain detail; outside the driven line snow remains clean.
   // Tread is not two uniform black ruts and the painted line is partly buried.
   float rdCompaction=smoothstep(.085,.67,rdRubber);
   float rdPowder=clamp(.77+.16*(rdPatch-.45)+.065*(rdAggregate-.5)+.13*rdVerge,0.,1.);
   vec3 rdCleanSnow=vec3(.76,.86,1.)*rdPowder;
   vec3 rdPackedSnow=mix(vec3(.36,.463,.565),vec3(.18,.248,.29),rdCompaction)*(.86+.21*rdAggregate);
   vec3 rdSnowColour=mix(rdCleanSnow,rdPackedSnow,rdCompaction*.90);
   rdSnowColour=mix(rdSnowColour,rdOchre,rdPaint*(.025+.11*(1.-rdPowder)));
   diffuseColor.rgb=mix(rdDryPaint,rdSnowColour,rdSnow)*(1.-.075*rdEdgeOcc);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float rdDryRough=clamp(roughnessFactor+.13+(rdBlood.b-.759)*.20+(rdPatch-.5)*.19-rdRubber*.12+(rdWear.r-.5)*.12+(rdWear.a-.5)*.09-(rdWear.g-.502)*.14,.58,.96);
   roughnessFactor=mix(rdDryRough,.255,rdFilm);
   roughnessFactor=mix(roughnessFactor,.095+.035*(1.-rdBasin),rdPuddle);
   roughnessFactor=mix(roughnessFactor,mix(.89,.53,rdCompaction),rdSnow);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`vec3 rdGeometricNormal=normal;
   #include <normal_fragment_maps>
   ${detail?`vec3 rbDx=dFdx(-vViewPosition),rbDy=dFdy(-vViewPosition);
   vec3 rbR1=cross(rbDy,normal),rbR2=cross(normal,rbDx);
   float rbDet=dot(rbDx,rbR1);
   vec3 rbGrad=sign(rbDet)*(dFdx(rdBlood.g)*rbR1+dFdy(rdBlood.g)*rbR2);
   normal=normalize(max(abs(rbDet),1e-8)*normal-rbGrad*.0012);`:''}
   normal=normalize(mix(normal,rdGeometricNormal,clamp(rdPuddle*.94+rdFilm*.07+rdSnow*.32,0.,.98)));`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
   reflectedLight.indirectDiffuse*=rdLight.x;
   reflectedLight.indirectSpecular*=rdLight.z;
   reflectedLight.directDiffuse*=rdLight.y;
   reflectedLight.directSpecular*=rdLight.y;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   // Reflection comes from this actual bend, not a screen-space march.
   // Outside this probe's radius the HDR environment is provided by normal PBR.
   #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
   vec3 rdSceneSpec=iblRadiance;
   ${hasProbe?`float rdNearProbe=1.-smoothstep(11.,34.,length(roadWorld-cornerProbeCenter));
   vec3 rdDirection=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   vec3 rdLocal=textureLod(cornerProbe,rdDirection,mix(3.2,.75,rdPuddle)).rgb;
   rdSceneSpec=mix(rdSceneSpec,rdLocal,rdNearProbe*.85);`:''}
   float rdFresnel=.34+.64*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
   outgoingLight=mix(outgoingLight,rdSceneSpec*rdLight.z,clamp((rdPuddle*.87+rdFilm*.19)*rdFresnel,0.,.74));
   #endif
   #include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=> 'cascade-route-wear-bloodshot-v1-'+Boolean(detail)+'-'+hasProbe+'-'+Boolean(span)+'-'+Boolean(span?.stunt)+'-light-v24-'+Boolean(lightField)+'-weathering-v34-'+Boolean(wear);m.needsUpdate=true;
}
