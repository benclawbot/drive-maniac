import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRace,stepRace,recoverCar} from '../src/race-engine.js';
import {DT} from '../src/physics.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {primaryDriveControls,driveButton,selectDrivingGamepad,prelaunchDriveKey,useDirectionalTouch,directionalInput} from '../src/mobile-controls.js';
import {createDrivetrain,stepDrivetrain,gearLabel} from '../src/engine-model.js';
const pad=(index,gas=0,brake=0)=>({index,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>i===7?{pressed:gas>0,value:gas}:i===6?{pressed:brake>.5,value:brake}:{pressed:false,value:0})});
const desktopCmd=(p,keys={},automatic=false)=>{const {gas,brake,hb}=primaryDriveControls(p,keys);return {throttle:Math.max(gas,automatic&&brake<.05&&!hb?1:0),brake,handbrake:hb};};
const trackFor=spec=>spec.id==='cascade'?prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url)))):makeCircuitRoute(spec);
test('pre-held accelerator survives button-based start, second controller and digital trigger',()=>{
 const idle=pad(0),drive=pad(1,1,.025);assert.equal(selectDrivingGamepad([idle,drive],idle),drive);
 assert.deepEqual(desktopCmd(drive),{throttle:1,brake:0,handbrake:0});
 drive.buttons[7]={pressed:true,value:0};assert.equal(desktopCmd(drive).throttle,1);
 drive.buttons[7]={pressed:true};assert.equal(desktopCmd(drive).throttle,1);
 assert.equal(selectDrivingGamepad([idle,null],drive),idle);assert.equal(selectDrivingGamepad([],drive),null);
 assert.equal(driveButton({pressed:false,value:.045}),0);assert.equal(driveButton({value:.43}),.43);
});
test('keyboard held before Start is tracked, but not controls inside editable fields or space-to-activate',()=>{
 assert.ok(prelaunchDriveKey({code:'KeyW',target:{tagName:'BUTTON'}}));
 assert.ok(prelaunchDriveKey({code:'ArrowUp',target:{tagName:'BODY'}}));
 assert.ok(!prelaunchDriveKey({code:'ArrowUp',target:{tagName:'SELECT'}}));
 assert.ok(!prelaunchDriveKey({code:'Space',target:{tagName:'BUTTON'}}));
 assert.ok(!prelaunchDriveKey({code:'KeyW',ctrlKey:true,target:{tagName:'BODY'}}));
 assert.equal(desktopCmd(null,{KeyW:true}).throttle,1);
});
test('mobile auto-throttle only drives when enabled; floating touch still overrides it, touch release brakes otherwise',()=>{
 const state={mobile:true,playing:true,direct:0,gas:0,brake:0,hb:0};
 assert.ok(useDirectionalTouch({...state,active:false,autoThrottle:false}));
 assert.ok(!useDirectionalTouch({...state,active:false,autoThrottle:true}));
 assert.ok(useDirectionalTouch({...state,active:true,autoThrottle:true}));
 assert.ok(!useDirectionalTouch({...state,gas:1,active:true,autoThrottle:false}));
});
test('N is only pre-start; first is engaged at rest in every real race, and recovery clears stale high gear',()=>{
 const d=createDrivetrain();for(let i=0;i<180;i++){stepDrivetrain(d,{speed:0,throttle:1,neutral:true});assert.equal(gearLabel(d),'N');}
 stepDrivetrain(d,{speed:0,throttle:1});assert.equal(gearLabel(d),'1');assert.equal(d.cut,0);
 d.gear=5;d.cut=.07;stepDrivetrain(d,{speed:0,throttle:1});assert.equal(gearLabel(d),'1');assert.equal(d.cut,0);
 assert.equal(gearLabel(d,true),'R');
});
test('100 independent real grids launch on held pedals; keyboard, automatic, touch and respawn also reliably pull away',()=>{
 for(const spec of CIRCUITS){
  const track=trackFor(spec);
  for(let count=1;count<=10;count++){
   const r=createRace(track,{count}),c=r.cars[0],x=c.x,z=c.z;const gas=pad(1,1,.025);r.grip=(spec.weather==='rain'?.76:spec.weather==='snow'?.52:1)*(spec.gravel?.82:1);
   for(let i=0;i<60;i++)stepRace(r,desktopCmd(selectDrivingGamepad([pad(0),gas],gas)),DT);
   assert.ok(Math.hypot(c.vx,c.vz)>8,spec.id+' '+count);assert.ok(Math.hypot(c.x-x,c.z-z)>4);
  }
  for(const type of ['keyboard','auto','touch']){
   const r=createRace(track,{count:1}),c=r.cars[0],heading=c.yaw;
   const cmd=()=>type==='keyboard'?desktopCmd(null,{KeyW:true}):type==='auto'?desktopCmd(pad(0,0,.02),{},true):directionalInput({x:0,y:-1},c,heading+Math.PI,Math.PI/2);
   for(let i=0;i<30;i++)stepRace(r,cmd(),DT);
   assert.ok(Math.hypot(c.vx,c.vz)>3,spec.id+' '+type);
   recoverCar(r,c);assert.equal(Math.hypot(c.vx,c.vz),0);
   for(let i=0;i<30;i++)stepRace(r,cmd(),DT);assert.ok(Math.hypot(c.vx,c.vz)>3,spec.id+' '+type+' recovery');
  }
 }
});
test('neutral inputs and release cannot select reverse; deliberate brake still reverses',()=>{
 const track=trackFor(CIRCUITS.find(x=>x.id==='docks')),r=createRace(track,{count:1}),c=r.cars[0];
 for(let i=0;i<60;i++)stepRace(r,desktopCmd(pad(0,0,.025)),DT);
 assert.ok(Math.hypot(c.vx,c.vz)<.3);
 for(let i=0;i<60;i++)stepRace(r,directionalInput({x:0,y:0},c,0,Math.PI/2),DT);
 assert.ok(Math.hypot(c.vx,c.vz)<.3);
 for(let i=0;i<60;i++)stepRace(r,desktopCmd(pad(0,0,1)),DT);
 assert.ok(c.vx*Math.sin(c.yaw)+c.vz*Math.cos(c.yaw)<-2);
});
