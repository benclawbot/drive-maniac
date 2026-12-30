import test from 'node:test';
import assert from 'node:assert/strict';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {planCircuitSurfaces} from '../src/circuit-surfaces.js';
import {planCircuitHazards} from '../src/circuit-hazards.js';
import {createRace,stepRace} from '../src/race-engine.js';
import {DT} from '../src/physics.js';

// Player-supplied result: Rainforest Run, Wet, five laps, five entrants,
// Hard, 5:01.6. Use the same route, hazards, weather grip, checkpoint and
// full race simulation. ID 0 is a synthetic driver, not a reconstruction of
// the human's inputs. Compare the four rival finish times against that result.
const target=301.6;
const ratios={easy:[1.15,1.25],normal:[1.06,1.12],hard:[.99,1.01],expert:[.92,.96]};
const before={easy:401.25,normal:350.91,hard:316.31,expert:289.28};
for(const difficulty of Object.keys(ratios))test('Rainforest wet five laps: '+difficulty+' matches the human benchmark difficulty ladder',()=>{
 const spec=CIRCUITS.find(c=>c.id==='rainforest'),track=makeCircuitRoute(spec);
 track.surfaceSectors=planCircuitSurfaces(track,spec);track.hazards=planCircuitHazards(track,spec);
 const race=createRace(track,{count:5,laps:5,difficulty});race.grip=.76;
 for(let tick=0;tick<60*600&&!race.done;tick++)stepRace(race,{},DT,{autopilot:true});
 assert.ok(race.done&&race.cars.every(c=>c.lap===5&&c.missedLandings===0));
 const rivals=race.cars.filter(c=>c.id!==0).map(c=>c.finishTime).sort((a,b)=>a-b);
 const median=(rivals[1]+rivals[2])/2,[low,high]=ratios[difficulty];
 assert.ok(median>=target*low&&median<=target*high,`${difficulty} median ${median} misses target window`);
 assert.ok(median<before[difficulty]);
 if(difficulty==='hard'){
  assert.ok(rivals[0]<target&&rivals[3]>target,'a benchmark drive should be racing the rivals, not leaving them behind');
  assert.ok(rivals[3]-rivals[0]<5,'a genuinely close field');
 }
 console.log('HUMAN CALIBRATION',difficulty,rivals.map(t=>t.toFixed(2)).join(', '),'median',median.toFixed(2),'V48',before[difficulty]);
});
