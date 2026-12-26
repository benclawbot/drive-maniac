import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,createRace,stepRace,RAMP,JUMP_LANDING,START_LINE,inJumpGap,rampElevation,rampSlope,respawnVisible,recoverCar,RESPAWN_FLICKER_SECONDS} from '../src/race-engine.js';
import {DT} from '../src/physics.js';
const t=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
const speed=c=>Math.hypot(c.vx,c.vz);
function fixture(s,lat=0,angle=0,lap=0,grip=1){
 const r=createRace(t,{count:1});r.grip=grip;r.time=18;
 const c=r.cars[0],progress=RAMP.end-.12,q=routePose(t,progress,lat);
 Object.assign(c,q,{progress,distance:lap*t.n+progress-START_LINE,maxForward:lap*t.n+progress-START_LINE,lap,lateral:lat,y:q.y+rampElevation(progress),vx:Math.sin(q.yaw+angle)*s,vz:Math.cos(q.yaw+angle)*s,air:false});
 return {r,c};
}
function resolve(s,lat=0,angle=0,lap=0,grip=1){
 const {r,c}=fixture(s,lat,angle,lap,grip);let impact=null,launch=null,peak=0;
 for(let i=0;i<300;i++){stepRace(r,{throttle:0,noReverse:true},DT);const base=routePose(t,c.progress,c.lateral).y+rampElevation(c.progress);
  if(c.air)peak=Math.max(peak,c.y-base);
  for(const e of r.events){if(e.kind==='jump')launch=e;if(e.kind==='landing'||e.kind==='jump-miss')impact=e;}
  if(impact)break;
 }
 assert.ok(launch&&impact);return {r,c,impact,launch,peak};
}
test('Eased slope starts flush and ends at a steep, prominent lip; route and surface-grade match',()=>{
 assert.equal(rampElevation(RAMP.start),0);assert.equal(rampSlope(t,RAMP.start),0);
 assert.ok(Math.abs(rampElevation(RAMP.end)-RAMP.rise)<1e-9);
 assert.ok(RAMP.rise>=1.3&&rampSlope(t,RAMP.end)>.14);
 for(let p=RAMP.start+.05;p<RAMP.end-.05;p+=.3){
  const derivative=(rampElevation(p+.001)-rampElevation(p-.001))/.002/(t.length/t.n);
  assert.ok(Math.abs(derivative-rampSlope(t,p))<.0001);
 }
 assert.equal(rampElevation(RAMP.end+.01),0);
});
test('Centered dry/wet/snow jumps at 12, 16, 20 and 26.4 m/s land in a valid zone and retain horizontal momentum',()=>{
 for(const g of [1,.76,.52])for(const v of [12,16,20,26.4]){
  const {c,impact,launch,peak}=resolve(v,0,0,0,g);
  assert.equal(impact.kind,'landing',JSON.stringify({g,v,impact}));
  assert.ok(c.progress>=JUMP_LANDING.start&&c.progress<=JUMP_LANDING.end);
  assert.ok(speed(c)>v*.90&&speed(c)<=v+.05);
  assert.ok(launch.verticalSpeed>0&&impact.speed>=0&&peak>RAMP.rise-.2);
  assert.equal(c.air,false);assert.equal(c.missedLandings,0);assert.equal(c.respawnFlickerUntil,0);
 }
});
test('Short and off-axis misses reset to the designated catch zone at zero speed within the CURRENT lap',()=>{
 for(const [v,lat,a,reason] of [[2,0,0,'short'],[4,0,0,'short'],[8,0,0,'short'],[16,1,.3,'outside-road'],[26.4,1.5,0,'outside-road']]){
  const {r,c,impact}=resolve(v,lat,a,3);
  assert.equal(impact.kind,'jump-miss');assert.equal(impact.reason,reason);
  assert.ok(c.progress>=JUMP_LANDING.safe&&c.progress<=JUMP_LANDING.safe+18);
  assert.ok(Math.abs(c.distance-(3*t.n+(c.progress-START_LINE+t.n)%t.n))<1e-7);assert.equal(c.lap,3);assert.equal(c.finished,false);
  assert.equal(speed(c),0);assert.equal(c.verticalV,0);assert.equal(c.w,0);assert.equal(c.air,false);assert.equal(c.missedLandings,1);assert.equal(c.respawns,1);
  assert.ok(Math.abs(c.respawnFlickerUntil-r.time-.5)<1e-8);
  for(let i=0;i<100;i++)stepRace(r,{throttle:1,steer:0,noReverse:true},DT);
  assert.equal(c.missedLandings,1,'must not repeat jump miss at designated landing');
 }
});
test('Flicker is true only for half a second on the recovered individual car, pauses with race clock, resets cleanly',()=>{
 const {r,c}=resolve(2);const other={respawnFlickerUntil:0};
 const start=r.time;assert.equal(RESPAWN_FLICKER_SECONDS,.5);
 assert.equal(respawnVisible(c,start),false);assert.equal(respawnVisible(other,start),true);
 const frames=Array.from({length:30},(_,i)=>respawnVisible(c,start+i/60));
 assert.ok(frames.some(Boolean)&&frames.some(x=>!x));assert.equal(respawnVisible(c,start+.5),true);assert.equal(respawnVisible(c,start+.501),true);
 assert.equal(respawnVisible(c,start),false,'pause does not consume flicker');
 recoverCar(r,c);assert.ok(Math.abs(c.respawnFlickerUntil-r.time-.5)<1e-8);
});
test('Backing into vertical launch face cannot teleport up the ramp',()=>{
 const {r,c}=fixture(0);const p=routePose(t,JUMP_LANDING.start+.12);Object.assign(c,p,{progress:JUMP_LANDING.start+.12,distance:JUMP_LANDING.start+.12-START_LINE+t.n,y:p.y+rampElevation(JUMP_LANDING.start+.12),vx:-Math.sin(p.yaw)*3,vz:-Math.cos(p.yaw)*3});
 for(let i=0;i<30;i++)stepRace(r,{brake:1},DT);
 assert.ok(c.progress>=JUMP_LANDING.start&&Math.abs(c.y-routePose(t,c.progress,c.lateral).y-rampElevation(c.progress))<.03);
});

