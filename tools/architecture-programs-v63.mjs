// Compile the actual assembled circuit scenes, including material hook
// composition. Three's own WebGLPrograms.getParameters chooses flags from
// the real mesh attributes, texture channels, material and scene lights.
// Only the GPU compiler is intercepted; native GLES compiles/links below.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {installGltfDiagnosticImages} from './gltf-diagnostic-images.mjs';
installGltfDiagnosticImages();
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {WebGLPrograms} from 'three/src/renderers/webgl/WebGLPrograms.js';
import {WebGLLights} from 'three/src/renderers/webgl/WebGLLights.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {loadScannedPropKit} from '../src/scanned-props-v32.js';
import {createCircuitHorizon} from '../src/circuit-horizon.js';
import {createSceneryOcclusion} from '../src/scenery-occlusion.js';
import {createCircuitLife} from '../src/circuit-life.js';
import {planCircuitHazards,createCircuitHazards} from '../src/circuit-hazards.js';
import {planCircuitSurfaces} from '../src/circuit-surfaces.js';
import {createRoundedKerbs} from '../src/rounded-kerbs.js';
import {createNightLights} from '../src/night-lights.js';
import {makeSpectacle3D} from '../src/race-spectacle.js';
import {createHeadlights} from '../src/headlights.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {addAtmosphere} from '../src/atmosphere.js';
import {createRace,routePose} from '../src/race-engine.js';
import {createActionFX} from '../src/action-fx.js';
import {createRaceEffects,createWeatherParticles} from '../src/race-effects.js';
import {surfaceWeather} from '../src/road-surface.js';
import {createTrackDressing} from '../src/track-dressing.js';
import {applyRaceSceneFinishes} from '../src/race-surface-pbr.js';
import {setWindWeather,setWindQuality,windTime,windStrength} from '../src/nature-motion.js';
import {setAtmosphere} from '../src/atmosphere.js';
import {applyWorldLighting,roadLightingControl,loadWeatherEnvironments,applyWeatherEnvironment} from '../src/cinematic-lighting.js';
import {OCEAN_LOOKS,preloadOceanData} from '../src/ocean-material.js';
// Texture flag diagnostics only. In-game pixel decoding and canvas drawing
// are tested in the real browser; metadata here preserves the gantry's UV/map.
globalThis.document??={createElement(){return {width:1024,height:128,getContext(){return {fillRect(){},fillText(){}};}};}};
// The native shader diagnostic runs outside the bundled browser URL base.
// Feed the exact packed spectra/coast bytes to the real loader, not its
// analytic failed-fetch fallback. No online request is needed.
const nativeFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{const u=new URL(String(input));const f=u.pathname.split('/').at(-1);if(u.protocol==='file:'&&['ocean-fft-v1.bin','ocean-coast-v1.bin'].includes(f))return new Response(fs.readFileSync(new URL('../assets/runtime/'+f,import.meta.url)));return nativeFetch(input,init);};
if(!await preloadOceanData())throw Error('Actual packed ocean assets failed to preload');
globalThis.fetch=nativeFetch;
const rgbe=new RGBELoader(),weatherMaps=await loadWeatherEnvironments({async loadAsync(file){const bytes=fs.readFileSync(new URL(file,import.meta.url));const parsed=rgbe.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));if(!parsed.width||!parsed.height||parsed.data.length!==parsed.width*parsed.height*4)throw Error('Bad HDR decode '+file);return new T.DataTexture(parsed.data,parsed.width,parsed.height,T.RGBAFormat,parsed.type);}},'../assets/runtime/');
if(Object.values(weatherMaps).some(t=>!t))throw Error('Missing real baked weather HDRI');
const texture=()=>new T.Texture();
const tex=Object.fromEntries(['rock','grass','sand','detail','erosion','biomeBase','biomeAccent','plaster','plasterNormal','plasterArm','roof','roofNormal','roofArm','pavers','paversNormal','paversArm','wood','woodNormal','woodArm','metal','metalNormal','metalArm','brick','brickNormal','brickArm','brickAlt','brickAltNormal','brickAltArm','stone','stoneNormal','stoneArm','rockRelief','grassRelief','sandRelief','biomeBaseRelief','biomeAccentRelief','plasterRelief','roofRelief','paversRelief'].map(k=>[k,texture()]));
const scan={map:texture(),normalMap:texture(),roughnessMap:texture()};
const foliage=texture();
const roadProbe={field:texture(),detail:texture(),wear:texture(),lightField:texture(),texture:new T.CubeTexture(),position:new T.Vector3()};
const loader=new GLTFLoader();
async function model(name){const bytes=fs.readFileSync(new URL('../assets/runtime/'+name,import.meta.url));return (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;}
const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical.glb','hero-botanical-far.glb','hero-botanical-distant.glb','crag-variants.glb'].map(model));
const tested=new Set(),result=[];
const ext={has:()=>false};
const paramsRenderer={getRenderTarget:()=>null,state:{buffers:{depth:{getReversed:()=>false}}},toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,shadowMap:{enabled:true,type:T.PCFShadowMap}};
const parameters=WebGLPrograms(paramsRenderer,{get:t=>t},ext,{precision:'highp',getMaxPrecision:p=>p,logarithmicDepthBuffer:false},{},{numPlanes:0,numIntersection:0});
const pmrem=texture();pmrem.mapping=T.CubeUVReflectionMapping;pmrem.isPMREMTexture=true;pmrem.mipmaps=Array.from({length:9},(_,i)=>({width:256>>i,height:256>>i}));
const variants=[
 {name:'day-shadow',weather:'sun',count:0,shadow:true,intermediate:false},
 {name:'rain-composer',weather:'rain',count:5,shadow:true,intermediate:true},
 {name:'snow-no-shadow',weather:'snow',count:5,shadow:false,intermediate:false},
 {name:'night-10-light',weather:'night',count:5,shadow:true,intermediate:false},
 {name:'night-12-light-composer',weather:'night',count:10,shadow:true,intermediate:true},
 {name:'night-economy',weather:'night',count:10,shadow:false,economy:true,intermediate:false},
];
function capture(name,params){
 const captured={};const gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
 new WebGLProgram({getContext:()=>gl},name,params,{});
 // Build program names are diagnostics; they are not material variants.
 const key=captured.vertex.replace(/#define SHADER_NAME .*\n/g,'')+captured.fragment.replace(/#define SHADER_NAME .*\n/g,'');
 if(tested.has(key))return;tested.add(key);
 result.push({name,...captured,lights:params.numSpotLights,shadow:params.shadowMapEnabled,uv1:params.vertexUv1s,instancing:params.instancing});
}
let combined=0,expectedCombined=0,guarded=0,guardedBridges=0,horizonCases=0,expectedHorizon=0,propPbrCases=0,scannedGltfCases=0;
let windCases=0,windWeightedCases=0,windShadowCases=0,weatherParticleCases=0,roadWeatherCases=0,waterWeatherCases=0,roadBakes=0,landBakes=0,groundRelief=0,propRelief=0;
const cases=CIRCUITS.slice(1).filter(spec=>['rainforest','alpine','vineyard'].includes(spec.id)).flatMap(spec=>[{spec,mobile:false},...(['alpine','neon','rainforest','vineyard','island'].includes(spec.id)?[{spec,mobile:true}]:[])]);
for(const {spec,mobile} of cases){
 const scene=new T.Scene(),track=makeCircuitRoute(spec);
 const sun=new T.DirectionalLight(0xffd6a0,3.25);sun.castShadow=true;sun.name='Sun';scene.add(sun,sun.target,new T.HemisphereLight(0xb7d7ff,0x3f4a30,.79));
 scene.environment=pmrem;
 track.surfaceSectors=planCircuitSurfaces(track,spec);track.hazards=planCircuitHazards(track,spec);
 if(track.crossings?.length&&track.surfaceSectors?.length)expectedCombined++;
 let localCombined=0;
 const scannedProps=await loadScannedPropKit(model,spec.biome);
 const world=createCircuitWorld(scene,track,spec,{scan,landTextures:tex,foliage,roadProbe,treesHigh,treesFar,treesDistant,crags,mobile,scannedProps});
 if(world.bakedLighting?.source!=='offline')throw Error('Expected packed offline light field, got '+world.bakedLighting?.source+' on '+spec.id+(mobile?' mobile':' desktop'));
 const horizon=createCircuitHorizon(scene,track,spec,{terrain:world.terrain,bounds:world.bounds,landTextures:tex,mobile});
 const kerbs=createRoundedKerbs(scene,track);
 const dressing=createTrackDressing(scene,track);applyRaceSceneFinishes(scene,{aggregate:texture(),metal:texture(),wood:texture()},dressing.group);createCircuitHazards(scene,track,spec);const life=createCircuitLife(scene,track,spec,{mobile});
 createActionFX(scene,{mobile});createRaceEffects(scene,track,texture(),{mobile});
 makeSpectacle3D(scene,texture);
 const lamps=createNightLights(scene,track),headlights=createHeadlights(scene,10);headlights.installReceivers(scene);
 const weatherFx=createWeatherParticles(scene,mobile);
 const cam=new T.PerspectiveCamera(47,16/9,.15,horizon.recommendedFar);const p=routePose(track,130);cam.position.set(p.x+30,p.y+40,p.z+35);cam.lookAt(p.x,p.y,p.z);cam.updateMatrixWorld();
 world.update(0,cam);
 if(track.crossings?.length)createBridgeVisibility(scene,track);
 const guard=createSceneryOcclusion(scene,track);guard.update(cam,{...p,progress:130},.1,true);
 addAtmosphere(scene);
 const activeVariants=mobile?variants.filter(v=>!v.shadow):variants;
 expectedHorizon+=activeVariants.length*2;
 for(const v of activeVariants){
  const night=v.weather==='night';
  const racers=createRace(track,{count:v.count||1}).cars;
  surfaceWeather.value=v.weather==='rain'?1:v.weather==='snow'?2:0;
  setWindWeather(v.weather);setWindQuality(mobile?'low':'high');windTime.value=8;
  world.setWeather(v.weather);horizon.setWeather(v.weather);life.setWeather(v.weather);weatherFx.update(.1,racers[0],v.weather);setAtmosphere(scene,v.weather);applyWorldLighting(scene,v.weather,v.shadow,spec.biome);kerbs.setWeather(v.weather);
  const look=applyWeatherEnvironment(scene,v.weather,weatherMaps,{biome:spec.biome,proceduralSky:true});if(!look.mapAvailable||scene.environment!==weatherMaps[v.weather]||scene.background!==null)throw Error('Weather HDRI selection failed');
  // Three normally PMREM-convolves this actual source texture. For program
  // flag discovery only, represent that generated cube-UV texture directly.
  scene.environment=pmrem;
  headlights.setEconomy(!!v.economy||mobile);headlights.setNight(night,racers);lamps.setNight(night);sun.castShadow=v.shadow;
  paramsRenderer.shadowMap.enabled=v.shadow;
  paramsRenderer.getRenderTarget=()=>v.intermediate?{isXRRenderTarget:false,texture:{colorSpace:T.LinearSRGBColorSpace}}:null;
  const lightObjects=[];scene.traverseVisible(o=>{if(o.isLight)lightObjects.push(o);});
  const shadows=lightObjects.filter(o=>o.castShadow);
  const lights=WebGLLights(ext);lights.setup(lightObjects);
  scene.traverse(o=>{
   if(!o.isMesh&&!o.isPoints)return;
   const regular=Array.isArray(o.material)?o.material:[o.material];
   const entries=[...regular.map(m=>({m,depth:false})),...(v.shadow&&o.castShadow&&o.customDepthMaterial?[{m:o.customDepthMaterial,depth:true}]:[])];
   for(const {m,depth} of entries){
    if(!m?.isMaterial||!o.geometry?.attributes?.position||!o.geometry.attributes.position.count)continue;
    // getParameters correctly handles all standard/physical/basic/points/
    // ShaderMaterial types, including alpha-to-coverage and normal texture UV.
    const p=parameters.getParameters(m,lights.state,shadows,scene,o,[]);
    p.uniforms=parameters.getUniforms(m);m.onBeforeCompile(p,paramsRenderer);
    const wind=/\bdmWindRoot\b/.test(p.vertexShader);
    if(wind){windCases++;if(depth)windShadowCases++;if(!p.uniforms.dmWindStrength||p.uniforms.dmWindStrength!==windStrength)throw Error('Wind clock not shared: '+o.name);if(/attribute float dmWindWeight/.test(p.vertexShader)){windWeightedCases++;if(!o.geometry.attributes.dmWindWeight)throw Error('Missing vertex wind weight: '+o.name);}}
    if(/\bwxMode\b/.test(p.vertexShader)&&o.name.includes('rain streaks')){weatherParticleCases++;if(!p.uniforms.wxMode)throw Error('Missing live precipitation mode');if(v.weather==='rain'&&p.uniforms.wxMode.value!==1||v.weather==='snow'&&p.uniforms.wxMode.value!==2)throw Error('Incorrect precipitation weather mode');}
    if(/uniform float surfaceWeather\b/.test(p.fragmentShader)){roadWeatherCases++;if(p.uniforms.surfaceWeather!==surfaceWeather)throw Error('Road weather uniform disconnected');}
    if(/uniform sampler2D dmCircuitBed\b/.test(p.fragmentShader)){waterWeatherCases++;if(!p.uniforms.oceanFFT?.value?.isDataArrayTexture||p.uniforms.oceanReady?.value!==1||!p.uniforms.dmCircuitBed?.value?.isDataTexture||p.uniforms.oceanWaveStrength?.value!==OCEAN_LOOKS[v.weather].waves)throw Error('Spectral bake, shore mask or water weather uniform disconnected: '+o.name);}
    if(/uniform sampler2D dmCircuitBake\b/.test(p.fragmentShader)){if(!p.uniforms.dmCircuitBake?.value?.isDataTexture||p.uniforms.dmCircuitBakeControl!==roadLightingControl)throw Error('Missing baked lighting texture/control: '+o.name);if(v.shadow&&roadLightingControl.value.x!==0)throw Error('Static direct shadow doubled under dynamic shadow');if(/attribute vec3 dmCircuitLightFrame/.test(p.vertexShader)){roadBakes++;if(!o.geometry.attributes.dmCircuitLightFrame)throw Error('Missing exact road bake frame');}else landBakes++;}
    if(/\bdmGroundBakedNormal\b/.test(p.fragmentShader)){groundRelief++;if(!p.uniforms.dmReliefBase?.value||!p.uniforms.dmReliefRock?.value||!p.uniforms.dmReliefAccent?.value)throw Error('Missing ground relief packed maps');}
    if(/uniform sampler2D dmPropRelief\b/.test(p.fragmentShader)){propRelief++;if(!p.uniforms.dmPropRelief?.value)throw Error('Missing prop relief packed map');}
    const dirt=/\bdmDirtBlend\b/.test(p.fragmentShader),bridge=/\bdmBridgePos\b/.test(p.fragmentShader),fan=/\bdmLowBeamFan\b/.test(p.fragmentShader);
    if(dirt&&bridge&&fan){combined++;localCombined++;}
    const occlusion=/\bdmSceneCover\b/.test(p.fragmentShader);if(occlusion){guarded++;if(bridge)guardedBridges++;}
    if(o===horizon.mesh||o===horizon.sky)horizonCases++;
    if(o.name.startsWith('Scanned roadside ')){scannedGltfCases++;if(!p.map||!p.normalMap||!p.roughnessMap||!p.aoMap)throw Error('Missing original GLTF map/normal/ARM flag: '+o.name);}
    if(/\bdmArm\b/.test(p.fragmentShader)&&m.normalMap&&m.roughnessMap){propPbrCases++;if(!p.normalMap||!p.roughnessMap)throw Error('Missing normal/roughness Three parameter for '+m.name);}
    const name=(spec.id+'-'+(mobile?'mobile':'desktop')+'-'+v.name+'-'+(depth?'shadow-depth-':'')+(o.name||m.name||m.type)+'-'+result.length).replace(/[^a-zA-Z0-9_]+/g,'_');
    p.shaderName=name;if((m.userData.architectureFinish||m.userData.pbrRepeatMetres||m.userData.racePbrFinish)&&!depth)capture(name,p);
   }
  });
 }
 if(track.crossings?.length&&track.surfaceSectors?.length&&localCombined===0)throw Error(spec.id+' lacks combined mixed road, bridge cutaway and headlights on actual materials');
}
if(expectedCombined>0&&combined===0)throw Error('No actual material combines dirt sectors, cutaway and paired headlights');
console.error('Confirmed combined dirt + bridge + headlights material cases:',combined,'across',expectedCombined,'mixed grade-separated tracks');
if(!guarded||!guardedBridges||horizonCases!==expectedHorizon)throw Error('Missing composed V31 guard/horizon cases');
console.error('V31 composed scenery guard cases:',guarded,'of which bridge + guard:',guardedBridges,'; actual horizon and sky:',horizonCases);
if(!propPbrCases||!scannedGltfCases)throw Error('Missing actual V32 scanned landmark or original GLTF normal/ARM material cases');
console.error('Original textured GLTF prop cases:',scannedGltfCases);
console.error('Actual V32 scanned landmark normal/ARM cases:',propPbrCases);
if(!windCases||!windWeightedCases||!windShadowCases||!weatherParticleCases||!roadWeatherCases||!waterWeatherCases)throw Error('Missing V37 wind/depth/weighted or live weather shader path');
console.error('V37 actual wind cases:',windCases,'weighted:',windWeightedCases,'shadow depth:',windShadowCases,'precipitation:',weatherParticleCases,'road weather:',roadWeatherCases,'water weather:',waterWeatherCases);
if(!roadBakes||!landBakes||!groundRelief||!propRelief)throw Error('Missing V37 packed road/land or relief material shader path');
console.error('V37 baked lighting road cases:',roadBakes,'land:',landBakes,'ground relief:',groundRelief,'prop relief:',propRelief);
console.error('Unique actual expanded programs:',result.length);
console.log(JSON.stringify(result));
