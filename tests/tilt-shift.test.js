import test from 'node:test';import assert from 'node:assert/strict';
import {TILT_DEFAULTS,normalizeTilt,loadTilt,saveTilt,focusMask} from '../src/tilt-shift.js';
test('tilt settings clamp invalid values and reject unknown types',()=>{assert.deepEqual(normalizeTilt({enabled:1,type:'bad',blur:999,radius:-12,feather:NaN,angle:-180,offset:100}),{enabled:false,type:'linear',blur:32,radius:5,feather:25,angle:-90,offset:35});});
test('tilt stays off by default and settings round trip',()=>{const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};assert.deepEqual(loadTilt(storage),TILT_DEFAULTS);const s=normalizeTilt({enabled:true,type:'radial',radius:40,blur:19});saveTilt(storage,s);assert.deepEqual(loadTilt(storage),s);});
test('linear band focus rotates with angle, and its center stays sharp',()=>{const s={radius:20,feather:10};assert.equal(focusMask(.5,.5,1,s),0);assert.equal(focusMask(.9,.5,1,s),0);assert.equal(focusMask(.5,.9,1,s),1);assert.equal(focusMask(.9,.5,1,{...s,angle:90}),1);assert.equal(focusMask(.5,.9,1,{...s,angle:90}),0);});
test('radial focus uses aspect-correct geometry',()=>{const s={type:'radial',radius:20,feather:20};assert.ok(Math.abs(focusMask(.6,.5,2,s)-focusMask(.5,.7,2,s))<1e-9);assert.equal(focusMask(.5,.5,2,s),0);});
test('focus offset moves the sharp region, with a continuous feather',()=>{const s={radius:10,feather:40,offset:25};assert.equal(focusMask(.5,.75,1,s),0);assert.ok(focusMask(.5,.95,1,s)>0&&focusMask(.5,.95,1,s)<1);});

test('lookahead focus shifts with the off-center driver and preserves manual offset',()=>{const s={type:'radial',radius:20,feather:15,offset:0};assert.equal(focusMask(.3,.28,1.6,s,{x:-.2,y:-.22}),0);assert.ok(focusMask(.5,.5,1.6,s,{x:-.2,y:-.22})>.9);});

test('all six saved choices survive closing, reopening and another race load',()=>{
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const chosen={enabled:true,type:'linear',blur:7,radius:27,feather:25,angle:-38,offset:12};
 saveTilt(storage,chosen);
 assert.deepEqual(loadTilt(storage),chosen);
 saveTilt(storage,loadTilt(storage));
 assert.deepEqual(loadTilt(storage),chosen);
 assert.deepEqual(loadTilt({getItem(){throw new Error('blocked')}}),TILT_DEFAULTS);
});
