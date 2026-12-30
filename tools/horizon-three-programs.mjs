// Actual V31 horizon programs through Three's material/sun/atmosphere hooks.
// The native Mesa GLES compiler/driver validates the expanded shader source.
import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';
import {WebGLPrograms} from 'three/src/renderers/webgl/WebGLPrograms.js';
import {WebGLLights} from 'three/src/renderers/webgl/WebGLLights.js';
import {getCircuit,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {createCircuitHorizon} from '../src/circuit-horizon.js';
import {createSeasonResponse} from '../src/weather-detail.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {addAtmosphere} from '../src/atmosphere.js';
const ext={has:()=>false},renderer={getRenderTarget:()=>null,state:{buffers:{depth:{getReversed:()=>false}}},toneMapping:T.ACESFilmicToneMapping,outputColorSpace:T.SRGBColorSpace,shadowMap:{enabled:true,type:T.PCFShadowMap}};
const parameters=WebGLPrograms(renderer,{get:t=>t},ext,{precision:'highp',getMaxPrecision:p=>p,logarithmicDepthBuffer:false},{},{numPlanes:0,numIntersection:0});
const tex=Object.fromEntries(['grass','rock','sand','detail','erosion'].map(k=>[k,new T.Texture()]));
const result=[],seen=new Set(),pmrem=new T.Texture();pmrem.mapping=T.CubeUVReflectionMapping;pmrem.isPMREMTexture=true;pmrem.mipmaps=Array.from({length:9},(_,i)=>({width:256>>i,height:256>>i}));
for(const id of ['vineyard','neon','island']){
 const spec=getCircuit(id),track=makeCircuitRoute(spec),scene=new T.Scene();const sun=new T.DirectionalLight(0xffd6a0,3.25);sun.castShadow=true;scene.add(sun,sun.target,new T.HemisphereLight(0xb7d7ff,0x3f4a30,.79));scene.environment=pmrem;
 const world=createCircuitWorld(scene,track,spec,{landTextures:tex,scan:{map:new T.Texture()},roadProbe:{field:new T.Texture(),detail:new T.Texture()},mobile:true}),h=createCircuitHorizon(scene,track,spec,{terrain:world.terrain,bounds:world.bounds,mobile:true});createSeasonResponse(scene);if(track.crossings?.length)createBridgeVisibility(scene,track);addAtmosphere(scene);
 for(const mode of ['direct','hdr-composer']){
  renderer.getRenderTarget=()=>mode==='direct'?null:{isXRRenderTarget:false,texture:{colorSpace:T.LinearSRGBColorSpace}};
  const lightObjects=[];scene.traverseVisible(o=>{if(o.isLight)lightObjects.push(o);});const shadows=lightObjects.filter(o=>o.castShadow),lights=WebGLLights(ext);lights.setup(lightObjects);
  const meshes=[h.sky];h.root.traverse(o=>{if(o.isMesh)meshes.push(o);});
  for(const o of meshes){
   const m=o.material,p=parameters.getParameters(m,lights.state,shadows,scene,o,[]);p.uniforms=parameters.getUniforms(m);m.onBeforeCompile(p,renderer);
   const name=(id+'_'+mode+'_'+o.name).replace(/[^a-zA-Z0-9_]+/g,'_');p.shaderName=name;
   const captured={},gl={VERTEX_SHADER:0x8B31,FRAGMENT_SHADER:0x8B30,createProgram:()=>({}),createShader:kind=>({kind}),shaderSource:(shader,source)=>{captured[shader.kind===0x8B31?'vertex':'fragment']=source;},compileShader(){},attachShader(){},bindAttribLocation(){},linkProgram(){}};
   new WebGLProgram({getContext:()=>gl},name,p,{});
   const key=captured.vertex.replace(/#define SHADER_NAME .*\n/g,'')+captured.fragment.replace(/#define SHADER_NAME .*\n/g,'');
   if(seen.has(key))continue;seen.add(key);result.push({name,...captured});
  }
 }
}
console.log(JSON.stringify(result));
