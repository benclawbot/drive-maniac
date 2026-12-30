import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {createRace,stepRace,AI_DIFFICULTIES} from '../src/race-engine.js';
import {DT,MAX_DRIVE_SPEED} from '../src/physics.js';

// V46 reference: median of five legitimate one-lap finish times, fixed
// 60 Hz engine, stock circuit defaults and grip. Measured from the previous
// live commit, not theoretical targets or synthetic speed assignments.
const before={
 cascade:[48.5,42.1,38.8,35.9],alpine:[107.7,92.1,86.8,82.8],
 neon:[86.5,76.2,73.4,71.4],vineyard:[93.4,82.5,79.1,76.3],
 rainforest:[97.8,83.8,78,73.7],canyon:[82.7,74.0,71.3,69.0],
 docks:[92.5,82.2,78.8,76],zen:[76.2,66.8,64.2,63],
 autumn:[87,76.1,71.3,67.9],island:[89.5,78.2,73.6,70.1]
};
const levels=['easy','normal','hard','expert'];
const course=spec=>spec.id==='cascade'?prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url)))):makeCircuitRoute(spec);
for(const spec of CIRCUITS)test('V47 '+spec.name+': five-car races are faster and each difficulty is distinct',()=>{
 const track=course(spec),times=[];
 for(const [i,difficulty] of levels.entries()){
  const race=createRace(track,{count:5,laps:1,difficulty});race.grip=(spec.weather==='rain'?.76:spec.weather==='snow'?.52:1)*(spec.gravel?.82:1);
  for(let tick=0;tick<60*220&&!race.done;tick++)stepRace(race,{},DT,{autopilot:true});
  assert.ok(race.done,difficulty+' five-car grid failed to finish');
  assert.ok(race.cars.every(c=>c.lap===1&&c.jumps===c.landings+c.missedLandings));
  const median=race.cars.map(c=>c.finishTime).sort((a,b)=>a-b)[2];
  assert.ok(median<before[spec.id][i]*.975,difficulty+' did not improve by at least 2.5%');
  if(i>0)assert.ok(median<times[i-1]*.99,difficulty+' must be measurably tougher than previous tier');
  times.push(median);
 }
 console.log('V47 PACE',spec.id,'V46',before[spec.id].join('/'),'V47',times.map(v=>v.toFixed(2)).join('/'));
});
test('Player physics and selectable difficulty ladder remain unchanged',()=>{
 assert.deepEqual(Object.keys(AI_DIFFICULTIES),levels);
 assert.equal(MAX_DRIVE_SPEED,24);
 const track=course(CIRCUITS[0]),races=levels.map(difficulty=>createRace(track,{count:1,difficulty}));
 for(let n=0;n<300;n++)for(const r of races)stepRace(r,{throttle:1,steer:n<100?.6:0,brake:n>250?1:0},DT);
 for(const race of races.slice(1))assert.deepEqual(race.cars[0],races[0].cars[0]);
});
