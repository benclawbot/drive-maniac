import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';import {addBarriers} from '../src/barriers.js';
const data=JSON.parse(fs.readFileSync(new URL('../assets/cascade-barriers.json',import.meta.url)));
const road=JSON.parse(fs.readFileSync(new URL('../assets/cascade-road.json',import.meta.url)));
test('Wider kerbs extend outward without changing original traffic width',()=>{
 for(const d of Object.values(data.curbs)){
  assert.equal(d.quads.length,900);
  for(let i=0;i<900;i++){
   const p=road[i],a=d.vertices[i*2],b=d.vertices[i*2+1];
   assert.ok(Math.abs(Math.hypot(a[0]-p[0],a[2]-p[2])-4.73)<.001);
   assert.ok(Math.abs(Math.hypot(b[0]-p[0],b[2]-p[2])-5.88)<.001);
  }
 }
});
test('Closed rails have finite vertices and every edge belongs to two faces',()=>{for(const d of Object.values(data.meshes)){
 const edges=new Map();for(const f of d.quads){for(let i=0;i<4;i++){const a=f[i],b=f[(i+1)%4];const k=[Math.min(a,b),Math.max(a,b)].join(':');edges.set(k,(edges.get(k)||0)+1);}}
 assert.ok([...edges.values()].every(n=>n===2));assert.ok(d.vertices.every(v=>v.every(Number.isFinite)));
}});
test('Posts, reflectors and curb seams use three GPU instanced batches',()=>{const root=new T.Group(),m=new T.MeshStandardMaterial();const {items,detail}=addBarriers(root,data,{deck:m,red:m,white:m});assert.equal(items.length,7);assert.equal(detail.length,3);assert.equal(detail.reduce((t,o)=>t+o.count,0),1050);assert.ok(detail.every(o=>o.isInstancedMesh));});
