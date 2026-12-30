import test from 'node:test';
import assert from 'node:assert/strict';
import {carState,stepCar,rearDriveSaturation,DT} from '../src/physics.js';
import {createRace,routePose,stepRace} from '../src/race-engine.js';
import {makeCircuitRoute,getCircuit} from '../src/circuit-catalog.js';
const gripValues=[1,.76,.52],speed=c=>Math.hypot(c.vx,c.vz);
const command={fastDrive:true,agileSteering:true,steeringSensitivity:1.2};
const baseline=[{yaw:.686,slip:.192},{yaw:.572,slip:.186},{yaw:.433,slip:.164}];
function initial(v=4){return {...carState(0,0,0),vz:v};}
function sim(c,cmd,g,n=39){for(let i=0;i<n;i++)stepCar(c,{...command,...cmd},g,DT);return c;}
test('rear axle saturation has a smooth low-speed full-throttle window',()=>{
 assert.equal(rearDriveSaturation(0,0,1,1,1),0);
 assert.equal(rearDriveSaturation(-4,4,1,1,1),0);
 assert.equal(rearDriveSaturation(4,4,1,0,1),0);
 assert.equal(rearDriveSaturation(4,4,.3,1,1),0);
 assert.equal(rearDriveSaturation(14,14,1,1,1),0);
 assert.equal(rearDriveSaturation(4,4,1,1,1,1),0);
 assert.equal(rearDriveSaturation(4,4,1,1,1,0,1),0);
 assert.ok(rearDriveSaturation(4,4,.5,.85,1)<rearDriveSaturation(4,4,.7,.85,1));
 assert.ok(rearDriveSaturation(4,4,.7,.85,.52)>rearDriveSaturation(4,4,.7,.85,1));
 for(let x=.01;x<20;x+=.01)assert.ok(Math.abs(rearDriveSaturation(x,x,1,1,1)-rearDriveSaturation(x-.01,x-.01,1,1,1))<.012);
});
test('same GT3 launch turns show actual rear slip and steering, not scripted rotation',()=>{
 for(const [i,g] of gripValues.entries()){
  const power=sim(initial(),{throttle:1,steer:.85},g),left=sim(initial(),{throttle:1,steer:-.85},g);
  const partial=sim(initial(),{throttle:.3,steer:.85},g);
  // Same fixed-step sample as the V37 baseline; track heading and motion.
  assert.ok(power.slip>baseline[i].slip*1.27&&power.yaw>baseline[i].yaw*1.09);
  assert.ok(power.slip>partial.slip+.12&&power.slip<.48);
  assert.ok(power.rearGripFactor<.52&&power.rearGripFactor>.30);
  assert.ok(power.x>0&&power.z>0&&speed(power)>8.5,'front axle still steers while accelerating');
  assert.ok(Math.abs(power.yaw+left.yaw)<1e-10&&Math.abs(power.x+left.x)<1e-10);
  assert.ok(Math.abs(power.slip-left.slip)<1e-10&&Math.abs(power.z-left.z)<1e-10);
 }
});
test('lifting or countersteering catches the rear and restores contact progressively',()=>{
 for(const g of gripValues){
  const c=sim(initial(),{throttle:1,steer:.85},g),gBefore=c.rearGripFactor;
  sim(c,{throttle:0,steer:-.45},g,1);
  assert.ok(c.rearGripFactor>gBefore&&c.rearGripFactor<gBefore+.15);
  sim(c,{throttle:0,steer:-.45},g,41);
  assert.ok(c.rearGripFactor>.98&&c.w<0&&c.slip<.31&&speed(c)>1);
 }
});
test('one-finger heading assist remains steered but the rear responds to throttle',()=>{
 for(const g of gripValues){
  const power=sim(initial(),{throttle:1,steer:.85,headingTarget:.85,headingStrength:.8},g);
  const partial=sim(initial(),{throttle:.3,steer:.85,headingTarget:.85,headingStrength:.8},g);
  assert.ok(power.slip>partial.slip+.10&&power.rearGripFactor<.55&&power.x>0);
 }
});
test('actual race input engages RWD model, respecting surface and physical constraints',()=>{
 const t=makeCircuitRoute(getCircuit('vineyard')),a=createRace(t,{count:1}),b=createRace(t,{count:1});
 for(const r of [a,b]){
  const c=r.cars[0],p=routePose(t,c.progress);c.vx=Math.sin(p.yaw)*4;c.vz=Math.cos(p.yaw)*4;
 }
 for(let i=0;i<39;i++){stepRace(a,{steer:.85,throttle:1},DT);stepRace(b,{steer:.85,throttle:.3},DT);}
 assert.ok(a.cars[0].rearGripFactor<b.cars[0].rearGripFactor-.2);
 assert.ok(a.cars[0].slip>b.cars[0].slip);
 assert.ok(Number.isFinite(a.cars[0].x)&&Number.isFinite(a.cars[0].z));
});
