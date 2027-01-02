import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createRace,stepRace,routePose,stampPaintScuff} from '../src/race-engine.js';
import {createRace as oldRace,stepRace as oldStep} from '../../drive-roadmap-v65/src/race-engine.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {ReplayRecorder} from '../src/replay.js';
import {createVehicleWeatherPool,createCarWeatherBinding,tuneCarFinish} from '../src/car-finish.js';
import {PresentationPoses} from '../src/camera-follow.js';
import {DT} from '../src/physics.js';
const unpack=n=>[0,4,8,12].map(i=>(n>>>i)&15);
function track(){return makeCircuitRoute(CIRCUITS[1]);}
function configure(r){
 const p=300;
 // Same-heading side contact on a real circuit. Relative inward motion.
 for(let i=0;i<2;i++){const side=i?.69:-.69,c=r.cars[i],q=routePose(r.track,p,side),y=q.yaw;Object.assign(c,q,{progress:p,lateral:side,distance:p-130,yaw:y,roadYaw:y,vx:Math.sin(y)*13+Math.cos(y)*(i?-6:6),vz:Math.cos(y)*13-Math.sin(y)*(i?-6:6),air:false});}
}
test('only corresponding face is stamped, repeated actual impact saturates without wrapping or bleeding across other faces',()=>{
 for(let yaw of [0,.8,2.1,4.3]){
  const c={yaw,paintWear:0};assert.equal(stampPaintScuff(c,Math.cos(yaw),-Math.sin(yaw),1),false);assert.equal(c.paintWear,0);
  for(let i=0;i<50;i++)stampPaintScuff(c,Math.cos(yaw),-Math.sin(yaw),12);
  assert.deepEqual(unpack(c.paintWear),[0,15,0,0]);assert.equal(stampPaintScuff(c,Math.cos(yaw),-Math.sin(yaw),12),false);
  stampPaintScuff(c,Math.sin(yaw),Math.cos(yaw),9);
  assert.deepEqual(unpack(c.paintWear),[0,15,4,0]);
  stampPaintScuff(c,-Math.cos(yaw),Math.sin(yaw),9);stampPaintScuff(c,-Math.sin(yaw),-Math.cos(yaw),9);
  assert.deepEqual(unpack(c.paintWear),[4,15,4,4]);
 }
});
test('real fixed-step contact stamps two corresponding sides, no changes to physical fields, route or scores',()=>{
 const a=createRace(track(),{count:2}),b=oldRace(track(),{count:2});configure(a);configure(b);
 const rec=new ReplayRecorder({sampleRate:20,maxSeconds:1});rec.record(a,{force:true});
 let saw=null,confirmed=0;
 for(let i=0;i<120;i++){
  stepRace(a,{throttle:.8},DT);oldStep(b,{throttle:.8},DT);
  const clean=x=>x.cars.map(c=>Object.fromEntries(Object.entries(c).filter(([k])=>k!=='paintWear')));
  assert.deepEqual(clean(a),clean(b));
  assert.equal(a.time,b.time);assert.deepEqual(a.events.map(({paintScuff,...e})=>e),b.events);
  if(a.events.some(e=>e.kind==='impact'&&e.paintScuff)){confirmed++;if(!saw){saw={time:a.time,wear:a.cars.map(c=>c.paintWear)};rec.record(a);assert.deepEqual(rec.sample(saw.time).cars.map(c=>c.paintWear),saw.wear);assert.deepEqual(rec.sample(saw.time-.001).cars.map(c=>c.paintWear),[0,0]);}}
  rec.record(a);
 }
 assert.ok(confirmed>=1&&saw);assert.ok(unpack(saw.wear[0])[1]>0);assert.ok(unpack(saw.wear[1])[0]>0);
 assert.deepEqual(rec.sample(rec.endTime).cars.map(c=>c.paintWear),a.cars.map(c=>c.paintWear));
 // Live cars, rendering list and LOD draw order use same exact packed state.
 const poses=new PresentationPoses(),p=poses.sample(a.cars,1),pool=createVehicleWeatherPool(),binding=createCarWeatherBinding(10);
 binding.setCars([p[1],p[0]],pool);
 assert.deepEqual(Array.from(binding.uniforms.dmScuffFaces.value.slice(0,8)).map(x=>Math.round(x*15)),[...unpack(a.cars[1].paintWear),...unpack(a.cars[0].paintWear)]);
 binding.setCars([p[0]],pool);assert.deepEqual(Array.from(binding.uniforms.dmScuffFaces.value.slice(4,8)),[0,0,0,0]);
 assert.ok(createRace(track(),{count:2}).cars.every(c=>c.paintWear===0));
 console.log('actual contact',JSON.stringify({confirmed,saw,after:a.cars.map(c=>c.paintWear)}));
});
test('recording stores packed visual state exactly, backward seek restores pristine or earlier regions; no partial interpolation',()=>{
 const r=createRace(track(),{count:2}),rec=new ReplayRecorder({sampleRate:20,maxSeconds:.5}),pool=createVehicleWeatherPool();rec.record(r,{force:true,carWeather:pool.values});
 r.time=.016;stampPaintScuff(r.cars[0],1,0,10);r.events=[{kind:'impact',a:0,b:1,speed:10,paintScuff:true}];rec.record(r,{carWeather:pool.values});const wear=r.cars[0].paintWear;
 r.time=.07;r.events=[];rec.record(r);assert.equal(rec.sample(.015).cars[0].paintWear,0);assert.equal(rec.sample(.016).cars[0].paintWear,wear);assert.equal(rec.sample(.052).cars[0].paintWear,wear);
 for(let i=0;i<60;i++){r.time=.1+i/60;rec.record(r);}assert.equal(rec.sample(rec.startTime).cars[0].paintWear,wear);
});
test('paint atlas guard and zero state, no texture or geometry change',()=>{
 const m=new T.MeshPhysicalMaterial({name:'source atlas'}),binding=createCarWeatherBinding(1);tuneCarFinish(m,{weatherOnly:true,maskedWeather:true,weatherBinding:binding});
 const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);
 assert.deepEqual(Array.from(binding.uniforms.dmScuffFaces.value),[0,0,0,0]);
 assert.ok(s.fragmentShader.includes('dmPaintAbrasion(p,n,dmPaintMarks,footprint)*dmSurfaceAllowed'));
 assert.ok(s.fragmentShader.includes('if(worn<.001)return vec2(0.);'));assert.equal(s.uniforms.bloodLacquer,undefined);
 assert.equal(s.uniforms.dmScuffFaces.value.length,4);
});
