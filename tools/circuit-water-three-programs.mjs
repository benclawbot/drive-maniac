import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {addAtmosphere} from '../src/atmosphere.js';
const spec=CIRCUITS.find(s=>s.biome==='island'),scene=new T.Scene(),track=makeCircuitRoute(spec);
createCircuitWorld(scene,track,spec,{mobile:true});addAtmosphere(scene);
const mat=scene.getObjectByName('island animated water').material,s={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
mat.onBeforeCompile(s);
const base={precision:'highp',vertexNormals:true,toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,rendererExtensionParallelShaderCompile:false,hasPositionAttribute:true,vertexColors:true,opaque:false,fog:true,useFog:true,fogExp2:true,envMap:true,envMapPMREM:true,envMapSize:256,envMapMaxLod:8,envMapMode:T.CubeUVReflectionMapping,
 numSunLights:0,numDirLights:1,numSpotLights:0,numSpotLightMaps:0,numRectAreaLights:0,numPointLights:0,numHemiLights:1,numSunLightShadows:0,numDirLightShadows:0,numSpotLightShadowsWithMaps:0,numSpotLightShadows:0,numPointLightShadows:0,numLightProbeGrids:0,numClippingPlanes:0,numClipIntersection:0};
const variants=[
 ['direct-sun',{}],['direct-rain',{numDirLightShadows:1,shadowMapEnabled:true,shadowMapType:T.PCFShadowMap}],['direct-night',{numDirLightShadows:1,numSpotLights:10,shadowMapEnabled:true,shadowMapType:T.PCFShadowMap}],
 ['hdr-sun',{toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace}],['hdr-night',{toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace,numSpotLights:12,numDirLightShadows:1,shadowMapEnabled:true,shadowMapType:T.PCFShadowMap}],
 ['direct-no-env',{envMap:false}],['hdr-no-env',{envMap:false,toneMapping:T.NoToneMapping,outputColorSpace:T.LinearSRGBColorSpace}]
];
const result=[];
for(const [name,flags] of variants){
 const captured={},gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
 const params={...base,...flags,shaderType:mat.type,shaderName:'circuit_water',defines:mat.defines,vertexShader:s.vertexShader,fragmentShader:s.fragmentShader};
 new WebGLProgram({getContext:()=>gl},name,params,{});
 result.push({name:'circuit-water-v37-'+name,...captured});
}
console.log(JSON.stringify(result));
