import test from 'node:test';import assert from 'node:assert/strict';
import {surfaceVibration,playerImpact,RaceHaptics,readVibration,VIBRATION_KEY,VIBRATION_STRENGTH_KEY} from '../src/race-haptics.js';
test('surface vibration distinguishes asphalt, wet, snow, mud, gravel and curb',()=>{
 const at=(x={})=>surfaceVibration({speed:18,...x});
 const dry=at(),wet=at({weather:'rain'}),snow=at({weather:'snow'}),gravel=at({dirt:1}),mud=at({dirt:1,weather:'rain'});
 assert.ok(dry.weak<wet.weak&&wet.weak<snow.weak&&snow.weak<gravel.weak&&mud.strong>wet.strong);
 assert.ok(at({dirt:.5}).weak>dry.weak&&at({dirt:.5}).weak<gravel.weak);
 assert.ok(at({curb:true}).weak>dry.weak);assert.ok(at({speed:5}).weak<dry.weak);
 assert.deepEqual(at({grounded:false}),{strong:0,weak:0,phone:0});
 assert.deepEqual(at({speed:0}),{strong:0,weak:0,phone:0});
 assert.ok(at({surface:'puddle'}).weak===wet.weak);
});
test('only player collision, landing and reset give transients',()=>{
 assert.equal(playerImpact({kind:'impact',a:1,b:2,speed:12},0),0);
 assert.equal(playerImpact({kind:'impact',a:1,b:0,speed:12},0),1);
 assert.equal(playerImpact({kind:'landing',id:1,speed:8},0),0);
 assert.ok(playerImpact({kind:'landing',id:0,speed:8},0)>.5);
});
test('dual motor is rate limited, impact immediate and pause cancels; no simultaneous phone',()=>{
 const phone=[],calls=[];let resets=0;const h=new RaceHaptics({nav:{vibrate:n=>phone.push(n)},phone:true});
 const pad={index:0,vibrationActuator:{playEffect:(type,params)=>calls.push({type,...params}),reset:()=>resets++}};
 const c={active:true,pad,speed:18,dirt:1};h.tick(0,c);h.tick(16,c);h.tick(150,c);
 assert.equal(calls.length,2);assert.equal(phone.length,0);assert.equal(calls[0].type,'dual-rumble');assert.ok(calls[0].weakMagnitude>calls[0].strongMagnitude);
 h.event({kind:'impact',a:0,b:1,speed:12},0,170);h.tick(170,c);assert.equal(calls.length,3);assert.ok(calls[2].strongMagnitude>calls[0].strongMagnitude);
 h.tick(180,{active:false});assert.equal(resets,1);h.tick(200,{active:false});assert.equal(resets,1);
});
test('mobile duty cycle, disables and cancels, absent actuator graceful',()=>{
 const p=[];const h=new RaceHaptics({nav:{vibrate:x=>p.push(x)},phone:true});
 h.tick(0,{active:true,speed:18,dirt:1});h.tick(50,{active:true,speed:18,dirt:1});assert.equal(p.length,1);assert.ok(p[0]>30);
 h.configure({enabled:false});assert.equal(p.at(-1),0);h.tick(200,{active:true,speed:18,dirt:1});assert.equal(p.length,2);
 const no=new RaceHaptics({nav:{},phone:true});assert.doesNotThrow(()=>no.tick(0,{active:true,speed:20}));
});
test('settings default on, persist intensity independently',()=>{
 const m=new Map([[VIBRATION_KEY,'off'],[VIBRATION_STRENGTH_KEY,'0.4']]);
 assert.deepEqual(readVibration({getItem:k=>m.get(k)??null}),{enabled:false,strength:.4});
 assert.deepEqual(readVibration(null),{enabled:true,strength:1});
});
