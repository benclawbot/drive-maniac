import test from 'node:test';
import assert from 'node:assert/strict';
import {carState,stepCar,DT,SUSPENSION,STEERING_MIN,STEERING_MAX,STEERING_DEFAULT,normalizeSteeringSensitivity} from '../src/physics.js';
import {directionalInput} from '../src/mobile-controls.js';
import {getCircuit,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createRace,stepRace,routePose} from '../src/race-engine.js';
const settings=[.75,1,1.2,1.5];
function turn(speed,grip,sensitivity,sign=1){
 const c=carState(0,0,0);c.vz=speed;
 const input={steer:sign,throttle:.7,fastDrive:true,agileSteering:true,steeringSensitivity:sensitivity};
 for(let i=0;i<60;i++)stepCar(c,input,grip);
 // Local circular-path radius proxy from actual 1s travel: not merely yaw.
 const radius=(c.x*c.x+c.z*c.z)/(2*Math.max(1e-5,Math.abs(c.x)));
 const yaw=Math.abs(c.yaw),lock=Math.abs(c.steer),roll=Math.abs(c.roll);
 let reverseTicks=0;
 while(c.w*sign>0&&reverseTicks<120){stepCar(c,{...input,steer:-sign},grip);reverseTicks++;}
 return {radius,yaw,lock,roll,reverseTicks};
}
test('calibration normalizes saved preferences safely and accepts the entire slider range',()=>{
 assert.equal(STEERING_MIN,.75);assert.equal(STEERING_MAX,1.5);assert.equal(STEERING_DEFAULT,1.2);
 assert.equal(normalizeSteeringSensitivity(undefined),1.2);
 assert.equal(normalizeSteeringSensitivity(null),1.2);assert.equal(normalizeSteeringSensitivity('bad'),1.2);
 assert.equal(normalizeSteeringSensitivity(Infinity),1.2);
 assert.equal(normalizeSteeringSensitivity(.1),.75);assert.equal(normalizeSteeringSensitivity(5),1.5);
 assert.equal(normalizeSteeringSensitivity('1.35'),1.35);
});
test('actual simulated path becomes tighter at all four speeds and three surfaces without excessive yaw reversal',()=>{
 for(const speed of [5,12,20,24])for(const grip of [1,.76,.52]){
  const turns=settings.map(s=>turn(speed,grip,s)),[gentle,old,normal,fast]=turns;
  assert.ok(gentle.radius>old.radius&&old.radius>normal.radius&&normal.radius>fast.radius);
  assert.ok(normal.radius<old.radius*.90&&fast.radius<old.radius*.80);
  assert.ok(normal.lock>old.lock&&fast.lock>normal.lock);
  assert.ok(normal.yaw>old.yaw&&fast.yaw>normal.yaw&&fast.yaw<1.9);
  assert.ok(normal.reverseTicks<=old.reverseTicks&&fast.reverseTicks<=old.reverseTicks+1);
  assert.ok(fast.roll<=SUSPENSION.maxRoll);
  const left=turn(speed,grip,1.5,-1);
  for(const k of ['radius','yaw','lock','roll','reverseTicks'])assert.ok(Math.abs(left[k]-fast[k])<1e-8);
 }
});
test('one-finger heading input and conventional direct steering share the preference and retain throttle behavior',()=>{
 for(const speed of [5,12,20,24]){
  const run=(s,sign)=>{
   const c=carState(0,0,0);c.vz=speed;
   for(let i=0;i<30;i++){
    const cmd=directionalInput({x:sign,y:0},c,0,Math.PI/2);
    assert.equal(cmd.throttle,1);assert.equal(cmd.brake,0);
    stepCar(c,{...cmd,steeringSensitivity:s},1);
   }
   return c;
  };
  const old=run(1,1),normal=run(1.2,1),fast=run(1.5,1),left=run(1.5,-1);
  assert.ok(normal.yaw>old.yaw*1.15&&fast.yaw>normal.yaw);
  assert.ok(normal.x>old.x&&fast.x>normal.x);
  assert.ok(Math.abs(fast.x+left.x)<1e-8&&Math.abs(fast.yaw+left.yaw)<1e-8);
 }
});
test('no steering leaves speed, braking and body behavior bit-identical across the setting range',()=>{
 const a=carState(0,0,0),b=carState(0,0,0);
 for(let i=0;i<240;i++){const cmd={steer:0,throttle:i<150?1:0,brake:i>=150?1:0,agileSteering:true,fastDrive:true,noReverse:true};stepCar(a,{...cmd,steeringSensitivity:.75});stepCar(b,{...cmd,steeringSensitivity:1.5});}
 assert.deepEqual(a,b);
});
test('race input defaults to 1.2 only for the human; autopilot remains independent of preference',()=>{
 const track=makeCircuitRoute(getCircuit('vineyard'));
 const h=createRace(track,{count:1}),e=createRace(track,{count:1}),old=createRace(track,{count:1});
 for(const r of [h,e,old]){const c=r.cars[0],p=routePose(track,c.progress);c.vx=Math.sin(p.yaw)*13;c.vz=Math.cos(p.yaw)*13;}
 for(let i=0;i<14;i++){const input={throttle:.7,steer:.6};stepRace(h,input);stepRace(e,{...input,steeringSensitivity:1.2});stepRace(old,{...input,steeringSensitivity:1});}
 assert.deepEqual(h.cars,e.cars);
 assert.notEqual(h.cars[0].steer,old.cars[0].steer);
 const a=createRace(track,{count:5}),b=createRace(track,{count:5});
 for(let i=0;i<600;i++){stepRace(a,{steeringSensitivity:.75},DT,{autopilot:true});stepRace(b,{steeringSensitivity:1.5},DT,{autopilot:true});}
 assert.deepEqual(a.cars,b.cars);
});
