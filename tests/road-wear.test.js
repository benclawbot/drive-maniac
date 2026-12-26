import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';import {addRoadWear,batchKerbs} from '../src/road-wear.js';
const d=JSON.parse(fs.readFileSync(new URL('../assets/cascade-wear.json',import.meta.url)));
test('Road wear uses four actual GPU instancing batches and six static mesh layers',()=>{
 const root=new T.Group(),{layers,batches}=addRoadWear(root,d);
 assert.equal(batches.length,4);assert.equal(layers.length,6);assert.equal(batches.reduce((n,m)=>n+m.count,0),d.instances.length);assert.ok(batches.every(m=>m.isInstancedMesh&&m.boundingSphere.radius>0));assert.ok(layers.every(m=>m.geometry.attributes.position.count%3===0));assert.ok(d.instances.length>4000);
});
test('Kerb groups are merged to two draw calls without losing triangles',()=>{const n=900,ii=Array.from({length:n*6},(_,i)=>i),g=new T.BufferGeometry();batchKerbs(g,ii,n);assert.equal(g.groups.length,2);assert.equal(g.index.count,ii.length);assert.equal(new Set(g.index.array).size,ii.length);assert.equal(g.groups.reduce((c,x)=>c+x.count,0),ii.length);});
