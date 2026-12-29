import test from 'node:test';
import assert from 'node:assert/strict';
import {carState,stepCar,DT,updateSuspension,SUSPENSION,suspensionLanding} from '../src/physics.js';
import {directionalInput,conventionalSteer} from '../src/mobile-controls.js';
import {carContact,resolveCarCollision} from '../src/vehicle-collision.js';
const sim=(c,input,seconds,grip=1)=>{for(let i=0;i<Math.round(seconds/DT);i++)stepCar(c,input,grip,DT);return c;};
const speed=c=>Math.hypot(c.vx,c.vz);
test('tighter brake stops from 72 km/h without removing steering or reversing the touch car',()=>{
 const state={...carState(0,0,0),vz:20};
 const results=[1,.76,.52].map(g=>sim({...state},{brake:1,noReverse:true,fastDrive:true,agileSteering:true},4,g));
 assert.ok(results[0].z<15.4,'dry stopping distance improved');
 assert.ok(results[1].z>results[0].z&&results[2].z>results[1].z);
 for(const c of results){assert.equal(speed(c),0);assert.ok(c.vz>=0);}
 const turn=sim({...state},{brake:.75,steer:.65,noReverse:true,fastDrive:true,agileSteering:true},.7);
 assert.ok(turn.yaw>.38&&turn.x>.5&&speed(turn)<12,'trail braking can still rotate the car');
});
test('left and right drift recovery: braking releases rear grip progressively and countersteering arrests rotation',()=>{
 for(const direction of [-1,1]){
  for(const grip of [1,.76,.52]){
   const c=sim({...carState(0,0,0),vz:20},{steer:direction*.6,throttle:1,fastDrive:true,agileSteering:true,handbrake:.7},.65,grip);
   assert.ok(c.w*direction>0&&c.rearGripFactor<.5&&c.slip>.15);
   const gripBefore=c.rearGripFactor;
   stepCar(c,{steer:-direction*.2,throttle:.5,fastDrive:true,agileSteering:true},grip);
   assert.ok(c.rearGripFactor>gripBefore&&c.rearGripFactor<.7);
   sim(c,{steer:-direction*.2,throttle:.5,fastDrive:true,agileSteering:true},.99,grip);
   assert.ok(c.w*direction<.02&&c.slip<.35&&speed(c)>15);
   assert.ok(c.rearGripFactor>.90);
  }
 }
});
test('small joystick motions are precise, full lock and direct left/right mapping stay responsive',()=>{
 assert.ok(Math.abs(conventionalSteer(.3))<.2);assert.equal(conventionalSteer(-1),1);assert.equal(conventionalSteer(1),-1);
 const c={...carState(0,0,0),vz:14};
 const a=directionalInput({x:.05,y:Math.sqrt(1-.05**2)},c,0,Math.PI/2);
 const b=directionalInput({x:1,y:0},c,0,Math.PI/2);
 assert.ok(Math.abs(a.steer)<.08&&Math.abs(b.steer)>.95);
 assert.equal(b.throttle,1);assert.equal(b.brake,0);
});
test('glancing high-speed contact preserves forward momentum and separates, rather than resetting velocity',()=>{
 const a={...carState(0,0,0),vx:1.8,vz:21},b={...carState(1.56,.25,0),vx:0,vz:15};
 assert.ok(carContact(a,b));const energyBefore=speed(a)**2+speed(b)**2;
 const hit=resolveCarCollision(a,b);
 assert.ok(hit.impact>0&&hit.impact<4);
 assert.ok(a.vz>20.7&&b.vz>14.8&&speed(a)>20);
 assert.equal(carContact(a,b),null);
 assert.ok(speed(a)**2+speed(b)**2<=energyBefore+1e-6);
});
test('load transfer and landing are bounded and rapidly settle without visual pogo bounce',()=>{
 const c=carState(0,0,0);
 for(let i=0;i<60;i++)updateSuspension(c,-11,7,DT);
 assert.ok(c.pitch<0&&c.roll>0&&c.heave<0&&Math.abs(c.roll)<=SUSPENSION.maxRoll);
 c.air=true;for(let i=0;i<60;i++)updateSuspension(c,0,0,DT);
 c.air=false;suspensionLanding(c,7);
 let min=c.heave;for(let i=0;i<60;i++){updateSuspension(c,0,0,DT);min=Math.min(min,c.heave);}
 assert.ok(min<-.025&&min>=-SUSPENSION.maxCompression);
 assert.ok(Math.abs(c.heave)<.001&&Math.abs(c.pitch)<.001&&Math.abs(c.roll)<.001);
});
