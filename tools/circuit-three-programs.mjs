// Expand the actual new-course material shaders through Three's own program
// builder, then pass the GLSL to the native GLES validation harness.
import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {createCircuitLife} from '../src/circuit-life.js';
import {planCircuitHazards,createCircuitHazards} from '../src/circuit-hazards.js';
import {createSeasonResponse} from '../src/weather-detail.js';
import {addAtmosphere} from '../src/atmosphere.js';
const base={numSunLights:0,numDirLights:1,numSpotLights:0,numSpotLightMaps:0,numRectAreaLights:0,numPointLights:0,numHemiLights:1,numSunLightShadows:0,numDirLightShadows:0,numSpotLightShadowsWithMaps:0,numSpotLightShadows:0,numPointLightShadows:0,numLightProbeGrids:0,numClippingPlanes:0,numClipIntersection:0,precision:'highp',vertexNormals:true,toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,rendererExtensionParallelShaderCompile:false,hasPositionAttribute:true,envMap:true,envMapPMREM:true,envMapSize:256,envMapMaxLod:8,envMapMode:T.CubeUVReflectionMapping,useFog:true,fog:true,fogExp2:true};
const tex=Object.fromEntries(['rock','grass','sand','detail','erosion'].map(k=>[k,new T.Texture()]));
const tested=new Set(),result=[];
for(const spec of CIRCUITS.slice(1)){
 const scene=new T.Scene();const track=makeCircuitRoute(spec);
 createCircuitWorld(scene,track,spec,{scan:{map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()},landTextures:tex,foliage:new T.Texture(),roadProbe:{field:new T.Texture(),detail:new T.Texture()}});
 track.hazards=planCircuitHazards(track,spec);createCircuitHazards(scene,track,spec);createCircuitLife(scene,track,spec);createSeasonResponse(scene);addAtmosphere(scene);
 scene.traverse(o=>{
  if((!o.isMesh&&!o.isPoints)||Array.isArray(o.material))return;
  const m=o.material;if(!m?.isMeshStandardMaterial&&!m?.isShaderMaterial)return;
  const flags={map:!!m.map,mapUv:'uv',normalMap:!!m.normalMap,normalMapUv:'uv',normalMapTangentSpace:!!m.normalMap,roughnessMap:!!m.roughnessMap,roughnessMapUv:'uv',vertexColors:!!m.vertexColors,vertexAlphas:!!m.vertexColors&&o.geometry.attributes.color?.itemSize===4,instancing:!!o.isInstancedMesh,instancingColor:!!o.instanceColor,doubleSided:m.side===T.DoubleSide,alphaTest:m.alphaTest>0,alphaToCoverage:m.alphaToCoverage,opaque:!m.transparent,clearcoat:!!m.clearcoat};
  const library=m.isShaderMaterial?m:m.isMeshPhysicalMaterial?T.ShaderLib.physical:T.ShaderLib.standard;
  const s={vertexShader:library.vertexShader,fragmentShader:library.fragmentShader,uniforms:{}};m.onBeforeCompile(s);
  const key=JSON.stringify(flags)+s.vertexShader+s.fragmentShader;if(tested.has(key))return;tested.add(key);
  const captured={};const gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
  const name=spec.id+'-'+o.name.replace(/[^a-zA-Z0-9]+/g,'_')+'-'+result.length;
  new WebGLProgram({getContext:()=>gl},name,{...base,...flags,shaderType:m.type,shaderName:name.replaceAll('-','_'),defines:m.defines,vertexShader:s.vertexShader,fragmentShader:s.fragmentShader},{});
  result.push({name,...captured});
 });
}
console.log(JSON.stringify(result));
