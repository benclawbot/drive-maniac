import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {installRaceSurfaceFinish,FINISH_PROFILES} from '../src/race-surface-pbr.js';
import {makeKerbMaterial} from '../src/rounded-kerbs.js';
const base={numSunLights:0,numDirLights:1,numSpotLights:0,numSpotLightMaps:0,numRectAreaLights:0,numPointLights:0,numHemiLights:1,numSunLightShadows:0,numDirLightShadows:0,numSpotLightShadowsWithMaps:0,numSpotLightShadows:0,numPointLightShadows:0,numLightProbeGrids:0,numClippingPlanes:0,numClipIntersection:0,precision:'highp',vertexNormals:true,toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,rendererExtensionParallelShaderCompile:false,hasPositionAttribute:true,envMap:true,envMapPMREM:true,envMapSize:256,envMapMaxLod:8,envMapMode:T.CubeUVReflectionMapping,useFog:true,fog:true,fogExp2:true,opaque:true};
const scans={aggregate:new T.Texture(),metal:new T.Texture(),wood:new T.Texture()},output=[];
for(const kind of Object.keys(FINISH_PROFILES))for(const instance of [false,true]){
 const m=kind==='kerb'?makeKerbMaterial(false):new T.MeshStandardMaterial({name:kind});
 installRaceSurfaceFinish(m,scans,kind);
 const s={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};m.onBeforeCompile(s);
 const captured={},gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
 const name=kind+'-'+(instance?'instance':'mesh');
 new WebGLProgram({getContext:()=>gl},name,{...base,instancing:instance,clearcoat:kind==='kerb',shaderType:m.type,shaderName:name,defines:m.defines,vertexColors:kind==='kerb',vertexShader:s.vertexShader,fragmentShader:s.fragmentShader},{});
 output.push({name,...captured});
}
console.log(JSON.stringify(output));
