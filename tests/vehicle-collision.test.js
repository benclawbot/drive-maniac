import test from 'node:test';import assert from 'node:assert/strict';
import {carState} from '../src/physics.js';
import {carContact,resolveCarCollision,CAR_HALF_LENGTH,CAR_HALF_WIDTH} from '../src/vehicle-collision.js';
const newCar=(x,z,yaw=0,vx=0,vz=0,y=0)=>Object.assign(carState(x,z,yaw),{vx,vz,y});
const close=(a,b,t=1e-5)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('Actual GT3 nose/rear footprint is detected instead of center-circle overlap',()=>{
 const a=newCar(0,0,0,0,12),b=newCar(0,3.25,0,0,4);
 const c=carContact(a,b);assert.ok(c);assert.ok(c.depth>.5);assert.ok(c.normal.z>.99);
 const before=a.vz+b.vz;const r=resolveCarCollision(a,b,c);assert.ok(r.impact>7.9);close(a.vz+b.vz,before);
 assert.equal(carContact(a,b),null);assert.ok(b.vz>a.vz&&a.vz>0);
});
test('Side swipe, rotated crossing, and separated bodies have correct full footprint',()=>{
 let a=newCar(0,0,0,3,5),b=newCar(1.45,.8,0,0,6);let c=carContact(a,b);assert.ok(c&&c.normal.x>.99);
 resolveCarCollision(a,b,c);assert.equal(carContact(a,b),null);assert.ok(a.vx<3);assert.ok(b.vx>0);
 a=newCar(0,0,Math.PI/5);b=newCar(2.0,1.4,-Math.PI/3);
 assert.ok(carContact(a,b));resolveCarCollision(a,b);assert.equal(carContact(a,b),null);
 assert.equal(carContact(newCar(0,0),newCar(CAR_HALF_WIDTH*2+.02,0)),null);
});
test('Off-center contact exchanges momentum and induces bounded yaw instead of ghosting',()=>{
 const a=newCar(0,0,0,0,13),b=newCar(.7,3.2,.1,0,4);
 const before=[a.vx+b.vx,a.vz+b.vz];const r=resolveCarCollision(a,b);assert.ok(r);
 close(a.vx+b.vx,before[0]);close(a.vz+b.vz,before[1]);assert.ok(Math.abs(a.w)+Math.abs(b.w)>.01);assert.ok(Math.abs(a.w)<=3.8&&Math.abs(b.w)<=3.8);
 assert.equal(carContact(a,b),null);
});
test('No phantom impact at a grade-separated crossing or between separated cars',()=>{
 assert.equal(carContact(newCar(0,0,0,0,0,0),newCar(0,0,0,0,0,2.1)),null);
 assert.equal(carContact(newCar(0,0),newCar(0,2*CAR_HALF_LENGTH+.02)),null);
});
test('Resting overlapping cars separate without spontaneous acceleration',()=>{
 const a=newCar(0,0),b=newCar(.1,.2);resolveCarCollision(a,b);assert.equal(carContact(a,b),null);
 close(Math.hypot(a.vx,a.vz)+Math.hypot(b.vx,b.vz),0);
});
