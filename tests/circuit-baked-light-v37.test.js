import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {PACKED_LIGHT_FIELDS} from '../src/circuit-light-fields-v37.js';
import {bakeCircuitLighting,routeLightingKey,decodeCircuitLightField,preloadCircuitLighting,circuitLightFieldPath} from '../src/circuit-baked-light.js';
function fieldStats(a){let min=255,max=0,count=0;for(let i=0;i<a.length;i+=4){min=Math.min(min,a[i]);max=Math.max(max,a[i]);count+=a[i]<245?1:0;}return {min,max,count};}
test('each authored generated circuit has its own validated mobile and desktop baked field',()=>{
 assert.equal(Object.keys(PACKED_LIGHT_FIELDS).length,18);
 const hashes=new Set();
 for(const spec of CIRCUITS.slice(1))for(const mobile of [true,false]){
  const track=makeCircuitRoute(spec),key=routeLightingKey(track,mobile),value=PACKED_LIGHT_FIELDS[key];
  assert.ok(value,key);const a=decodeCircuitLightField(value.road,value.rw*value.rh*4),b=decodeCircuitLightField(value.land,value.gw*value.gh*4);
  for(const f of [a,b]){const stat=fieldStats(f);assert.ok(stat.min>=90&&stat.min<245&&stat.max===255&&stat.count>0,key+' nonuniform occlusion');}
  assert.ok(value.occluders>100);hashes.add(value.road+value.land);
  assert.ok(a.length+b.length<90000);
 }
 assert.equal(hashes.size,18);
});
test('actual asphalt/gravel/upper deck with offline field, no geometry mutation or extra draw',()=>{
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec),withBake=createCircuitWorld(new T.Scene(),track,spec,{mobile:true}),plain=createCircuitWorld(new T.Scene(),track,spec,{mobile:true,skipLightingBake:true});
  assert.equal(withBake.bakedLighting.source,'offline');assert.equal(withBake.bakedLighting.roads,1+(track.crossings?.length||0));
  assert.ok(withBake.bakedLighting.groundMats>0);
  const gather=w=>{const all=[];w.group.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position)all.push([o.name,o.geometry.attributes.position.count,o.geometry.index?.count||0]);});return all;};
  assert.deepEqual(gather(withBake),gather(plain));
  assert.deepEqual(withBake.road.geometry.attributes.position.array,plain.road.geometry.attributes.position.array);
  assert.equal(withBake.road.geometry.attributes.dmCircuitLightFrame.count,track.n*5);
 }
});
test('a custom route has a bounded one-time fallback, deterministic and not a foreign atlas',()=>{
 const s={...CIRCUITS[3],id:'custom-v37-bake',points:[[-45,-45,3],[40,-45,4],[70,0,4],[40,45,3],[-45,45,2],[-70,0,2]],stuntCount:0};
 const track=makeCircuitRoute(s),scene=new T.Scene(),w=createCircuitWorld(scene,track,s,{mobile:true});
 assert.equal(w.bakedLighting.source,'custom-once');assert.ok(w.bakedLighting.bytes<22000);
 const ground=terrainHeightSampler(w.terrain),a=bakeCircuitLighting(w.group,track,w.terrain,ground,{quick:true}),b=bakeCircuitLighting(w.group,track,w.terrain,ground,{quick:true});
 assert.deepEqual(a.road,b.road);assert.deepEqual(a.land,b.land);
});
test('bridge receivers distinguish exactly crossing lower and upper stations',()=>{
 const s=CIRCUITS.find(s=>s.id==='island'),track=makeCircuitRoute(s),data=PACKED_LIGHT_FIELDS[routeLightingKey(track,true)],a=decodeCircuitLightField(data.road,data.rw*data.rh*4);
 const at=p=>a[(Math.floor(data.rh/2)*data.rw+Math.floor(p/track.n*data.rw))*4];
 for(const span of track.crossings){assert.ok(at(span.lower)+15<at(span.upper),'lower overhead deck should have additional occlusion distinct from top road');}
});

test('preload only the selected built-in profile; missing, malformed and stalled resources fail closed',async()=>{
 const spec=CIRCUITS.find(s=>s.id==='vineyard'),track=makeCircuitRoute(spec),key=routeLightingKey(track,true),field=PACKED_LIGHT_FIELDS[key],calls=[];
 assert.equal(circuitLightFieldPath(spec,true),'./assets/pbr/circuit-light-v37/vineyard-m.json');
 assert.equal(circuitLightFieldPath({...spec,id:'custom-user'},true),null);
 const fetcher=async url=>{calls.push(url);return {ok:true,json:async()=>({key,field})};};
 assert.equal(await preloadCircuitLighting(spec,true,{fetcher}),true);
 assert.equal(calls.length,1);assert.ok(calls[0].includes('vineyard-m.json'));
 assert.equal(await preloadCircuitLighting({...spec,id:'custom-user'},true,{fetcher}),false);assert.equal(calls.length,1);
 assert.equal(await preloadCircuitLighting(spec,true,{fetcher:async()=>({ok:false})}),false);
 assert.equal(await preloadCircuitLighting(spec,true,{fetcher:async()=>({ok:true,json:async()=>({key,field:{...field,road:'AAAA'}})})}),false);
 assert.equal(await preloadCircuitLighting(spec,false,{fetcher}),false);
 assert.equal(await preloadCircuitLighting(spec,true,{fetcher:()=>new Promise(()=>{}),timeoutMs:15}),false);
});
