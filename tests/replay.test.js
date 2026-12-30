import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ReplayRecorder,ReplayPlayer,replayCamera,REPLAY_MAX_SECONDS} from '../src/replay.js';
import {createRace,stepRace} from '../src/race-engine.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {wrap,DT} from '../src/physics.js';
const close=(a,b,t=.0001)=>assert.ok(Math.abs(a-b)<t,`${a} vs ${b}`);
const fake=()=>({time:0,playerIndex:0,track:{n:1000},cars:[{id:0,x:0,y:2,z:0,vx:8,vz:5,yaw:Math.PI-.01,roadYaw:Math.PI-.01,grade:0,progress:999,lateral:0,rank:1,lap:0,respawns:0,air:false,finished:false,slip:0}],events:[]});
function course(spec){if(spec.id!=='cascade')return makeCircuitRoute(spec);const r=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));r.stuntGap=true;return r;}

test('Packed recording copies real race fields, caps memory and cannot be mutated through rendered poses',()=>{
 const race=fake(),recorder=new ReplayRecorder({sampleRate:10,maxSeconds:.5});
 for(let i=0;i<=120;i++){race.time=i/60;race.cars[0].x=i*.1;recorder.record(race,{weather:i>60?'rain':'sun',throttle:.7});}
 assert.equal(recorder.frameCount,6);close(recorder.startTime,1.5);close(recorder.endTime,2);
 assert.ok(recorder.allocatedBytes<1024);
 const a=recorder.sample(1.75);close(a.player.x,10.5);assert.equal(a.weather,'rain');close(a.throttle,.7);
 a.player.x=-500;race.cars[0].x=-700;close(recorder.sample(1.75).player.x,10.5);
 const last=recorder.sample(900);close(last.player.x,12);close(last.time,2);
 recorder.reset();assert.equal(recorder.available,false);assert.equal(recorder.allocatedBytes,0);assert.equal(recorder.sample(0),null);
});
test('Angle, route seam and wheel roll interpolate on the short arc; no phantom flight across a respawn',()=>{
 const race=fake(),recorder=new ReplayRecorder({sampleRate:10});
 recorder.record(race);
 race.time=.1;Object.assign(race.cars[0],{x:1,progress:1,yaw:-Math.PI+.01,roadYaw:-Math.PI+.01,curbContact:true});
 recorder.record(race);
 const m=recorder.sample(.05).player;assert.equal(m.curbContact,false);assert.equal(recorder.sample(.1).player.curbContact,true);close(m.x,.5);assert.ok(Math.abs(Math.abs(m.yaw)-Math.PI)<.0001);assert.ok(m.progress<.001||m.progress>999.999);
 const s0=recorder.sample(0).player.spin,s1=recorder.sample(.1).player.spin;close(wrap(m.spin-s0),wrap(s1-s0)*.5);
 race.time=.117;Object.assign(race.cars[0],{x:40,progress:80,respawns:1,respawnFlickerUntil:.617});race.events=[{kind:'jump-miss',id:0,reason:'short'}];recorder.record(race);
 const before=recorder.sample(.116).player,after=recorder.sample(.117).player;
 close(before.x,1);close(after.x,40);assert.equal(before.respawns,0);assert.equal(after.respawns,1);
 close(after.respawnFlickerUntil,.617);
});
test('Jump, landing and genuine sustained drift yield real highlight clips; events are not repeated by seek',()=>{
 const race=fake(),r=new ReplayRecorder(),c=race.cars[0];
 r.record(race);
 for(let i=1;i<=220;i++){
  race.time=i/60;c.x=i*.1;c.progress=(999+i*.3)%1000;race.events=[];
  c.air=i>=18&&i<72;c.slip=i>=90&&i<150?.44:0;
  if(i===18)race.events.push({kind:'jump',id:0,speed:16,verticalSpeed:4});
  if(i===72)race.events.push({kind:'landing',id:0,speed:4});
  r.record(race);
 }
 const clips=r.highlights();assert.ok(clips.some(c=>c.kind==='jump'));assert.ok(clips.some(c=>c.kind==='drift'));
 assert.equal(r.sample(.30001).player.air,true);assert.equal(r.sample(1.2).player.air,false);
 assert.deepEqual(r.eventsBetween(0,1.2).map(e=>e.kind),['jump','landing']);
 const e=r.eventsBetween(0,1.2);e[0].speed=1000;assert.equal(r.eventsBetween(0,1.2)[0].speed,16);
 const p=new ReplayPlayer(r);assert.ok(p.open());p.seek(.1);p.setSpeed(.5);assert.equal(p.tick(.2).events.length,0);assert.equal(p.tick(.21).events[0].kind,'jump');assert.equal(p.tick(.1).events.length,0);
 p.pause();let paused=p.time;assert.equal(p.tick(.2).delta,0);close(p.time,paused);
 p.seek(1.1);p.play();assert.equal(p.tick(.22).events[0].kind,'landing');p.selectHighlight(clips.find(c=>c.kind==='drift'));assert.equal(p.speed,.5);while(p.playing)p.tick(.25);assert.ok(p.time<=r.endTime);assert.equal(p.playing,false);
});
test('Trackside swings, chase and overhead interpolate and stay finite at portrait and landscape ratios',()=>{
 const race=createRace(course(CIRCUITS[1]),{count:3}),r=new ReplayRecorder();r.record(race);
 for(let i=0;i<600;i++){stepRace(race,{},DT,{autopilot:true});r.record(race,{weather:'snow'});}
 for(const aspect of [.45,1.77,2.2])for(const mode of ['cinematic','chase','tilt']){
  for(const t of [0,2.5,3.3999,3.4001,6.8,9.7]){
   const f=r.sample(t),camera=replayCamera(r,f,race.track,aspect,mode);
   assert.ok(Object.values(camera.position).every(Number.isFinite));assert.ok(Object.values(camera.target).every(Number.isFinite));
   assert.ok(camera.position.y>f.player.y+4);assert.ok(camera.fov>35&&camera.fov<70);
  }
  const a=replayCamera(r,r.sample(3.3999),race.track,aspect,mode),b=replayCamera(r,r.sample(3.4001),race.track,aspect,mode);
  assert.ok(Math.hypot(a.position.x-b.position.x,a.position.y-b.position.y,a.position.z-b.position.z)<.1,'no drop/cut at trackside shot boundary');
 }
 const p=new ReplayPlayer(r);p.open();p.seek(2);p.pause();let a=p.camera(race.track,1.7);p.setMode('chase');let b=p.camera(race.track,1.7,0);close(a.position.x,b.position.x);close(a.position.y,b.position.y);
 let end=p.camera(race.track,1.7,.6),exact=replayCamera(r,p.frame,race.track,1.7,'chase');close(end.position.x,exact.position.x);close(end.position.y,exact.position.y);
});
test('All ten shipped circuits record their actual fixed-step player and opponents without mutating the live race',()=>{
 for(const spec of CIRCUITS){
  const race=createRace(course(spec),{count:5}),r=new ReplayRecorder();
  r.record(race,{weather:spec.weather});
  for(let i=0;i<120;i++){stepRace(race,{},DT,{autopilot:true});r.record(race,{weather:spec.weather,throttle:.8});}
  r.record(race,{weather:spec.weather,force:true});
  const saved=structuredClone(race),p=new ReplayPlayer(r);assert.ok(p.open(),spec.name);
  for(let i=0;i<120;i++){const info=p.tick(DT);if(!info)break;assert.equal(info.frame.cars.length,5);assert.equal(info.frame.weather,spec.weather);}
  let f=r.sample(r.endTime);for(let i=0;i<5;i++)for(const k of ['x','y','z','vx','vz','pitch','roll','heave','steer'])close(f.cars[i][k],race.cars[i][k],.0001);
  p.seek(.7);p.setMode('tilt');p.camera(race.track,.5,.25);p.close();
  assert.deepEqual(race,saved,spec.name+' live simulation unchanged');
 }
});
test('Default replay recorder allocates only chunks used rather than reserving a 20-minute buffer on start',()=>{
 const r=new ReplayRecorder(),race=fake();r.record(race);
 assert.equal(r.capacity,REPLAY_MAX_SECONDS*20+1);assert.ok(r.allocatedBytes<30000);
});
test('Complete five-lap Cascade race records successful jumps and drifts as cinematic highlights within 2.5 MiB',()=>{
 const race=createRace(course(CIRCUITS[0]),{count:5,difficulty:'hard'}),r=new ReplayRecorder();r.record(race);
 while(!race.cars[0].finished&&race.time<420){stepRace(race,{},DT,{autopilot:true});r.record(race);}
 r.record(race,{force:true});
 assert.equal(race.cars[0].finished,true);assert.equal(race.cars[0].lap,5);
 close(r.endTime,race.cars[0].finishTime);assert.ok(r.frameCount>=Math.floor(r.endTime*r.sampleRate)&&r.frameCount<=Math.ceil(r.endTime*r.sampleRate)+r.eventsBetween(0,r.endTime).length+2,'full cadence plus exact event samples');assert.ok(r.allocatedBytes<2.5*1024*1024);
 const actual=r.eventsBetween(0,r.endTime).filter(e=>e.id===0);
 assert.equal(actual.filter(e=>e.kind==='jump').length,5);assert.equal(actual.filter(e=>e.kind==='landing').length,5);
 const clips=r.highlights();assert.ok(clips.filter(c=>c.kind==='jump').length>=4);assert.ok(clips.some(c=>c.kind==='drift'));
 // The selected jump and drift are real recorded motion at their peak.
 for(const c of clips){const peak=r.sample(c.peak).player;if(c.kind==='jump')assert.equal(peak.air,true);if(c.kind==='drift')assert.ok(peak.slip>.19);}
});
