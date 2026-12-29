import test from 'node:test';
import assert from 'node:assert/strict';
import {carState,stepCar,DT} from '../src/physics.js';
const speed=c=>Math.hypot(c.vx,c.vz);
function sim(c,input,grip=1,seconds=1){for(let n=0;n<Math.round(seconds/DT);n++)stepCar(c,input,grip,DT);return c;}
test('Turning the wheels alone cannot accelerate or pivot a parked vehicle',()=>{
 for(const cmd of [{steer:1,agileSteering:true},{steer:-1,headingTarget:-Math.PI/2,agileSteering:true}]){
  const c=sim(carState(0,0,0),cmd);
  assert.equal(c.x,0);assert.equal(c.z,0);assert.equal(c.yaw,0);assert.equal(speed(c),0);
  assert.ok(Math.abs(c.steer)>.5);
 }
 const c=sim(carState(0,0,0),{steer:.7,throttle:1,headingTarget:1.1,agileSteering:true});
 assert.ok(c.yaw>.3&&speed(c)>6,'traction and steering arrive naturally on launch');
});
test('Brake distance and deceleration depend on weather grip, with improved dry braking',()=>{
 const states=[1,.76,.52].map(grip=>sim({...carState(0,0,0),vz:20},{brake:1,noReverse:true,fastDrive:true},grip));
 assert.ok(speed(states[0])>5.7&&speed(states[0])<6.1);
 assert.ok(speed(states[0])<speed(states[1])&&speed(states[1])<speed(states[2]));
 assert.ok(states[0].z<states[1].z&&states[1].z<states[2].z);
 for(const grip of [1,.76,.52]){
  const c=sim({...carState(0,0,0),vz:20},{brake:1,noReverse:true,fastDrive:true},grip,8);
  assert.equal(speed(c),0);assert.ok(c.z>0);
 }
});
test('Braking a broadside slide reduces motion without unlimited combined tyre force',()=>{
 const c={...carState(0,0,0),vx:18,vz:4};
 const initial=speed(c);sim(c,{brake:1,noReverse:true,fastDrive:true});
 assert.ok(speed(c)<initial-5);
 const one={...carState(0,0,0),vx:18,vz:0};
 stepCar(one,{brake:1,noReverse:true,fastDrive:true},1,DT);
 assert.ok((18-one.vx)/DT<=12.01,'combined braking and lateral grip must share a finite friction budget');
});
test('Airborne throttle, brake and steering cannot pull or pivot a car through empty air',()=>{
 for(const grip of [1,.76,.52]){
  const a={...carState(0,0,0),air:true,vz:14},b={...a},c={...a};
  sim(a,{throttle:1,steer:1,headingTarget:1.5,fastDrive:true,agileSteering:true},grip,.5);
  sim(b,{brake:1,noReverse:true,fastDrive:true},grip,.5);
  sim(c,{},grip,.5);
  for(const key of ['x','z','vx','vz','yaw','w']){assert.equal(a[key],b[key]);assert.equal(b[key],c[key]);}
  assert.ok(speed(a)>13.7&&speed(a)<14);
 }
 const c=sim({...carState(0,0,0),air:true,vz:14,w:1}, {},1,.5);
 assert.ok(c.yaw>.3&&c.yaw<.5&&c.w>0&&c.w<1,'existing yaw inertia is retained');
});
test('Desktop reverse engages once stopped, moves continuously and cannot accelerate endlessly',()=>{
 const c=sim(carState(0,0,0),{brake:1,fastDrive:true},1,5);
 assert.ok(c.z<-18&&c.vz<-4.7&&c.vz>=-5.01);
 const touch=sim(carState(0,0,0),{brake:1,noReverse:true},1,5);
 assert.equal(speed(touch),0);assert.equal(touch.z,0);
});
