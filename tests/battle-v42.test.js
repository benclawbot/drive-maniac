import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DT} from '../src/physics.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {makeCircuitRoute,CIRCUITS} from '../src/circuit-catalog.js';
import {circuitLaunchURL,readCircuitLaunch,clearCircuitLaunch} from '../src/circuit-launch.js';
import {createRace,stepRace,routePose,recoverCar,START_LINE} from '../src/race-engine.js';
import {boostLevel,boostReady,gunTarget,missileTarget,WEAPONS,BOOST_SECONDS,HIT_SECONDS} from '../src/battle.js';
import {createFinishShow,finishTitle,hitShake} from '../src/finish-show.js';
import {ReplayRecorder} from '../src/replay.js';
import {raceResultModel} from '../src/race-results.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
const speed=c=>Math.hypot(c.vx,c.vz);
const battle=()=>createRace(track,{count:2,battle:true,random:()=>.44});
const drive=(r,frames,input={})=>{for(let i=0;i<frames;i++)stepRace(r,input);};
function place(c,p,lane=0,v=0){
 const q=routePose(track,p,lane);
 Object.assign(c,q,{lateral:lane,progress:p,distance:p-START_LINE,vx:v*Math.sin(q.yaw),vz:v*Math.cos(q.yaw)});
}
test('boost actually accelerates and drains for two seconds, once per full lap in both modes',()=>{
 for(const active of [false,true]){
  const r=createRace(track,{count:1,battle:active}),normal=createRace(track,{count:1}),p=r.cars[0];
  assert.equal(boostLevel(p),1);
  stepRace(r,{boost:true,throttle:1});assert.equal(p.boostTime,BOOST_SECONDS);
  drive(r,60,{throttle:1});drive(normal,61,{throttle:1});
  assert.ok(speed(p)>speed(normal.cars[0])+4);
  assert.ok(Math.abs(boostLevel(p)-.5)<1e-7);
  drive(r,60,{boost:true});assert.equal(boostLevel(p),0);
  recoverCar(r,p);stepRace(r,{boost:true});assert.equal(p.boostTime,0);
  place(p,START_LINE-.1,0,14);p.distance=track.n-.1;
  stepRace(r);assert.equal(p.lap,1);assert.equal(boostLevel(p),1);
  stepRace(r,{boost:true});assert.equal(p.boostLap,1);
  // Lose and regain the crossing after spending the second charge.
  p.boostTime=0;place(p,START_LINE+.1,0,-12);p.distance=track.n+.1;
  stepRace(r);assert.equal(p.lap,0);assert.equal(boostReady(p),false);
  place(p,START_LINE-.1,0,12);p.distance=track.n-.1;stepRace(r);assert.equal(p.lap,1);
  assert.equal(boostReady(p),false);
 }
});
test('all ten maps and a custom circuit get three grounded, separate shared boxes per lap',()=>{
 for(const spec of [...CIRCUITS,{...CIRCUITS[1],id:'custom-battle',stuntCount:2}]){
  const t=spec.id==='cascade'?track:makeCircuitRoute(spec);
  let roll=0;
  const race=createRace(t,{battle:true,random:()=>[0,.5,.99][roll++%3]});
  assert.equal(race.battle.boxes.length,5);
  for(const [lap,boxes] of race.battle.boxes.entries()){
   assert.equal(new Set(boxes.map(b=>b.progress)).size,3);
   assert.deepEqual(boxes.map(b=>b.weapon),Object.keys(WEAPONS));
   for(const b of boxes){
    assert.equal(b.lap,lap);assert.equal(b.takenBy,null);assert.ok(Math.abs(b.lateral)<t.width/2-1);
    assert.equal(b.y,routePose(t,b.progress,b.lateral).y);
    assert.ok(!t.stunts?.some(s=>b.progress>=s.start&&b.progress<=s.end));
   }
  }
 }
 assert.equal(createRace(track).battle,null);
});
test('swept contact awards only the first arrival, even in reverse array order and on separate laps',()=>{
 const r=battle(),[a,b]=r.cars,box=r.battle.boxes[0][0];
 const offset=1.3,front=Math.sqrt(2.32**2-offset**2);
 place(a,box.progress-(front+.23)*track.n/track.length,box.lateral-offset,20);
 place(b,box.progress-(front+.05)*track.n/track.length,box.lateral+offset,20);
 stepRace(r,{throttle:1});assert.equal(box.takenBy,1);
 assert.deepEqual(b.items,['missile']);assert.deepEqual(a.items,[]);
 assert.equal(r.events.filter(e=>e.kind==='pickup').length,1);
 place(a,box.progress,box.lateral);place(b,box.progress+20,0);
 stepRace(r);assert.deepEqual(a.items,[]);
 const next=r.battle.boxes[1][0];
 place(a,next.progress,next.lateral);a.lap=1;a.distance+=track.n;
 stepRace(r);assert.deepEqual(a.items,['missile']);assert.equal(next.takenBy,0);
});
test('a heat seeker follows a moving target, cancels boost and produces exactly three seconds of slow and a short camera kick',()=>{
 const r=battle(),[me,other]=r.cars;
 place(me,135,-1,9);place(other,164,1.5,13);me.items.push('missile');
 other.boostTime=1.9;other.boostLap=0;
 assert.equal(missileTarget(r,me),other);
 stepRace(r,{fire:true});assert.equal(r.battle.missiles.length,1);assert.equal(me.items.length,0);
 for(let i=0;i<200&&!other.slowTime;i++)stepRace(r,{brake:1});
 assert.equal(other.slowTime,3);assert.equal(other.boostTime,0);assert.equal(me.hits,1);
 assert.equal(r.battle.missiles.length,0);assert.ok(speed(other)<=8.00001);
 // Isolate the hit from later pickups by the new AI driver.
 r.battle.boxes[0]=[];r.playerIndex=1;
 assert.ok(hitShake(r));assert.equal(hitShake(r,true),null);
 for(let i=1;i<HIT_SECONDS/DT;i++){
  stepRace(r,{throttle:1,boost:true});assert.ok(other.slowTime>0);
  assert.ok(speed(other)<=8.00001);assert.equal(other.boostTime,0);
 }
 assert.equal(hitShake(r),null);stepRace(r,{throttle:1});
 assert.equal(other.slowTime,0);assert.equal(other.hitBy,null);
});
test('an oil spill stays behind the car, never hits its owner, and causes physical yaw and loss of speed',()=>{
 const r=battle(),[me,other]=r.cars;
 place(me,160,0,11);place(other,121,0,10);
 me.items=['oil'];stepRace(r,{fire:true});
 const s=r.battle.slicks[0];assert.ok(s.progress<me.progress);
 place(me,s.progress,0,1);stepRace(r);assert.equal(me.slowTime,0);
 place(me,185);place(other,s.progress,s.lateral,17);stepRace(r);
 assert.equal(other.hitBy,'oil');assert.equal(other.slowTime,3);
 assert.ok(Math.abs(other.w)>1);assert.equal(r.battle.slicks.length,0);
});
test('minigun tracks nearby cars, filters flyovers and hits a target once per twelve-round burst',()=>{
 const r=battle(),[me,other]=r.cars;
 place(me,140);place(other,160);other.y+=7;
 assert.equal(gunTarget(r,me),undefined);
 other.y-=7;assert.equal(gunTarget(r,me),other);
 me.items.push('minigun');let shots=0,hits=0;
 for(let i=0;i<68;i++){
  stepRace(r,{fire:i===0});shots+=r.events.filter(e=>e.kind==='shot').length;
  hits+=r.events.filter(e=>e.kind==='hit').length;
 }
 assert.equal(shots,12);assert.equal(hits,1);assert.equal(me.hits,1);
 assert.ok(other.slowTime<2);assert.equal(r.battle.volleys.length,0);
});
test('battle persists through the one-shot circuit launch, never leaking to a cup or regular reload',()=>{
 const url=circuitLaunchURL('https://game.test/','neon',{battle:true});
 assert.equal(readCircuitLaunch(url,'neon').battle,true);
 assert.equal(readCircuitLaunch(clearCircuitLaunch(url),'neon'),null);
 const cup=circuitLaunchURL(url,'zen',{battle:true,championship:true});
 assert.ok(!readCircuitLaunch(cup,'zen').battle);
});

