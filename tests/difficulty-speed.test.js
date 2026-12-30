import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {carState,stepCar,MAX_DRIVE_SPEED,DT} from '../src/physics.js';
import {directionalInput} from '../src/mobile-controls.js';
import {createRace,stepRace,raceAI,routePose,AI_DIFFICULTIES,DEFAULT_OPPONENT_DIFFICULTY,setRaceDifficulty} from '../src/race-engine.js';
import {prepareHeroRoute} from '../src/hero-route.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
test('Manual full joystick never triggers artificial braking on a sharp direction change',()=>{
 const c=carState(0,0,0);c.vz=22;const input=directionalInput({x:1,y:0},c,0,Math.PI/2,1);
 assert.equal(input.throttle,1);assert.equal(input.brake,0);assert.equal(input.fastDrive,true);
 const assist=directionalInput({x:1,y:0},c,0,Math.PI/2,1,6);assert.ok(assist.brake>0);assert.equal(assist.fastDrive,false);
});
test('Full manual throttle reaches approximately 86 km/h on a level straight; release brakes',()=>{
 const c=carState(0,0,0);for(let i=0;i<60*25;i++)stepCar(c,directionalInput({x:0,y:1},c,0,Math.PI/2),1,DT);
 const speed=Math.hypot(c.vx,c.vz);assert.ok(speed>MAX_DRIVE_SPEED-.2&&speed<=MAX_DRIVE_SPEED+.2);for(let i=0;i<60*3;i++)stepCar(c,directionalInput({x:0,y:0},c,0,Math.PI/2),1,DT);assert.ok(Math.hypot(c.vx,c.vz)<10);
 console.log('TOP SPEED',speed*3.6);
});
test('Difficulty is a real opponent pace setting and does not modify player inputs',()=>{
 assert.deepEqual(Object.keys(AI_DIFFICULTIES),['easy','normal','hard','expert']);
 const r=createRace(track,{difficulty:'expert'});assert.equal(r.difficulty,'expert');const q=routePose(track,200,0);let c=carState(q.x,q.z,q.yaw,200);c.lateral=0;c.aiSkill=1;c.lane=0;c.y=q.y;c.vx=Math.sin(q.yaw)*22.5;c.vz=Math.cos(q.yaw)*22.5;
 const easy=raceAI(track,c,1,[],'easy'),expert=raceAI(track,c,1,[],'expert');assert.ok(expert.throttle>easy.throttle);assert.ok(expert.brake<easy.brake);
});
test('All difficulty levels complete a five-car race, with easy and expert distinct pace',()=>{
 const times={};for(const difficulty of Object.keys(AI_DIFFICULTIES)){const r=createRace(track,{count:5,difficulty});for(let i=0;i<60*500&&!r.done;i++)stepRace(r,{},DT,{autopilot:true});assert.ok(r.done,difficulty);times[difficulty]=Math.min(...r.cars.map(c=>c.finishTime));}
 console.log('AI DIFFICULTY TIMES',times);assert.ok(times.easy>times.normal&&times.normal>times.hard&&times.hard>times.expert);assert.ok(times.easy<250&&times.normal<205&&times.hard<190&&times.expert<180);
});

test('Hard is the tougher default; changing difficulty in a paused race does not reset position, time or laps',()=>{
 assert.equal(DEFAULT_OPPONENT_DIFFICULTY,'hard');
 const r=createRace(track,{count:5,difficulty:DEFAULT_OPPONENT_DIFFICULTY});
 assert.ok(setRaceDifficulty(r,'expert'));assert.equal(r.difficulty,'expert');assert.equal(r.mixedDifficulty,false);
 for(let i=0;i<120;i++)stepRace(r,{steer:0,throttle:1},DT);
 const t=r.time,poses=r.cars.map(c=>[c.x,c.y,c.z,c.lap,c.progress]);
 assert.ok(setRaceDifficulty(r,'easy'));assert.equal(r.difficulty,'easy');assert.equal(r.mixedDifficulty,true);
 assert.equal(r.time,t);assert.deepEqual(r.cars.map(c=>[c.x,c.y,c.z,c.lap,c.progress]),poses);
 assert.equal(setRaceDifficulty(r,'invalid'),false);assert.equal(r.difficulty,'easy');
});
