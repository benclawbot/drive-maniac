import test from 'node:test';
import assert from 'node:assert/strict';
import {RIVAL_PROFILES,getRivalProfile,driverIdentity,rivalConditions,rivalPaceFactor,rivalRaceTraits} from '../src/rival-personality.js';
import {opponentRacecraft} from '../src/opponent-racecraft.js';
import {AI_DIFFICULTIES,RAMP,JUMP_LANDING} from '../src/race-engine.js';

const track={n:1000,length:1000,width:10,stuntGap:false};
const geometry={routePose:(r,p,lateral)=>({x:lateral,z:p,y:0,yaw:0}),curvature:()=>.067,AI_DIFFICULTIES,RAMP,JUMP_LANDING};
const car=(id,rank=3)=>({id,rank,progress:400,distance:400,lap:0,x:0,z:400,y:0,lateral:0,lane:0,vx:0,vz:13,yaw:0,aiSkill:1,air:false,finished:false});

test('Nine fixed rival profiles and player livery are distinct and reproducible',()=>{
 assert.equal(RIVAL_PROFILES.length,9);
 assert.equal(new Set(RIVAL_PROFILES.map(p=>p.name)).size,9);
 assert.equal(new Set(RIVAL_PROFILES.map(p=>p.style)).size,9);
 assert.equal(driverIdentity(0).name,'You');assert.equal(driverIdentity(0).accent,'#e91d20');
 const roster=Array.from({length:10},(_,id)=>driverIdentity(id));
 assert.equal(new Set(roster.map(p=>p.accent)).size,10);
 for(let id=1;id<10;id++){
  assert.equal(roster[id].name,getRivalProfile(id).name);
  assert.deepEqual(driverIdentity(id),roster[id]);
  assert.equal(getRivalProfile(id),getRivalProfile(id));
  assert.equal(roster[id].number,id+1);
 }
 assert.equal(driverIdentity(2,2).isPlayer,true);
 assert.equal(driverIdentity(2,2).accent,'#e91d20');
 assert.equal(driverIdentity(0,2).accent,'#185fdd');
});

test('Different strengths are exposed by the actual current weather and track curves',()=>{
 const overtaker=getRivalProfile(1),precision=getRivalProfile(2),rain=getRivalProfile(3),rally=getRivalProfile(7);
 assert.equal(rivalConditions(1,track),'dry');
 assert.equal(rivalConditions(.76,track),'wet');
 assert.equal(rivalConditions(.52,track),'snow');
 assert.equal(rivalConditions(.82,{gravel:true}),'dry');
 assert.equal(rivalConditions(.82*.76,{gravel:true}),'wet');
 assert.equal(rivalConditions(.82*.52,{gravel:true}),'snow');
 assert.ok(rivalPaceFactor(overtaker,.005,1,track)>rivalPaceFactor(precision,.005,1,track));
 assert.ok(rivalPaceFactor(precision,.10,1,track)>rivalPaceFactor(overtaker,.10,1,track));
 assert.ok(rivalPaceFactor(rain,.05,.76,track)>rivalPaceFactor(overtaker,.05,.76,track));
 assert.ok(rivalPaceFactor(rally,.08,.82,{gravel:true})>rivalPaceFactor(overtaker,.08,.82,{gravel:true}));
});

test('Defender and attacker have different lane commitment but invariant safety and bounded inputs',()=>{
 const base={aggression:.82,headway:.48,passDelay:.88,mistakeRate:.10,mistakeLoss:.10};
 const a=rivalRaceTraits(getRivalProfile(1),base,1,track);
 const d=rivalRaceTraits(getRivalProfile(4),base,1,track);
 assert.ok(a.aggression>d.aggression&&a.headway<d.headway&&a.passDelay<d.passDelay);
 assert.ok(rivalRaceTraits(getRivalProfile(1),base,.52,track).headway>a.headway);
 const output=[];
 for(let id=0;id<10;id++){
  const c=car(id),ahead={...car(20),z:403.2,progress:403.2,distance:403.2,vz:1},left={...car(21),x:-2.3,lateral:-2.3,z:401,progress:401,vz:13},right={...car(22),x:2.3,lateral:2.3,z:401,progress:401,vz:13};
  const before={x:c.x,z:c.z,vx:c.vx,vz:c.vz,distance:c.distance,rank:c.rank};
  const cmd=opponentRacecraft(track,c,1,[c,ahead,left,right],'expert',geometry);
  assert.equal(cmd.throttle,0);assert.ok(cmd.brake>0.95);assert.equal(cmd.noReverse,true);
  assert.ok(Math.abs(cmd.steer)<=1&&cmd.brake<=1&&cmd.handbrake<=1);
  assert.deepEqual({x:c.x,z:c.z,vx:c.vx,vz:c.vz,distance:c.distance,rank:c.rank},before);
  // At low speed all upgraded drivers may legitimately command full throttle.
  // Compare their real unsaturated decisions near the corner speed instead.
  const moving={...car(id),vz:Math.sqrt(5.9/.067)*AI_DIFFICULTIES.normal.pace-.3};output.push(opponentRacecraft(track,moving,1,[],'normal',geometry).throttle);
 }
 assert.ok(new Set(output.map(v=>v.toFixed(4))).size>=3);
});

test('Profiles do not rubber-band against player position or race rank',()=>{
 for(let id=1;id<=9;id++){
  const lead=car(id,1),last=car(id,9);
  for(const difficulty of Object.keys(AI_DIFFICULTIES)){
   assert.deepEqual(opponentRacecraft(track,lead,.76,[],difficulty,geometry),opponentRacecraft(track,last,.76,[],difficulty,geometry));
  }
 }
});
test('Mixed-route dirt is treated as dry dirt rather than wet asphalt, with continuous rally specialization',()=>{
 const rally=getRivalProfile(7),rain=getRivalProfile(3),mixed={...track,gravel:false,surfaceSectors:[{start:400,end:480,fadeMetres:10}]};
 assert.equal(rivalConditions(.82,mixed,1),'dry');
 assert.equal(rivalConditions(.91,mixed,.5),'dry');
 assert.equal(rivalConditions(.82*.76,mixed,1),'wet');
 const dryMid=rivalPaceFactor(rally,.052,.91,mixed,.5),dryCore=rivalPaceFactor(rally,.052,.82,mixed,1),dryRoad=rivalPaceFactor(rally,.052,1,mixed,0);
 assert.ok(dryRoad<dryMid&&dryMid<dryCore&&Math.abs(dryMid-(dryRoad+dryCore)/2)<1e-12);
 assert.ok(rivalPaceFactor(rally,.052,.82,mixed,1)>rivalPaceFactor(rain,.052,.82,mixed,1));
});
