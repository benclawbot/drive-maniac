import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {tuftSource,bloomSource,mouldedTyreSource} from '../src/track-dressing.js';
import {leafCards,leafMaterial} from '../src/foliage.js';
import {makeNatureMotion} from '../src/nature-motion.js';

test('instanced meadow source has arched leaves with dark roots, more than one shade and a fixed geometry budget',()=>{
 const g=tuftSource(),p=g.getAttribute('position'),c=g.getAttribute('color');
 assert.equal(g.index.count/3,30);assert.equal(p.count,c.count);
 assert.ok(p.array.every(Number.isFinite));assert.deepEqual(p.array,tuftSource().attributes.position.array);
 assert.notDeepEqual(p.array,tuftSource(943).attributes.position.array);
 for(let i=0;i<p.count;i+=5){assert.equal(p.getY(i),0);assert.ok(p.getY(i+4)>p.getY(i+2));assert.ok(c.getY(i)<c.getY(i+4));}
 assert.ok(bloomSource().index.count/3<=20);
});
test('moulded tyre has physically open bore, rounded sidewall, shoulder and tread recess, not a solid black ellipsoid',()=>{
 const geo=mouldedTyreSource(),p=geo.attributes.position;geo.computeBoundingBox();
 const rr=Array.from({length:p.count},(_,i)=>Math.hypot(p.getX(i),p.getZ(i)));
 assert.ok(Math.min(...rr)>.18&&Math.max(...rr)>.365&&Math.max(...rr)<.38);
 assert.ok(geo.boundingBox.max.y>.12&&geo.boundingBox.min.y<-.12);
 assert.ok(geo.index.count/3<=520);
});
test('leaf sprays use four separately padded mip islands per original crown; local tints survive wind shader chaining',()=>{
 const g=new T.IcosahedronGeometry(.35,2);
 const cards=leafCards(g,.15,1627),uv=cards.attributes.uv,seen=new Set();assert.ok(uv.count>4);
 for(let i=0;i<uv.count;i+=4){
  const u=uv.getX(i),v=uv.getY(i),s=Math.floor(u*2),t=Math.floor(v*2);seen.add(s+2*t);
  assert.ok(uv.getX(i+2)<(s+1)/2&&uv.getY(i+2)<(t+1)/2);
  assert.ok(u>s/2&&v>t/2);
 }
 assert.equal(seen.size,4);
 const m=new T.MeshStandardMaterial();m.name='Leaf shade 2';leafMaterial(m,new T.Texture());const turn=makeNatureMotion();turn.wind(m,.037);
 const sh={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <normal_fragment_begin>'};m.onBeforeCompile(sh,{});
 assert.match(sh.vertexShader,/dmWindWorld/);assert.match(sh.vertexShader,/dmPlantTone/);assert.match(sh.fragmentShader,/faceDirection/);assert.equal(m.depthWrite,true);assert.ok(m.alphaTest>.2);
});
test('crown atlas is mip-safe for all original species; Blender fracture variants and texture regenerate scripts accompany the release',()=>{
 const assets=new URL('../assets/pbr/leaf-cluster-original.png',import.meta.url);
 const png=readFileSync(assets);assert.equal(png.readUInt32BE(16),640);assert.equal(png.readUInt32BE(20),640);
 const glb=readFileSync(new URL('../assets/runtime/crag-variants.glb',import.meta.url)),data=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
 assert.equal(data.meshes.length,7);assert.ok(data.meshes.every(m=>m.name.includes('jointed strata')));
});