test('Gap crosses the real lower-road centreline; reception stands above both road and gap',()=>{
 assert.ok(inJumpGap(997)&&inJumpGap(0)&&!inJumpGap(521));
 const upper=routePose(t,997),lower=routePose(t,521);
 assert.ok(Math.hypot(upper.x-lower.x,upper.z-lower.z)<.3&&upper.y-lower.y>11);
 assert.ok(RAMP.rise>2&&JUMP_LANDING.rise>1.5&&rampSlope(t,JUMP_LANDING.start)<0);
 assert.equal(rampElevation(JUMP_LANDING.end),0);
 for(let p=JUMP_LANDING.start+.05;p<JUMP_LANDING.end-.05;p+=.3){const derivative=(rampElevation(p+.001)-rampElevation(p-.001))/.002/(t.length/t.n);assert.ok(Math.abs(derivative-rampSlope(t,p))<.0001);}
 for(const count of [1,5,10])for(const c of createRace(t,{count}).cars)assert.ok(!inJumpGap(c.progress)&&rampElevation(c.progress)===0);
});
test('Camera bridge footprint sees the real raised lips but not an imaginary deck through the gap',async()=>{
 const {createBridgeFootprint}=await import('../src/bridge-visibility.js');
 const v={...t,stuntGap:true},f=createBridgeFootprint(v);
 for(const i of [518,520,522,524])assert.equal(f.above({...routePose(v,i),progress:i}),null);
 const p={...routePose(v,510),progress:510};assert.ok(f.above(p).height>20);
});
