import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createPowerHud,handbrakeInput} from '../src/power-hud.js';
import {powerState} from '../src/battle.js';

function setup(){
 const elements=new Map();
 function node(){
  const attrs=new Map(),handlers=new Map(),children=new Map();
  return {style:{},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),
   addEventListener:(e,fn)=>handlers.set(e,fn),
   send:(e,args)=>handlers.get(e)(args),
   querySelector(n){if(!children.has(n))children.set(n,node());return children.get(n);}};
 }
 const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 for(const [,id] of html.matchAll(/\sid="([^"]+)"/g))elements.set(id,{...node(),id});
 const get=id=>elements.get(id);
 let ready=true;
 const hud=createPowerHud({getElementById:get},false,()=>ready);
 return {hud,get,active(v){ready=v;},take(){const input={};hud.take(input);return input;}};
}
const pad=(...held)=>({buttons:Array.from({length:16},(_,i)=>({pressed:held.includes(i),value:Number(held.includes(i))}))});
test('joypad A boosts, B fires, X handbrakes, with edges and independent simultaneous actions',()=>{
 const {hud,get,take,active}=setup();
 const none={boost:false,fire:false};
 active(false);hud.pad(pad(0));active(true);hud.pad(pad(0));
 assert.deepEqual(take(),none,'no charge spent by holding A through countdown');
 hud.pad(pad());hud.pad(pad(0));assert.deepEqual(take(),{boost:true,fire:false});
 hud.pad(pad(0));assert.deepEqual(take(),none);
 hud.pad(pad(0,1));assert.deepEqual(take(),{boost:false,fire:true});
 assert.equal(handbrakeInput(pad(0,1)),0);
 hud.pad(pad(2));assert.deepEqual(take(),none);assert.equal(handbrakeInput(pad(2)),1);
 hud.pad(pad(0,1,2));assert.deepEqual(take(),{boost:true,fire:true});
 assert.equal(get('boostKey').textContent,'A');assert.equal(get('fireKey').textContent,'B');
});
test('keyboard and touch taps are buffered for one fixed step and discarded on pause',()=>{
 const {hud,get,take}=setup();
 hud.key({code:'ShiftRight'});hud.key({code:'KeyE'});
 assert.deepEqual(take(),{boost:true,fire:true});
 hud.key({code:'ShiftLeft',repeat:true});assert.equal(take().boost,false);
 const press={button:0,preventDefault(){}};
 get('boost').send('pointerdown',press);get('fire').send('pointerdown',press);
 assert.deepEqual(take(),{boost:true,fire:true});
 get('boost').send('pointerdown',press);hud.clear();assert.equal(take().boost,false);
});
test('boost meter, item, slowdown state, and classic mode visibility follow the player',()=>{
 const {hud,get}=setup();
 const c={...powerState(),lap:0,id:0},race={cars:[c],playerIndex:0,time:1};
 hud.update(race,true,true);assert.equal(get('boostGauge').getAttribute('aria-valuenow'),'100');assert.ok(get('fire').hidden);
 race.battle={missiles:[],boxes:[[]]};c.items.push('oil');c.boostLap=0;c.boostTime=1;
 hud.update(race,true,true);assert.equal(get('boostGauge').getAttribute('aria-valuenow'),'50');
 assert.equal(get('weaponName').textContent,'Oil spill');assert.equal(get('fire').hidden,false);
 c.boostTime=0;c.slowTime=2.5;c.hitBy='minigun';hud.update(race,true,true);
 assert.equal(get('boostGauge').getAttribute('aria-valuenow'),'0');assert.match(get('combatNotice').textContent,/Minigun hit.*2.5s/);
 c.lap++;c.slowTime=0;hud.update(race,true,true);assert.equal(get('boostInfo').textContent,'Ready');
 hud.update(race,false,false);assert.ok(get('powerHud').hidden);assert.ok(get('combatNotice').hidden);
});

test('Paused race mode tabs remain selectable, with explicit Time Trial selection; only active cups lock them',()=>{
 const {hud,get}=setup();hud.mode(false,true,null);
 for(const id of ['classicMode','battleMode','timeTrialMode'])assert.equal(get(id).disabled,false);
 hud.mode(true,false,null);assert.equal(get('battleMode').getAttribute('aria-pressed'),'true');
 hud.mode(false,false,null,true);assert.equal(get('timeTrialMode').getAttribute('aria-pressed'),'true');assert.equal(get('classicMode').getAttribute('aria-pressed'),'false');
 hud.mode(false,true,{id:'cup'});for(const id of ['classicMode','battleMode','timeTrialMode'])assert.equal(get(id).disabled,true);
});
