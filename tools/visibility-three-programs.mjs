// Ask Three's real WebGLProgram to generate fully expanded GLSL source. The
// interception only captures it; the native Mesa GLES harness compiles/links.
import fs from 'node:fs';
import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {makeKerbMaterial} from '../src/rounded-kerbs.js';
import {createSeasonResponse} from '../src/weather-detail.js';
import {addAtmosphere} from '../src/atmosphere.js';
import {createOceanMaterial} from '../src/ocean-material.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {leafMaterial} from '../src/foliage.js';
import {makeNatureMotion} from '../src/nature-motion.js';
import {tuneCarFinish} from '../src/car-finish.js';
import {tuneRoadSurface} from '../src/road-surface.js';
import {naturalMaterial} from '../src/land-material.js';
import {prepareHeroRoute} from '../src/hero-route.js';
const lights={numSunLights:0,numDirLights:1,numSpotLights:0,numSpotLightMaps:0,numRectAreaLights:0,numPointLights:0,numHemiLights:1,numSunLightShadows:0,numDirLightShadows:0,numSpotLightShadowsWithMaps:0,numSpotLightShadows:0,numPointLightShadows:0,numLightProbeGrids:0,numClippingPlanes:0,numClipIntersection:0};
const base={...lights,precision:'highp',vertexNormals:true,toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,rendererExtensionParallelShaderCompile:false,hasPositionAttribute:true,envMap:false,opaque:false};
const variants={
 plain:{},
 environment:{envMap:true,envMapPMREM:true,envMapSize:256,envMapMaxLod:8,envMapMode:T.CubeUVReflectionMapping},
 night:{envMap:true,envMapPMREM:true,envMapSize:256,envMapMaxLod:8,envMapMode:T.CubeUVReflectionMapping,numSpotLights:10,numDirLightShadows:1,shadowMapEnabled:true,shadowMapType:T.PCFShadowMap}
};
const leaf=new T.MeshStandardMaterial({name:'Leaf shade 4'});leafMaterial(leaf,new T.Texture());makeNatureMotion().wind(leaf,.037);
const paint=new T.MeshPhysicalMaterial({name:'Runtime Scarlet / clearcoated race livery',side:T.DoubleSide});tuneCarFinish(paint);
const tire=new T.MeshPhysicalMaterial({name:'Runtime Restored rubber',side:T.DoubleSide});tuneCarFinish(tire);
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
const textures=Object.fromEntries(['rock','grass','sand','detail','erosion'].map(k=>[k,new T.Texture()]));
const rock=new T.MeshPhysicalMaterial({name:'Weathered layered stone',side:T.DoubleSide});naturalMaterial(rock,textures,false);
const terrain=new T.MeshStandardMaterial({name:'Hero terrain vertex color',side:T.DoubleSide,vertexColors:true});naturalMaterial(terrain,textures,true);
const mapFlags={map:true,mapUv:'uv',normalMap:true,normalMapTangentSpace:true,normalMapUv:'uv',roughnessMap:true,roughnessMapUv:'uv',doubleSided:true,opaque:true};
const makeRoad=(span,physical=true,variant=true)=>{
 const Ctor=physical?T.MeshPhysicalMaterial:T.MeshStandardMaterial;
 const road=new Ctor({name:'Scanned asphalt',side:T.DoubleSide,map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()});
 const geom=new T.PlaneGeometry(4,4,1,1);
 tuneRoadSurface(new T.Mesh(geom,road),track,variant?{texture:new T.CubeTexture(),position:new T.Vector3(),field:new T.Texture(),detail:new T.Texture(),lightField:new T.Texture()}:null,span);
 return road;
};
const ocean=createOceanMaterial({value:0});
const cases=[
 ['kerb-scarlet',makeKerbMaterial(false),{vertexColors:true,clearcoat:true,opaque:true}],
 ['kerb-ivory',makeKerbMaterial(true),{vertexColors:true,clearcoat:true,opaque:true}],
 ['ocean',ocean,{vertexColors:true,opaque:false}],
 ['leaf',leaf,{map:true,mapUv:'uv',vertexColors:true,instancing:true,doubleSided:true,opaque:true,alphaTest:true}],
 ['car-paint',paint,{instancing:true,instancingColor:true,doubleSided:true,clearcoat:true,opaque:true}],
 ['car-paint-map',paint,{instancing:true,instancingColor:true,doubleSided:true,clearcoat:true,opaque:true,map:true,mapUv:'uv'}],
 ['car-tire',tire,{instancing:true,doubleSided:true,opaque:true}],
 ['land-rock',rock,{instancing:true,doubleSided:true,opaque:true}],
 ['land-terrain',terrain,{vertexColors:true,doubleSided:true,opaque:true}],
 ['road',makeRoad(null),mapFlags],
 ['road-ramp',makeRoad({startIndex:960,endIndex:961,stunt:true},false),mapFlags],
 ['road-hazard',makeRoad({startIndex:960,endIndex:961,stunt:false},false),mapFlags],
 ['road-missing-atlas',makeRoad(null,true,false),mapFlags]
];
const root=new T.Group();for(const [kind,material] of cases){const m=new T.Mesh(new T.BoxGeometry(),material);if(kind.startsWith('car'))m.name='high body';root.add(m);}createSeasonResponse(root); createBridgeVisibility(root,track); addAtmosphere(root);
const result=[];
for(const [kind,m,objectFlags] of cases){
 const library=m.isMeshPhysicalMaterial?T.ShaderLib.physical:T.ShaderLib.standard;
 const s={vertexShader:library.vertexShader,fragmentShader:library.fragmentShader,uniforms:{}};
 m.onBeforeCompile(s);
 for(const [name,flags] of Object.entries(variants)){
  const captured={};
  const gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
  const params={...base,...objectFlags,...flags,useFog:true,fog:true,fogExp2:true,shaderType:m.type,shaderName:kind.replaceAll('-','_'),defines:m.defines,vertexShader:s.vertexShader,fragmentShader:s.fragmentShader};
  new WebGLProgram({getContext:()=>gl},kind+'-'+name,params,{});
  result.push({name:kind+'-'+name,...captured});
 }
}
console.log(JSON.stringify(result));
