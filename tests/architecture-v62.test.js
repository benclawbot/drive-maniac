import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {installArchitectureFinish} from '../src/architecture-material-v62.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
const textures=Object.fromEntries(['rock','grass','sand','plaster','brickAlt','pavers','metal','roof'].map(k=>[k,new T.Texture()]));
const shaderFor=m=>{const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);return s;};
test('actual material roles sample scanned plaster and masonry at world scale, with roughness and relief',()=>{
 for(const key of ['tower','plaster','villageAnnex','warehouse','pagodaPlaster']){
  const m=new T.MeshStandardMaterial({color:0xffbb88,emissive:0x1a2134,emissiveIntensity:.25});
  assert(installArchitectureFinish(m,key,textures));assert.equal(m.map,textures.plaster);assert.equal(m.emissiveIntensity,0);
  const s=shaderFor(m);assert.equal(s.uniforms.dmArchExtra.value,textures.brickAlt);
  assert.match(s.vertexShader,/instanceMatrix\*dmArchPos/);assert.match(s.fragmentShader,/texture2D\(map,dmArchMetres\*\.71\)/);
  assert.match(s.fragmentShader,/texture2D\(dmArchExtra,dmArchMetres\*\.34\)/);
  assert.match(s.fragmentShader,/normal=normalize\(max\(abs\(dmArchDet\)/);
  assert.match(s.fragmentShader,/roughnessFactor=clamp\(mix\(roughnessFactor,dmArchDetail.z/);
 }
});
test('roof trim reads real pavers/metal instead of constant gray',()=>{
 const m=new T.MeshStandardMaterial();installArchitectureFinish(m,'towerTrim',textures);const s=shaderFor(m);
 assert.equal(m.map,textures.pavers);assert.equal(s.uniforms.dmArchExtra.value,textures.metal);assert.match(s.fragmentShader,/mix\(dmArchAlt,dmArchMain,dmArchTop\)/);
});
test('both lit and dark windows have framed reflective glass, night glow affects only lit panes',()=>{
 const night={value:0};
 for(const key of ['officeWindow','officeWindowDark','lobbyGlass','window']){
  const m=new T.MeshStandardMaterial();installArchitectureFinish(m,key,textures,night);const s=shaderFor(m);
  assert.equal(s.uniforms.dmArchNight,night);assert.match(s.fragmentShader,/diffuseColor.rgb=mix\(dmFrame,dmInterior\+dmReflection/);
  assert.match(s.fragmentShader,/mullion/);assert.match(s.fragmentShader,/metalnessFactor=mix\(\.13,\.38/);
  assert.equal(s.fragmentShader.includes('totalEmissiveRadiance*=dmGlassTint'),['officeWindow','lobbyGlass'].includes(key));
 }
 assert(!installArchitectureFinish(new T.MeshStandardMaterial(),'road',textures));
});
test('actual Neon Midnight tower, roof, both window types and lobby batches use richer material; night uniform updates',()=>{
 const spec=CIRCUITS.find(s=>s.biome==='neon'),scene=new T.Scene(),world=createCircuitWorld(scene,makeCircuitRoute(spec),spec,{landTextures:textures,skipLightingBake:true});
 const roles=new Map();world.group.traverse(o=>{if(o.isInstancedMesh&&o.material.userData.architectureFinish)roles.set(o.material.userData.architectureFinish,o);});
 for(const role of ['tower','towerTrim','officeWindow','officeWindowDark','lobbyGlass']){
  const o=roles.get(role);assert(o?.count>0,role);assert.equal(o.material.userData.architectureFinish,role);
 }
 const s=shaderFor(roles.get('officeWindow').material);world.setWeather('night');assert.equal(s.uniforms.dmArchNight.value,1);
 world.setWeather('sun');assert.equal(s.uniforms.dmArchNight.value,0);
});
