// Compile the actual assembled circuit scenes, including material hook
// composition. Three's own WebGLPrograms.getParameters chooses flags from
// the real mesh attributes, texture channels, material and scene lights.
// Only the GPU compiler is intercepted; native GLES compiles/links below.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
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
import {createSeasonResponse} from '../src/weather-detail.js';
import {createRoundedKerbs} from '../src/rounded-kerbs.js';
import {createNightLights} from '../src/night-lights.js';
import {createHeadlights} from '../src/headlights.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {addAtmosphere} from '../src/atmosphere.js';
import {createRace,routePose} from '../src/race-engine.js';
import {createActionFX} from '../src/action-fx.js';
import {createRaceEffects} from '../src/race-effects.js';
const texture=()=>new T.Texture();
const tex=Object.fromEntries(['rock','grass','sand','detail','erosion','biomeBase','biomeAccent','plaster','roof','pavers','wood','woodNormal','woodArm','metal','metalNormal','metalArm','brick','brickNormal','brickArm','brickAlt','brickAltNormal','brickAltArm','stone','stoneNormal','stoneArm'].map(k=>[k,texture()]));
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
 {name:'day-shadow',night:false,count:0,shadow:true,intermediate:false},
 {name:'night-10-light',night:true,count:5,shadow:true,intermediate:false},
 {name:'night-12-light-composer',night:true,count:10,shadow:true,intermediate:true},
 {name:'night-economy',night:true,count:10,shadow:false,economy:true,intermediate:false},
];
function capture(name,params){
 const captured={};const gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
 new WebGLProgram({getContext:()=>gl},name,params,{});
 // Build program names are diagnostics; they are not material variants.
 const key=captured.vertex.replace(/#define SHADER_NAME .*\n/g,'')+captured.fragment.replace(/#define SHADER_NAME .*\n/g,'');
 if(tested.has(key))return;tested.add(key);
 result.push({name,...captured,lights:params.numSpotLights,shadow:params.shadowMapEnabled,uv1:params.vertexUv1s,instancing:params.instancing});
}
let combined=0,expectedCombined=0,guarded=0,guardedBridges=0,horizonCases=0,propPbrCases=0,scannedGltfCases=0;
for(const spec of CIRCUITS.slice(1)){
 const scene=new T.Scene(),track=makeCircuitRoute(spec);
 const sun=new T.DirectionalLight(0xffd6a0,3.25);sun.castShadow=true;sun.name='Sun';scene.add(sun,sun.target,new T.HemisphereLight(0xb7d7ff,0x3f4a30,.79));
 scene.environment=pmrem;
 track.surfaceSectors=planCircuitSurfaces(track,spec);track.hazards=planCircuitHazards(track,spec);
 if(track.crossings?.length&&track.surfaceSectors?.length)expectedCombined++;
 let localCombined=0;
 const scannedProps=await loadScannedPropKit(model,spec.biome);
 const world=createCircuitWorld(scene,track,spec,{scan,landTextures:tex,foliage,roadProbe,treesHigh,treesFar,treesDistant,crags,mobile:false,scannedProps});
 const horizon=createCircuitHorizon(scene,track,spec,{terrain:world.terrain,bounds:world.bounds,landTextures:tex,mobile:false});
 const kerbs=createRoundedKerbs(scene,track);
 createCircuitHazards(scene,track,spec);createCircuitLife(scene,track,spec);
 createActionFX(scene);createRaceEffects(scene,track,texture());createSeasonResponse(scene);
 const lamps=createNightLights(scene,track),headlights=createHeadlights(scene,10);headlights.installReceivers(scene);
 const cam=new T.PerspectiveCamera(47,16/9,.15,horizon.recommendedFar);const p=routePose(track,130);cam.position.set(p.x+30,p.y+40,p.z+35);cam.lookAt(p.x,p.y,p.z);cam.updateMatrixWorld();
 world.update(0,cam);
 if(track.crossings?.length)createBridgeVisibility(scene,track);
 const guard=createSceneryOcclusion(scene,track);guard.update(cam,{...p,progress:130},.1,true);
 addAtmosphere(scene);
 for(const v of variants){
  const racers=createRace(track,{count:v.count||1}).cars;
  headlights.setEconomy(!!v.economy);headlights.setNight(v.night,racers);lamps.setNight(v.night);sun.castShadow=v.shadow;
  paramsRenderer.shadowMap.enabled=v.shadow;
  paramsRenderer.getRenderTarget=()=>v.intermediate?{isXRRenderTarget:false,texture:{colorSpace:T.LinearSRGBColorSpace}}:null;
  const lightObjects=[];scene.traverseVisible(o=>{if(o.isLight)lightObjects.push(o);});
  const shadows=lightObjects.filter(o=>o.castShadow);
  const lights=WebGLLights(ext);lights.setup(lightObjects);
  scene.traverse(o=>{
   if(!o.isMesh&&!o.isPoints)return;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m?.isMaterial||!o.geometry?.attributes?.position||!o.geometry.attributes.position.count)continue;
    // getParameters correctly handles all standard/physical/basic/points/
    // ShaderMaterial types, including alpha-to-coverage and normal texture UV.
    const p=parameters.getParameters(m,lights.state,shadows,scene,o,[]);
    p.uniforms=parameters.getUniforms(m);m.onBeforeCompile(p,paramsRenderer);
    const dirt=/\bdmDirtBlend\b/.test(p.fragmentShader),bridge=/\bdmBridgePos\b/.test(p.fragmentShader),fan=/\bdmLowBeamFan\b/.test(p.fragmentShader);
    if(dirt&&bridge&&fan){combined++;localCombined++;}
    const occlusion=/\bdmSceneCover\b/.test(p.fragmentShader);if(occlusion){guarded++;if(bridge)guardedBridges++;}
    if(o===horizon.mesh||o===horizon.sky)horizonCases++;
    if(o.name.startsWith('Scanned roadside ')){scannedGltfCases++;if(!p.map||!p.normalMap||!p.roughnessMap||!p.aoMap)throw Error('Missing original GLTF map/normal/ARM flag: '+o.name);}
    if(/\bdmArm\b/.test(p.fragmentShader)&&m.normalMap&&m.roughnessMap){propPbrCases++;if(!p.normalMap||!p.roughnessMap)throw Error('Missing normal/roughness Three parameter for '+m.name);}
    const name=(spec.id+'-'+v.name+'-'+(o.name||m.name||m.type)+'-'+result.length).replace(/[^a-zA-Z0-9_]+/g,'_');
    p.shaderName=name;capture(name,p);
   }
  });
 }
 if(track.crossings?.length&&track.surfaceSectors?.length&&localCombined===0)throw Error(spec.id+' lacks combined mixed road, bridge cutaway and headlights on actual materials');
}
if(expectedCombined>0&&combined===0)throw Error('No actual material combines dirt sectors, cutaway and paired headlights');
console.error('Confirmed combined dirt + bridge + headlights material cases:',combined,'across',expectedCombined,'mixed grade-separated tracks');
if(!guarded||!guardedBridges||horizonCases!==CIRCUITS.slice(1).length*variants.length*2)throw Error('Missing composed V31 guard/horizon cases');
console.error('V31 composed scenery guard cases:',guarded,'of which bridge + guard:',guardedBridges,'; actual horizon and sky:',horizonCases);
if(!propPbrCases||!scannedGltfCases)throw Error('Missing actual V32 scanned landmark or original GLTF normal/ARM material cases');
console.error('Original textured GLTF prop cases:',scannedGltfCases);
console.error('Actual V32 scanned landmark normal/ARM cases:',propPbrCases);
console.error('Unique actual expanded programs:',result.length);
console.log(JSON.stringify(result));
