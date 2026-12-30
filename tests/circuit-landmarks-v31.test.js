import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {planCircuitLandmarks,createCircuitLandmarks} from '../src/circuit-landmarks-v31.js';

const routes=CIRCUITS.slice(1);
const distance=(track,x,z)=>Math.min(...track.samples.map((p,i)=>{const q=track.samples[(i+1)%track.n],dx=q.x-p.x,dz=q.z-p.z,t=Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-p.x-t*dx,z-p.z-t*dz);}));
test('all crafted sites are deterministic, terrain grounded and outside every race branch',()=>{
 for(const spec of routes){
  const track=makeCircuitRoute(spec),w=createCircuitWorld(new T.Scene(),track,spec),ground=terrainHeightSampler(w.terrain);
  const sites=planCircuitLandmarks(track,spec,{ground});assert.deepEqual(sites,planCircuitLandmarks(track,spec,{ground}));
  assert(sites.length>=15,spec.id+' sparse landmark coverage '+sites.length);
  assert(new Set(sites.map(p=>p.type)).size>=3,spec.id+' landmark variety');
  for(let i=0;i<sites.length;i++){const p=sites[i];assert(distance(track,p.x,p.z)>=track.width/2+p.r+1.6-1e-6,spec.id+' road overlap');assert(ground.within(p.x,p.z,p.r));assert(ground(p.x,p.z)>.025);for(let j=0;j<i;j++){const q=sites[j];assert(Math.hypot(p.x-q.x,p.z-q.z)>p.r+q.r);}}
  const mobile=planCircuitLandmarks(track,spec,{ground,mobile:true});assert(mobile.length<=sites.length+1);assert(mobile.length>=12);
  if(sites[0])assert(!planCircuitLandmarks(track,spec,{ground,reserved:[sites[0]]}).some(p=>Math.hypot(p.x-sites[0].x,p.z-sites[0].z)<p.r+sites[0].r+1.3));
 }
});
test('each biome has real instanced geometry within a small draw and triangle budget',()=>{
 for(const spec of routes){const t=makeCircuitRoute(spec),group=new T.Group(),tex=new T.Texture(),x=createCircuitLandmarks(group,t,spec,{ground:()=>3,landTextures:{grass:tex,rock:tex,sand:tex,plaster:tex,roof:tex,pavers:tex}});assert(x.stats.instances>400);assert(x.stats.triangles<120000,spec.id+' triangle budget '+x.stats.triangles);assert(x.stats.draws<=20);assert(group.children.every(c=>c.isInstancedMesh&&c.boundingSphere?.radius>0));x.update(1);}
});
test('Cascade and unknown biomes retain their original authored world',()=>{
 const x=createCircuitLandmarks(new T.Group(),{samples:[{}]},CIRCUITS[0]);assert.deepEqual(x.reservations,[]);assert.equal(x.stats.instances,0);
});
