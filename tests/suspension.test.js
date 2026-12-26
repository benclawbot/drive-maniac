import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';
import {carState,updateSuspension,suspensionLanding,resetSuspension,SUSPENSION,DT,stepCar} from '../src/physics.js';
import {composeVehicleFrames} from '../src/vehicle-presentation.js';
const close=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,`${a} vs ${b}`);
test('Stiff GT chassis settles under lateral acceleration and leans outward less than 2.7 degrees',()=>{
 const c=carState(0,0,0);let peak=0;
 for(let i=0;i<120;i++){updateSuspension(c,8,9.81,DT);peak=Math.max(peak,c.roll);}
 assert.ok(c.roll>0);assert.ok(peak<=SUSPENSION.maxRoll);assert.ok(c.pitch>0&&c.pitch<=SUSPENSION.maxPitch);
 for(let i=0;i<60;i++)updateSuspension(c,0,0,DT);
 assert.ok(Math.abs(c.roll)<.001&&Math.abs(c.pitch)<.001);
 for(let i=0;i<120;i++)updateSuspension(c,-10,-9.81,DT);assert.ok(c.roll<0&&c.pitch<0);
});
test('Landing compression returns to normal without bouncing or clipping',()=>{
 const c=carState(0,0,0);c.air=true;for(let i=0;i<60;i++)updateSuspension(c,0,0,DT);
 assert.ok(c.heave>0);c.air=false;suspensionLanding(c,6);
 let min=c.heave;for(let i=0;i<90;i++){updateSuspension(c,0,0,DT);min=Math.min(min,c.heave);}
 assert.ok(min<0&&min>=-SUSPENSION.maxCompression);assert.ok(Math.abs(c.heave)<.001);
 resetSuspension(c);assert.equal(c.heave,0);assert.equal(c.heaveVelocity,0);
});
test('Road-aligned wheels are independent of sprung chassis roll/pitch on a banked grade',()=>{
 const c={...carState(10,20,.6),y:4,grade:.10,bank:.12},road=new T.Matrix4(),body=new T.Matrix4(),scale=new T.Vector3(.84,.84,.84);
 composeVehicleFrames(c,road,body,scale);const base=road.clone(),oldBody=body.clone();
 Object.assign(c,{roll:.04,pitch:.02,heave:-.025});composeVehicleFrames(c,road,body,scale);
 assert.deepEqual(road.elements,base.elements);assert.notDeepEqual(body.elements,oldBody.elements);
 const left=new T.Vector3(-.77,.333,1.24).applyMatrix4(road),right=new T.Vector3(.77,.333,1.24).applyMatrix4(road);
 assert.ok(right.y>left.y); // actual positive road banking: wheels follow it
 const a=new T.Vector3(0,.29,0).applyMatrix4(base),b=new T.Vector3(0,.29,0).applyMatrix4(body);
 close(a.distanceTo(b),.025);
});
