import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {buildHorizonTerrain} from '../src/circuit-horizon.js';
import {naturalMaterial} from '../src/land-material.js';
import {createCircuitLandmarks} from '../src/circuit-landmarks-v31.js';
import {installSceneryRelief} from '../src/scenery-relief-v37.js';
const keys=['rock','grass','sand','biomeBase','biomeAccent','plaster','roof','pavers'];
const maps=Object.fromEntries(keys.flatMap(k=>[[k,new T.Texture()],[k+'Relief',new T.Texture()]]));
const mkShader=()=>({uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:['#include <color_fragment>','#include <map_fragment>','#include <roughnessmap_fragment>','#include <metalnessmap_fragment>','#include <normal_fragment_maps>'].join('\n')});
const run=m=>{const shader=mkShader();m.onBeforeCompile(shader);return shader;};
test('all packed maps exist and source/derivative digests match their reproducible CC0 provenance',()=>{
 const root=new URL('../assets/pbr/',import.meta.url),meta=JSON.parse(fs.readFileSync(new URL('ground-v31/relief-v37-sources.json',root)));
 assert.equal(meta.length,13);let bytes=0;
 for(const q of meta){const src=fs.readFileSync(new URL(q.source,root)),file=fs.readFileSync(new URL('ground-v31/'+q.filename,root));bytes+=file.length;assert.equal(createHash('sha256').update(src).digest('hex'),q.source_sha256);assert.equal(createHash('sha256').update(file).digest('hex'),q.derived_sha256);assert.equal(file.readUInt32BE(16),256);assert.equal(file.readUInt32BE(20),256);assert.equal(file[25],6);assert(q.license.includes('CC0'));assert(q.channels.includes('roughness'));}
 assert(bytes<2.4e6);
});
test('every generated terrain and its horizon retain geometry but add exactly 4 packed samples',()=>{
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec),w=createCircuitWorld(new T.Scene(),track,spec,{landTextures:maps});
  const base=createCircuitWorld(new T.Scene(),track,spec,{landTextures:{rock:maps.rock,grass:maps.grass,sand:maps.sand,biomeBase:maps.biomeBase,biomeAccent:maps.biomeAccent,plaster:maps.plaster,roof:maps.roof,pavers:maps.pavers}});
  assert.deepEqual(w.terrain.geometry.attributes.position.array,base.terrain.geometry.attributes.position.array,spec.id+' terrain must remain exact');
  assert.deepEqual(w.road.geometry.attributes.position.array,base.road.geometry.attributes.position.array,spec.id+' road must remain exact');
  const s=run(w.terrain.material),f=s.fragmentShader;
  assert.equal((f.match(/texture2D\(dmRelief(?:Rock|Base|Accent),/g)||[]).length,4);
  assert(f.includes('dmGroundBakedNormal'));assert(f.includes('dmGroundNoise'));assert(f.includes('dmGroundBakedFacies.a'));assert.equal(s.uniforms.dmReliefBase.value,maps.biomeBaseRelief);
  assert(!run(base.terrain.material).fragmentShader.includes('uniform sampler2D dmReliefRock'));
  const horizon=buildHorizonTerrain(w.terrain,spec);assert(horizon.geometry||horizon.attributes||horizon.positions||horizon.mesh);
  assert(!run(w.road.material).fragmentShader.includes('dmGroundBakedNormal'));
 }
});
test('original Cascade uses matching baked scans without replacing existing albedo/erosion pipeline',()=>{
 for(const terrain of [false,true]){
  const m=new T.MeshStandardMaterial();naturalMaterial(m,{...maps,detail:new T.Texture(),erosion:new T.Texture()},terrain);const s=run(m),f=s.fragmentShader;
  assert.equal((f.match(/texture2D\(dmRelief(?:Rock|Base|Accent),/g)||[]).length,4);
  assert(f.includes('dmBakedNormal'));assert(f.includes('dmBakedFacies.a'));assert(f.includes('bsTile'));assert.equal(s.uniforms.dmReliefRock.value,maps.rockRelief);
  if(terrain)assert(f.includes('dmErosionTone'));
 }
});
test('fallback landmark and legacy prop relief requires only one sample and retains true scan normals',()=>{
 const world=createCircuitLandmarks(new T.Group(),makeCircuitRoute(CIRCUITS[3]),CIRCUITS[3],{ground:()=>3,landTextures:maps});assert(world.stats.landmarks>0);
 const group=new T.Group();createCircuitLandmarks(group,makeCircuitRoute(CIRCUITS[3]),CIRCUITS[3],{ground:()=>3,landTextures:maps});
 const plaster=group.children.find(c=>c.name==='Crafted landmark box|plaster');assert(plaster);const f=run(plaster.material).fragmentShader;assert(f.includes('dmLandBaked.a'));assert.equal((f.match(/texture2D\(dmLandBakedPack,/g)||[]).length,1);
 const m=new T.MeshStandardMaterial({map:maps.rock});assert(installSceneryRelief(m,maps));const s=run(m);assert.equal(s.uniforms.dmPropRelief.value,maps.rockRelief);assert.equal((s.fragmentShader.match(/texture2D\(dmPropRelief,/g)||[]).length,1);
 const scanned=new T.MeshStandardMaterial({map:maps.rock,normalMap:new T.Texture()});assert.equal(installSceneryRelief(scanned,maps),false);
});
