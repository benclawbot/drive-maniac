import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {createCircuitHorizon} from '../src/circuit-horizon.js';
import {createSeasonResponse,winterSurface} from '../src/weather-detail.js';

const load=async name=>{const b=fs.readFileSync(new URL('../assets/runtime/'+name,import.meta.url));return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;};
const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical.glb','hero-botanical-far.glb','hero-botanical-distant.glb','crag-variants.glb'].map(load));
const texture=new T.Texture(),landTextures={grass:texture,rock:texture,sand:texture},scan={map:texture,normalMap:texture,roughnessMap:texture};
function hook(m){const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};m.onBeforeCompile(s);return s;}
test('explicit season role resolves unnamed materials without including vehicle and glass',()=>{
 assert.equal(winterSurface('unknown','','earth'),'earth');
 assert.equal(winterSurface('unknown','','canopy'),'canopy');
 assert.equal(winterSurface('unknown','','invalid'),null);
 assert.equal(winterSurface('car','GT3 clearcoat paint','earth'),null);
 assert.equal(winterSurface('window','Glass','rock'),null);
});
for(const spec of CIRCUITS.slice(1))test(spec.id+' seasonal shader covers genuine foreground and distant terrain and actual vegetation LODs',()=>{
 const track=makeCircuitRoute(spec),scene=new T.Scene();
 const world=createCircuitWorld(scene,track,spec,{...{scan,landTextures,treesHigh,treesFar,treesDistant,crags},foliage:texture,mobile:true,skipLightingBake:true});
 const horizon=createCircuitHorizon(scene,track,spec,{terrain:world.terrain,bounds:world.bounds,landTextures,mobile:true});
 assert.equal(horizon.mesh.material,world.terrain.material);
 const roles=new Set(),installed=new Set(),meshes=[];
 scene.traverse(o=>{if(!o.isMesh)return;meshes.push(o);if(o.material?.userData?.weatherSurface)roles.add(o.material.userData.weatherSurface);});
 assert.ok(roles.has('earth')&&roles.has('canopy')&&(['neon','docks'].includes(spec.biome)||roles.has('meadow'))&&roles.has('bark')&&roles.has('trackside'),[...roles].join(','));
 const before=hook(world.terrain.material),response=createSeasonResponse(scene);
 assert.ok(response.materials>0);
 response.setWeather('snow');
 for(const o of meshes){
  const m=o.material; if(!m.userData?.weatherSurface||installed.has(m))continue;
  installed.add(m);
  const sh=hook(m);assert.equal(sh.uniforms.wxSeason,response.uniform,o.name);
  assert.equal(sh.uniforms.wxSeason.value,2);
  assert.match(sh.fragmentShader,/wxCoverage=smoothstep/);
  assert.doesNotMatch(sh.fragmentShader,/wxFall|wxWarm|wxUp<\.04/);
 }
 let after=hook(world.terrain.material);assert.equal((before.fragmentShader.match(/uniform sampler/g)||[]).length,(after.fragmentShader.match(/uniform sampler/g)||[]).length);
 response.setWeather('rain');assert.equal(after.uniforms.wxSeason.value,1);
 response.setWeather('sun');assert.equal(after.uniforms.wxSeason.value,0);
 assert.equal(scene.getObjectById(world.terrain.id).geometry,world.terrain.geometry);
 const afterMeshes=[];scene.traverse(o=>{if(o.isMesh)afterMeshes.push(o);});assert.deepEqual(afterMeshes,meshes,'no extra geometry or draw calls');
 const roadShader=hook(world.road.material);assert.equal(roadShader.uniforms.wxSeason,undefined,'surface-specific road weather remains independent');
 console.log(spec.id, 'tagged materials',installed.size,'all season materials',response.materials);
});
