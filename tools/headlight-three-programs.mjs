// Capture fully expanded shaders from the actual Three material hooks.
// Native GLES then compiles/links this exact source, not a mock string.
import fs from 'node:fs';
import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {createHeadlights} from '../src/headlights.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {tuneRoadSurface} from '../src/road-surface.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {createSeasonResponse} from '../src/weather-detail.js';
import {addAtmosphere} from '../src/atmosphere.js';
import {getCircuit,makeCircuitRoute} from '../src/circuit-catalog.js';
import {installDirtSurfaceShader} from '../src/circuit-surfaces.js';
import {makeKerbMaterial} from '../src/rounded-kerbs.js';

const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
track.stuntGap=true;
const scene=new T.Scene(),road=new T.MeshPhysicalMaterial({name:'Scanned asphalt',map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()}),ramp=road.clone(),kerb=makeKerbMaterial(false);
const cases=[['road',road,{}],['ramp',ramp,{}],['kerb',kerb,{instancing:true,vertexColors:true,clearcoat:true}],['gravel',new T.MeshStandardMaterial({name:'Scanned loose gravel',map:new T.Texture()}),{}],['mixed-dirt',new T.MeshStandardMaterial({name:'Scanned asphalt mixed',map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()}),{}]];
for(const [name,m] of cases){
 let geo=new T.PlaneGeometry(4,4),r=track;
 if(name==='mixed-dirt'){
  r=makeCircuitRoute(getCircuit('vineyard'));const p=[],uv=[],idx=[];
  for(const a of r.samples)for(let j=0;j<5;j++){const l=(j/4-.5)*r.width;p.push(a.x+a.nx*l,a.y+a.bank*l,a.z+a.nz*l);uv.push(a.x*.4,a.z*.4);}
  for(let i=0;i<r.n;i++)for(let k=0;k<4;k++){const a=i*5+k,b=((i+1)%r.n)*5+k;idx.push(a,b,a+1,a+1,b,b+1);}
  geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
 }
 const mesh=new T.Mesh(geo,m);scene.add(mesh);
 if(name==='road'||name==='ramp'||name==='mixed-dirt')tuneRoadSurface(mesh,r,{field:new T.Texture(),detail:new T.Texture(),lightField:new T.Texture(),texture:new T.CubeTexture(),position:new T.Vector3()},name==='ramp'?{startIndex:960,endIndex:961,stunt:true}:null);
 if(name==='mixed-dirt'&&!installDirtSurfaceShader(m,mesh,r,{sand:new T.Texture()}))throw Error('mixed dirt hook missing');
}
const headlights=createHeadlights(scene,10);headlights.installReceivers(scene);
createSeasonResponse(scene);createBridgeVisibility(scene,track);addAtmosphere(scene);
const base={numSunLights:0,numDirLights:1,numSpotLights:0,numSpotLightMaps:0,numRectAreaLights:0,numPointLights:0,numHemiLights:1,numSunLightShadows:0,numDirLightShadows:0,numSpotLightShadowsWithMaps:0,numSpotLightShadows:0,numPointLightShadows:0,numLightProbeGrids:0,numClippingPlanes:0,numClipIntersection:0,precision:'highp',vertexNormals:true,toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,rendererExtensionParallelShaderCompile:false,hasPositionAttribute:true,envMap:true,envMapPMREM:true,envMapSize:256,envMapMaxLod:8,envMapMode:T.CubeUVReflectionMapping,useFog:true,fog:true,fogExp2:true,opaque:true};
const output=[];
for(const [name,m,flags] of cases){
 const library=m.isMeshPhysicalMaterial?T.ShaderLib.physical:T.ShaderLib.standard,s={vertexShader:library.vertexShader,fragmentShader:library.fragmentShader,uniforms:{}};m.onBeforeCompile(s);
 if(!s.uniforms.dmHeadlightCount)throw Error(name+' lacks actual headlight shader');if(name==='mixed-dirt'&&!s.uniforms.dmDirtScan)throw Error('dirt hook composition lost');
 for(const count of [0,10,12]){
  const captured={},id=name+'-lights'+count;
  const gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
  new WebGLProgram({getContext:()=>gl},id,{...base,...flags,numSpotLights:count,shaderType:m.type,shaderName:id.replaceAll('-','_'),defines:m.defines,map:!!m.map,mapUv:'uv',normalMap:!!m.normalMap,normalMapUv:'uv',normalMapTangentSpace:!!m.normalMap,roughnessMap:!!m.roughnessMap,roughnessMapUv:'uv',vertexShader:s.vertexShader,fragmentShader:s.fragmentShader},{});
  output.push({name:id,...captured});
 }
}
console.log(JSON.stringify(output));
