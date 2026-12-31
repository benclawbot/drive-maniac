import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {createGarageLiveryController,garagePresetConfig} from '../src/garage-livery.js';
import {tuneCarFinish,createCarWeatherBinding} from '../src/car-finish.js';
import {bindLocalReflection} from '../src/local-reflections.js';
const base={numSunLights:0,numDirLights:1,numSpotLights:0,numSpotLightMaps:0,numRectAreaLights:0,numPointLights:0,numHemiLights:1,numSunLightShadows:0,numDirLightShadows:0,numSpotLightShadowsWithMaps:0,numSpotLightShadows:0,numPointLightShadows:0,numLightProbeGrids:0,numClippingPlanes:0,numClipIntersection:0,precision:'highp',vertexNormals:true,toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,rendererExtensionParallelShaderCompile:false,hasPositionAttribute:true,envMap:true,envMapPMREM:true,envMapSize:256,envMapMaxLod:8,envMapMode:T.CubeUVReflectionMapping,useFog:true,fog:true,fogExp2:true,opaque:true,instancing:true,instancingColor:true};
const output=[];
for(const name of ['gt3','paint','atlas','subaru','locked-supra','noninstanced-paint']){
 const m=new T.MeshPhysicalMaterial({name:'clearcoated race livery',map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture(),clearcoat:1});
 const masked=name==='atlas'||name==='subaru',locked=name==='locked-supra';
 if(masked||locked)m.name=locked?'PAINTMAIN':'source livery atlas';
 tuneCarFinish(m,{paint:!masked&&!locked,preserveOriginal:name!=='gt3',weatherOnly:masked||locked,maskedWeather:masked,weatherBinding:createCarWeatherBinding(name==='gt3'?10:1)});
 const engine=createGarageLiveryController(garagePresetConfig('retro'));engine.setArtwork(new T.Texture());
 if(!locked)engine.bindMaterial(m,{geometry:new T.BoxGeometry(),paintMask:name==='atlas'||name==='subaru'?new T.Texture():null,paintUVBounds:name==='subaru'?[.003,.003,.253,.253]:null});
 if(!process.argv.includes("--weather-only"))bindLocalReflection(m);
 const s={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};m.onBeforeCompile(s);
 const captured={},gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
 new WebGLProgram({getContext:()=>gl},name,{...base,instancing:name!=='noninstanced-paint',clearcoat:true,shaderType:m.type,shaderName:name,defines:m.defines,map:true,mapUv:'uv',normalMap:true,normalMapUv:'uv',normalMapTangentSpace:true,roughnessMap:true,roughnessMapUv:'uv',vertexShader:s.vertexShader,fragmentShader:s.fragmentShader},{});
 output.push({name,...captured});
}
console.log(JSON.stringify(output));