test('a new hit restarts recovery, and the minigun does not reapply it per bullet',()=>{
 const r=battle(),[me,other]=r.cars;
 place(me,138,0);place(other,160,0);me.items=['minigun','minigun'];r.battle.boxes[0]=[];
 stepRace(r,{fire:true});assert.equal(other.slowTime,3);
 drive(r,74);
 assert.ok(other.slowTime<2&&other.slowTime>1);
 stepRace(r,{fire:true});assert.equal(other.slowTime,3);assert.equal(me.hits,2);
});
test('five-lap AI battle uses every type, with one charge per driver per lap and shared boxes',()=>{
 let n=0;
 const r=createRace(track,{count:5,battle:true,random:()=>((n++%3)+.2)/3,difficulty:'hard'});
 const charges=new Set(),crates=new Set(),used=new Set();
 for(let i=0;i<300*60&&!r.done;i++){
  stepRace(r,{},DT,{autopilot:true});
  for(const e of r.events){
   if(e.kind==='boost'){
    const key=e.id+'-'+r.cars[e.id].boostLap;
    assert.ok(!charges.has(key));charges.add(key);
   }
   if(e.kind==='pickup'){
    const key=r.cars[e.id].lap+'-'+e.slot;
    assert.ok(!crates.has(key));crates.add(key);
   }
   if(e.kind==='fire')used.add(e.weapon);
  }
 }
 assert.ok(r.done);assert.equal(charges.size,25);
 assert.ok(crates.size<=15&&crates.size>=5);
 assert.equal(used.size,3);assert.ok(r.cars.some(c=>c.hits));
 assert.equal(r.cars.reduce((n,c)=>n+c.boxesWon,0),crates.size);
});
test('recorded boosts, seekers and explosions render at their own time after a seek',()=>{
 const r=battle(),rec=new ReplayRecorder();
 place(r.cars[0],140,0);place(r.cars[1],168,0);r.cars[0].items=['missile'];
 rec.record(r);
 let hit;
 for(let i=0;i<100;i++){
  stepRace(r,{boost:i===0,fire:i===0});rec.record(r);
  if(r.events.some(e=>e.kind==='hit'))hit??=r.time;
 }
 assert.ok(hit);const f=rec.sample(.1);
 assert.ok(f.player.boostTime>1);assert.equal(f.battle.missiles.length,1);
 const k=rec.sample(hit+.035);assert.ok(k.effects.some(e=>e.kind==='hit'));
 assert.equal(k.battle.missiles.length,0);
 f.battle.missiles[0].x=888;assert.notEqual(rec.sample(.1).battle.missiles[0].x,888);
 assert.equal(rec.sample(0).effects.length,0);
});
test('finish camera, parade and fireworks have their own timeline and preserve classification',()=>{
 const r=battle();
 for(let i=0;i<19000&&!r.cars[0].finished;i++)stepRace(r,{},DT,{autopilot:true});
 assert.ok(r.cars[0].finished);
 const saved=structuredClone(r),model=raceResultModel(r),show=createFinishShow(r);
 assert.equal(finishTitle(r),r.cars[0].rank===1?'Victory!':'2nd place');
 const start=show.shot(1.7);
 for(let i=0;i<300;i++)assert.ok(!show.update(DT));
 assert.notDeepEqual(show.shot(1.7),start);
 assert.ok(Object.values(show.shot(.5)).every(Number.isFinite));
 assert.notEqual(show.frame.cars[0].progress,r.cars[0].progress);
 assert.ok(show.update(.6));assert.deepEqual(r,saved);
 assert.deepEqual(raceResultModel(r),model);
});

