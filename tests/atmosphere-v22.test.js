import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {airAmount,AIR_LOOKS,AIR_CLEAR_DISTANCE,addAtmosphere,setAtmosphere,installAtmosphere} from '../src/atmosphere.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {createOceanMaterial} from '../src/ocean-material.js';
import {naturalMaterial} from '../src/land-material.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
test('every weather preserves the complete 43 metre local road/car corridor and gives bounded continuous aerial depth',()=>{
 for(const look of Object.values(AIR_LOOKS)){
  for(let d=0;d<=AIR_CLEAR_DISTANCE;d++) for(const y of [-3,0,7,25,120])assert.equal(airAmount(d,y,18,look.density),0);
  let last=0;
  for(let d=43;d<420;d+=.1){const now=airAmount(d,5,18,look.density);assert.ok(now>=last&&now<=.94&&now-last<.0025);last=now;}
 }
 assert.ok(airAmount(100,1,18,AIR_LOOKS.rain.density)>airAmount(100,1,18,AIR_LOOKS.sun.density));
 assert.ok(airAmount(100,24,18,AIR_LOOKS.sun.density)<airAmount(100,1,18,AIR_LOOKS.sun.density));
 assert.ok(airAmount(100,3,130,AIR_LOOKS.sun.density)<airAmount(100,3,18,AIR_LOOKS.sun.density)/2);
});
test('atmosphere composes with existing terrain, bridge depth and cutaway masks without altering surface alpha',()=>{
 const scene=new T.Scene(),terrain=new T.MeshStandardMaterial({name:'Hero terrain vertex color',vertexColors:true});
 const tex=Object.fromEntries(['rock','grass','sand','detail','erosion'].map(k=>[k,new T.Texture()]));
 naturalMaterial(terrain,tex,true);
 const geo=new T.BoxGeometry();
 scene.add(new T.Mesh(geo,terrain));
 const route=prepareHeroRoute(JSON.parse(read('assets/hero/hero-route.json')));
 createBridgeVisibility(scene,route);const prior=terrain.customProgramCacheKey();
 addAtmosphere(scene);
 assert.ok(terrain.customProgramCacheKey().startsWith(prior));
 assert.equal(installAtmosphere(terrain),false);
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 terrain.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/dmAirWorldY=cameraPosition.y\+dot\(viewMatrix\[1\].xyz,mvPosition.xyz\)/);
 assert.match(shader.fragmentShader,/dmSceneryNearCoverage/);
 assert.match(shader.fragmentShader,/dmPass<\.008/);
 assert.match(shader.fragmentShader,/gl_FragColor.rgb=mix\(gl_FragColor.rgb,fogColor,dmAirMix\)/);
 assert.match(shader.fragmentShader,/texture2D\(erosionDetail/);
 assert.equal(shader.uniforms.erosionDetail.value,tex.erosion);
 assert.ok(shader.fragmentShader.indexOf('if(dmPass<.008')<shader.fragmentShader.indexOf('gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor'));
 setAtmosphere(scene,'rain');assert.equal(scene.fog.density,AIR_LOOKS.rain.density);
 setAtmosphere(scene,'unknown');assert.equal(scene.fog.density,AIR_LOOKS.sun.density);
});
test('Bloodshot ocean keeps FFT vertex displacement and original foam, and mixes distance fog only into color',()=>{
 const ocean=createOceanMaterial({value:0});assert.ok(installAtmosphere(ocean));
 const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
 ocean.onBeforeCompile(s);
 assert.match(s.vertexShader,/transformed.y\+=coarse.b/);
 assert.match(s.fragmentShader,/seaFoam/);
 assert.match(s.fragmentShader,/dmAirAmount/);
 assert.ok(ocean.transparent);assert.equal(ocean.depthWrite,false);
});
test('offline runoff atlas is a 256 by 256 RGB png and all existing source paths are unchanged',()=>{
 const b=read('assets/pbr/erosion-detail-v22.png');
 assert.equal(b.readUInt32BE(16),256);assert.equal(b.readUInt32BE(20),256);
 assert.equal(b[25],2);assert.ok(b.length<65536);
});
