import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as T from 'three';
import {tuneCarFinish} from '../src/car-finish.js';
import {naturalMaterial} from '../src/land-material.js';
const report=JSON.parse(fs.readFileSync(new URL('../tools/bloodshot-materials/bake-report.json',import.meta.url)));
test('actual native Bloodshot maps have verified dimensions, byte hashes and wrap continuity samples',()=>{
 let bytes=0;
 for(const k of ['asphalt','stone','paint']) {
  const b=fs.readFileSync(new URL('../assets/pbr/bloodshot-'+k+'-v1.png',import.meta.url));
  assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),512);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex'),report[k].sha256);
  for(const c of report[k].channels){assert.ok(c.std>5);assert.ok(c.seam_ratio.every(x=>x<1.65));}
  bytes+=b.length;
 }
 assert.ok(bytes<1.1*1024*1024);
});
test('car retains original livery image and weather and uses lacquer only for roughness',()=>{
 const m=new T.MeshPhysicalMaterial();m.name='clearcoated race livery';const originalMap=new T.Texture();m.map=originalMap;
 tuneCarFinish(m);
 const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);
 assert.equal(m.map,originalMap);assert.ok(s.uniforms.bloodLacquer.value);assert.ok(s.fragmentShader.includes('roughnessFactor+(dmLacquer.r-.5)'));assert.ok(s.fragmentShader.includes('clearcoatRoughness+(dmLacquer.b-.5)'));
});
test('stone retains scan uniforms and attenuates Bloodshot detail on beach and grass',()=>{
 const m=new T.MeshStandardMaterial();const textures=Object.fromEntries(['rock','grass','sand','detail'].map(k=>[k,new T.Texture()]));
 naturalMaterial(m,textures,true);
 const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};m.onBeforeCompile(s);
 assert.equal(s.uniforms.rockTex.value,textures.rock);assert.equal(s.uniforms.bloodStone.value,textures.detail);assert.ok(s.fragmentShader.includes('*(1.-beach)*(1.-slope)'));
});