test('instanced crates, flames, oil, tracers and finish fireworks share a fixed draw budget',async()=>{
 const T=await import('three');
 const {makeSpectacle3D}=await import('../src/race-spectacle.js');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const fx=makeSpectacle3D(scene,()=>new T.Texture()),r=battle();
 const count=name=>scene.getObjectByName(name).count;
 const draw=frame=>{
  fx.update(frame,frame.cars,camera);
  assert.ok(scene.children.length<=6);
  for(const m of scene.children){
   assert.ok(m.count<=m.instanceMatrix.count);
   assert.ok(m.instanceMatrix.array.subarray(0,m.count*16).every(Number.isFinite));
   assert.ok(m.instanceColor.array.subarray(0,m.count*3).every(Number.isFinite));
  }
 };
 draw(r);assert.equal(count('Lightning crates'),3);
 const base=count('Exhaust and firelight');
 r.cars[0].items.push('oil');stepRace(r,{boost:true,fire:true});
 draw(r);assert.ok(count('Exhaust and firelight')>=base+20);assert.equal(count('Oil slicks'),1);
 const show=createFinishShow(r);
 for(let i=0;i<55;i++){
  show.update(.1);draw(show.frame);
  assert.ok(count('Tracers and foil')>=125);assert.equal(count('Lightning crates'),0);
 }
 draw(createRace(track));assert.equal(count('Tracers and foil'),0);assert.equal(count('Exhaust and firelight'),0);
});
