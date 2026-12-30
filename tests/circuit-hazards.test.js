import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {CIRCUIT_HAZARD_TYPES,planCircuitHazards,createCircuitHazards,hazardGrip,hazardCue} from '../src/circuit-hazards.js';
import {carState,stepCar,DT} from '../src/physics.js';
import {createRace,stepRace,routePose,START_LINE,RAMP,JUMP_LANDING} from '../src/race-engine.js';

function getTrack(spec){
 return spec.id==='cascade'?Object.assign(prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url)))),{id:spec.id,stuntGap:true}):makeCircuitRoute(spec);
}
const same=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
test('All ten built-in hazard types are unique, deterministic, navigable and safely separate from start grids and ramps',()=>{
 const kinds=new Set();
 for(const spec of CIRCUITS){
  const track=getTrack(spec),zones=planCircuitHazards(track,spec),metres=track.length/track.n;
  assert.deepEqual(zones,planCircuitHazards(track,spec));assert.equal(zones.length,2,spec.id);
  const theme=CIRCUIT_HAZARD_TYPES[spec.id];kinds.add(zones[0].kind);
  assert.notEqual(zones[0].side,zones[1].side);
  assert.ok((zones[1].start-zones[0].end)*metres>=30);
  for(const z of zones){
   assert.equal(z.kind,theme.kind);assert.equal(z.label,theme.label);
   assert.ok(z.inner>=2&&z.outer<=track.width*.5-.28);
   const p=(z.start+z.end)/2;
   assert.ok(z.end<START_LINE-Math.ceil(27/metres)||z.start>START_LINE+Math.ceil(12/metres));
   for(const s of track.stunts||[])assert.ok(z.end<s.start||z.start>s.end);
   for(const s of track.crossings||track.bridgeSpans||[])assert.ok(z.end<s.start||z.start>s.end,'decal cannot float over cutaway deck');
   if(track.stuntGap){assert.ok(z.start>JUMP_LANDING.end);assert.ok(z.end<RAMP.start);}
   assert.ok(z.grip>=.77&&z.grip<=.86);
   const heading=routePose(track,p,0);
   assert.ok(Number.isFinite(heading.x+heading.y+heading.z));
  }
 }
 assert.equal(kinds.size,10);
});

test('Grip envelope is continuous across entry/exit, leaves clean middle line, affects both rivals identically, and never acts in the air',()=>{
 const spec=CIRCUITS.find(c=>c.id==='rainforest'),track=getTrack(spec);
 track.hazards=planCircuitHazards(track,spec);const z=track.hazards[0],p=(z.start+z.end)/2,metres=track.length/track.n;
 const c={id:0,progress:p,lateral:z.side*(z.inner+1)};
 same(hazardGrip(track,c),z.grip);
 same(hazardGrip(track,{...c,id:2}),z.grip);
 same(hazardGrip(track,{...c,id:2,air:true}),1);
 same(hazardGrip(track,{...c,lateral:-z.side*2.6}),1);
 for(const l of [-2,-1,0,1,2])same(hazardGrip(track,{...c,lateral:l}),1);
 const start=hazardGrip(track,{...c,progress:z.start+.01});
 assert.ok(start<1&&start>.999);
 const quarter=hazardGrip(track,{...c,progress:z.start+metres**-1});
 assert.ok(quarter<start&&quarter>z.grip);
 const out=hazardGrip(track,{...c,progress:z.end-.01});
 same(out,start,1e-8);
 same(hazardGrip(track,{...c,progress:z.start}),1);
 same(hazardGrip(track,{...c,progress:z.end+.01}),1);
 const shallow=hazardGrip(track,{...c,lateral:z.side*(z.inner+.30)});
 assert.ok(shallow>z.grip&&shallow<1);
 // Determinism: elapsed wall-clock, lap count and driver ID change no surface.
 same(hazardGrip(track,{...c,progress:p+3*track.n},9999),z.grip);
});

