import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraPreference,preferredCameraPose,readCameraPreference,writeCameraPreference,CAMERA_PREF_KEY,normalizeCameraPreference} from '../src/camera-preference.js';
import {startingCameraPose,CHASE_DISTANCE,startDistance} from '../src/mobile-controls.js';
import {wrap} from '../src/physics.js';
const car={x:10,y:2,z:8,yaw:1.3};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
test('same track remembers exact manually selected orbit and zoom',()=>{
 const pref=cameraPreference({trackId:'zen',yaw:-1.18,elevation:.94,distance:.73,heading:car.yaw,aspect:1.6});
 const p=preferredCameraPose(car,1.6,'zen',pref);
 near(p.yaw,-1.18);near(p.elevation,.94);near(p.distance,.73);
});
test('different track preserves viewpoint relative to car heading, with portrait-scaled zoom',()=>{
 const pref=cameraPreference({trackId:'zen',yaw:-1.18,elevation:.94,distance:.73,heading:car.yaw,aspect:1.6});
 const next={...car,yaw:-.6};const p=preferredCameraPose(next,.48,'cascade',pref);
 near(wrap(p.yaw-next.yaw-Math.PI),pref.relativeYaw);
 near(p.distance*CHASE_DISTANCE/startDistance(.48),pref.zoom);
 near(p.elevation,.94);
});
test('missing/corrupt preference falls back to original camera and never throws',()=>{
 const p=startingCameraPose(car,1.6);
 assert.deepEqual(preferredCameraPose(car,1.6,'zen',{}),p);
 assert.equal(readCameraPreference({getItem:()=>'{broken'}),null);
 assert.equal(readCameraPreference({getItem:()=>{throw Error('denied')}}),null);
 assert.equal(normalizeCameraPreference({version:1,trackId:'a',yaw:0,relativeYaw:NaN,elevation:1,zoom:1}),null);
});
test('persistence is local, valid, clamped and clearable',()=>{
 const entries=new Map(),storage={getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
 const p=cameraPreference({trackId:'zen',yaw:4,elevation:10,distance:4,heading:0,aspect:1.6});
 assert.equal(writeCameraPreference(storage,p),true);
 const saved=readCameraPreference(storage);near(saved.elevation,1.53);near(saved.zoom,2.2);assert.ok(Math.abs(saved.yaw)<=Math.PI);
 assert.ok(entries.has(CAMERA_PREF_KEY));assert.equal(writeCameraPreference(storage,null),true);assert.equal(readCameraPreference(storage),null);
});
