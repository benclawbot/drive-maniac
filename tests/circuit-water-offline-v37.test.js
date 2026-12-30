import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import * as T from 'three';import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {circuitWaterBakePath,preloadCircuitWater,decodeCircuitWaterBake,selectCircuitWaterBake,circuitWaterIdentity} from '../src/ocean-material.js';
const wet=CIRCUITS.filter(circuitWaterBakePath),data=spec=>readFileSync(new URL('../assets/runtime/circuit-water-v37/'+spec.id+'.bin',import.meta.url));
function build(spec,track,mobile,bakedWater){
 const scene=new T.Scene(),t=performance.now(),world=createCircuitWorld(scene,track,spec,{mobile,skipLightingBake:true,bakedWater}),ms=performance.now()-t;
 const water=scene.getObjectByName(spec.biome+' animated water'),shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};water.material.onBeforeCompile(shader);
 return {world,water,ms,atlas:shader.uniforms.dmCircuitBed.value.image.data,mask:water.geometry.attributes.color.array};
}
test('all five selected wet asset binaries are small and byte-exact across the actual two mesh profiles',()=>{
 let total=0;const rows=[];
 for(const spec of wet){const bytes=data(spec),decoded=decodeCircuitWaterBake(bytes,spec),track=makeCircuitRoute(spec);assert.ok(decoded,spec.id);total+=bytes.length;
  for(const mobile of [true,false]){const live=build(spec,track,mobile,null),baked=build(spec,track,mobile,decoded);
   assert.equal(live.world.waterBake,'custom-once');assert.equal(baked.world.waterBake,'offline');
   assert.equal(baked.water.userData.bathymetrySource,'offline');assert.deepEqual(baked.atlas,live.atlas);assert.deepEqual(baked.mask,live.mask);
   assert.equal(decoded.header.identity,circuitWaterIdentity(track,baked.world.terrain,baked.world.bounds,baked.water.position.y));
   rows.push({id:spec.id,mobile,bytes:bytes.length,runtimeWorldMs:Math.round(live.ms),offlineWorldMs:Math.round(baked.ms)});
  }
 }assert.equal(wet.length,5);assert.ok(total<1e6);console.log('Water packages total',total,'exact byte/two-profile checks',rows);
});
test('corrupt, wrong track, missing, malformed and timed-out binary assets are rejected with no startup failure',async()=>{
 const spec=wet[0],bytes=data(spec);assert.equal(decodeCircuitWaterBake(bytes,wet[1]),null);
 const truncated=bytes.subarray(0,-1),flipped=Buffer.from(bytes);flipped[flipped.length-5]^=128;
 assert.equal(decodeCircuitWaterBake(truncated,spec),null);assert.equal(decodeCircuitWaterBake(flipped,spec),null);assert.equal(decodeCircuitWaterBake(new Uint8Array(12),spec),null);
 const requested=[];const good=await preloadCircuitWater(spec,{fetcher:async url=>{requested.push(String(url));return {ok:true,arrayBuffer:async()=>bytes};}});
 assert.ok(good);assert.equal(requested.length,1);assert.ok(requested[0].includes(spec.id+'.bin'));
 assert.equal(await preloadCircuitWater(spec,{fetcher:async()=>({ok:false})}),null);
 assert.equal(await preloadCircuitWater(spec,{fetcher:async()=>({ok:true,arrayBuffer:async()=>flipped})}),null);
 assert.equal(await preloadCircuitWater(spec,{fetcher:()=>new Promise(()=>{}),timeoutMs:2}),null);
 assert.equal(await preloadCircuitWater(CIRCUITS.find(s=>s.id==='vineyard'),{fetcher:async()=>{throw Error('dry track fetched');}}),null);
 assert.equal(circuitWaterBakePath({...spec,id:'custom-river'}),null);
});
test('actual changed route, terrain extent, level or geometry must not use stale precomputed water',()=>{
 const spec=wet[0],track=makeCircuitRoute(spec),decoded=decodeCircuitWaterBake(data(spec),spec),base=build(spec,track,true,decoded),b=base.world.bounds,y=base.water.position.y,g=base.water.geometry.parameters;
 const select=(t,terrain,bb,y0)=>selectCircuitWaterBake(decoded,t,terrain,bb,y0,true,g.width,g.height,g.widthSegments);
 assert.ok(select(track,base.world.terrain,b,y));
 const changed={...track,samples:track.samples.map((p,i)=>i===20?{...p,y:p.y+.001}:p)};assert.equal(select(changed,base.world.terrain,b,y),null);
 assert.equal(select(track,base.world.terrain,{...b,rx:b.rx+.001},y),null);assert.equal(select(track,base.world.terrain,b,y+.001),null);
 const geom=base.world.terrain.geometry.clone(),p=geom.attributes.position;p.setY(100,p.getY(100)+.001);assert.equal(select(track,{geometry:geom},b,y),null);
 const fallback=build(spec,changed,true,decoded);assert.equal(fallback.world.waterBake,'custom-once');
});