test('HUD warnings lead the hazard and correctly identify active affected lane, clean lane and no upcoming hazards',()=>{
 const spec=CIRCUITS.find(c=>c.id==='neon'),track=getTrack(spec);track.hazards=planCircuitHazards(track,spec);
 const z=track.hazards[0],metres=track.length/track.n,c={progress:z.start-12/metres,lateral:0};
 const lead=hazardCue(track,c);same(lead.distance,12);assert.equal(lead.active,false);assert.equal(lead.side,z.side>0?'right':'left');assert.equal(lead.label,z.label);
 const inside=hazardCue(track,{progress:(z.start+z.end)/2,lateral:z.side*(z.inner+1)});
 assert.equal(inside.active,true);same(inside.distance,0);same(inside.grip,z.grip);
 const safe=hazardCue(track,{progress:(z.start+z.end)/2,lateral:0});
 assert.equal(safe.active,false);assert.equal(safe.inside,true);same(safe.grip,1);
 assert.equal(hazardCue(track,{progress:z.end+1,lateral:0},10),null);
});

test('Affected tyre contact produces real slower braking and weaker lateral response, not velocity assignment',()=>{
 const spec=CIRCUITS.find(c=>c.id==='alpine'),track=getTrack(spec);track.hazards=planCircuitHazards(track,spec);
 const z=track.hazards[0],p=(z.start+z.end)/2,q=routePose(track,p,0),base=carState(q.x,q.z,q.yaw,p);base.vx=17*Math.sin(base.yaw);base.vz=17*Math.cos(base.yaw);
 const clean={...base,lateral:0},slick={...base,lateral:z.side*(z.inner+1)};
 const before=Math.hypot(base.vx,base.vz);
 const cleanGrip=.52*hazardGrip(track,clean),slickGrip=.52*hazardGrip(track,slick);
 assert.ok(cleanGrip>slickGrip);
 stepCar(clean,{brake:1,steer:0},cleanGrip,DT);stepCar(slick,{brake:1,steer:0},slickGrip,DT);
 assert.ok(Math.hypot(clean.vx,clean.vz)<Math.hypot(slick.vx,slick.vz));
 assert.ok(Math.hypot(slick.vx,slick.vz)<before);
 assert.ok(Math.hypot(slick.vx,slick.vz)>before-.5);
});

test('Conformal hazard meshes are finite, tiny, non-collidable and stable; all patch vertices sit on matching route',()=>{
 for(const spec of CIRCUITS){
  const track=getTrack(spec);const scene=new T.Scene(),fx=createCircuitHazards(scene,track,spec);assert.equal(fx.zones.length,2);
  assert.ok(fx.meshes.length<=3);const total=fx.meshes.reduce((n,m)=>n+m.geometry.index.count/3,0);assert.ok(total<=1200);
  for(const m of fx.meshes){assert.equal(m.castShadow,false);assert.equal(m.material.depthWrite,false);assert.equal(m.geometry.attributes.color.itemSize,4);assert.ok([...m.geometry.attributes.position.array].every(Number.isFinite));assert.ok(m.geometry.boundingSphere.radius>0);}
  const patch=fx.meshes[0],z=fx.zones[0],count=(z.end-z.start+1)*7,a=patch.geometry.attributes.position;assert.ok(a.count>=count);
  // Each row spans the current station, following exact continuous spline
  // edge/grade/banking, just 46mm above road to avoid coplanar z-fighting.
  for(let i=z.start;i<=z.end;i++)for(let j=0;j<7;j++){
   const v=(i-z.start)*7+j,s=track.samples[i];
   const lateral=(a.getX(v)-s.x)*s.nx+(a.getZ(v)-s.z)*s.nz;
   assert.ok(lateral*z.side>=z.inner-.20&&lateral*z.side<=z.outer+.02);
   const q=routePose(track,i,lateral);assert.ok(Math.abs(q.x-a.getX(v))<.003&&Math.abs(q.z-a.getZ(v))<.003&&Math.abs((q.y+.046)-a.getY(v))<.003);
  }
  const original=patch.geometry.attributes.position.array.slice();fx.setWeather('rain');fx.update(19);assert.deepEqual(patch.geometry.attributes.position.array,original);
 }
});

test('Short/tight custom circuits never manufacture unsafe hazard zones',()=>{
 const tiny={n:100,length:90,width:9.3,samples:Array.from({length:100},(_,i)=>({x:i%5,y:0,z:0,nx:1,nz:0,bank:0}))};assert.deepEqual(planCircuitHazards(tiny,{}),[]);
 const track=makeCircuitRoute({...CIRCUITS.find(c=>c.id==='zen'),id:'custom-garden',stuntCount:0});assert.ok(planCircuitHazards(track,{biome:'zen'}).every(z=>z.kind==='petals'));
});
