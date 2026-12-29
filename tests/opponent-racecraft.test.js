import test from 'node:test';import assert from 'node:assert/strict';
import {opponentRacecraft,racecraftMistake} from '../src/opponent-racecraft.js';
import {AI_DIFFICULTIES,RAMP,JUMP_LANDING} from '../src/race-engine.js';
const track={n:1000,length:1000,width:9.4};
const geometry={routePose:(r,p,lateral)=>({x:lateral,z:p,y:0,yaw:0}),curvature:()=>.025,AI_DIFFICULTIES,RAMP,JUMP_LANDING};
function car(id,p,lateral,speed,y=0){return {id,progress:p,distance:p,lap:0,x:lateral,z:p,y,lateral,lane:lateral,vx:0,vz:speed,yaw:0,aiSkill:1,air:false,finished:false};}
const ai=(c,others,difficulty='hard')=>opponentRacecraft(track,c,1,others,difficulty,geometry);
test('A faster driver selects a genuinely open overtaking lane, holds commitment, and brakes until laterally clear',()=>{
 const c=car(1,400,0,20),ahead=car(2,412,0,11),blockedLeft=car(3,400,-2.4,20);
 const cmd=ai(c,[c,ahead,blockedLeft]);assert.ok(c._racecraft.lane>1.9);assert.equal(c._racecraft.decision,'pass');assert.equal(cmd.noReverse,true);assert.ok(cmd.brake>0);
 const lane=c._racecraft.lane;for(let i=0;i<15;i++)ai(c,[c,ahead,blockedLeft]);assert.equal(c._racecraft.lane,lane);assert.ok(c._racecraft.cooldown>0);
});
test('A rival entering the chosen lane mid-maneuver causes a safe yield, not a sideswipe',()=>{
 const c=car(1,400,0,20),ahead=car(2,412,0,11),left=car(3,400,-2.4,20);ai(c,[c,ahead,left]);assert.ok(c._racecraft.lane>1.9);
 const intruder=car(4,401,2.4,22);const cmd=ai(c,[c,ahead,left,intruder]);assert.equal(c._racecraft.decision,'yield');assert.equal(c._racecraft.lane,c.lateral);assert.ok(cmd.brake>0&&cmd.throttle===0);
});
test('Blocked lead and alongside rivals make the AI hold its lane, brake, and never reverse',()=>{
 const c=car(1,400,0,16),ahead=car(2,403.2,0,2),left=car(3,401,-2.4,14),right=car(4,401,2.4,14);const snapshot={x:c.x,z:c.z,vx:c.vx,vz:c.vz,progress:c.progress,distance:c.distance};
 const cmd=ai(c,[c,ahead,left,right]);assert.equal(c._racecraft.lane,0);assert.equal(cmd.throttle,0);assert.ok(cmd.brake>.95);assert.equal(cmd.noReverse,true);assert.deepEqual({x:c.x,z:c.z,vx:c.vx,vz:c.vz,progress:c.progress,distance:c.distance},snapshot);
});
test('A grade-separated rival never triggers brake/avoidance, while nearby same-level traffic does',()=>{
 const a=car(1,400,0,20),b=car(1,400,0,20),upper=car(2,406,0,2,8);assert.deepEqual(ai(a,[a,upper]),ai(b,[b]));
 const c=car(1,400,0,20),lower=car(2,406,0,5);assert.ok(ai(c,[c,lower]).brake>0);
});
test('Defensive line is non-reactive when a faster rival is alongside',()=>{
 const c=car(1,400,1.7,20),challenger=car(2,399,-1.7,24);const cmd=ai(c,[c,challenger],'expert');assert.ok(Math.abs(c._racecraft.lane-1.7)<.01);assert.ok(Math.abs(cmd.steer)<.01);
});
test('The same deterministic bounded error occurs for a given station/lap/car, never during a jump or busy sector',()=>{
 let mistakes=0;const traits={mistakeRate:.35,mistakeLoss:.18};
 for(let id=0;id<10;id++)for(let lap=0;lap<5;lap++)for(let p=100;p<900;p+=10){const c=car(id,p,0,20);c.distance=lap*track.n+p;
  const result=racecraftMistake(c,track,traits,true);assert.deepEqual(result,racecraftMistake(c,track,traits,true));assert.deepEqual(racecraftMistake(c,track,traits,false),{loss:0,offset:0});assert.ok(result.loss>=0&&result.loss<=.18&&Math.abs(result.offset)<=.52);if(result.loss>0)mistakes++;
 }assert.ok(mistakes>0&&mistakes<2000);
});
test('Jump approach narrows the racing line and avoids opportunistic lane changes',()=>{
 const c=car(1,RAMP.start-10,2.5,24),lead=car(2,RAMP.start-3,0,22);ai(c,[c,lead]);assert.equal(c._racecraft.decision,'jump');assert.ok(Math.abs(c._racecraft.lane)<.5);
});
