import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {starterCircuit,validateCustomCircuit,saveCustomCircuit,readCustomDraft,readCustomCircuit,listCustomCircuits,listPlayableCustomCircuits,deleteCustomCircuit} from '../src/circuit-editor.js';
import {makeCircuitRoute} from '../src/circuit-catalog.js';
import {createRace,stepRace} from '../src/race-engine.js';
const store=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
// Approximate control points traced from the reported thirteen-point,
// multi-crossing hairpin layout. Deliberately reproduce the original failure.
const points=[[-78,-29,.8],[-41,116,.8],[12,-54,.8],[49,-66,.8],[83,-31,.8],[-10,92,.8],[85,30,.8],[104,65,.8],[50,57,.8],[-24,-7,.8],[-31,35,.8],[-78,46,.8],[-92,13,.8]];
test('reported tight multi-crossing design saves intact and a five-car five-lap race completes',()=>{
 const storage=store(),spec={...starterCircuit('island'),name:'Hairpin chaos',points};
 const saved=saveCustomCircuit(spec,storage);assert.ok(saved.ok);assert.ok(saved.playable);assert.deepEqual(readCustomDraft(spec.id,storage).points,points);
 const route=makeCircuitRoute(readCustomCircuit(spec.id,storage));assert.deepEqual(route,saved.route);
 assert.ok(route.length>750);assert.ok(route.crossings.length>=3);assert.equal(route.expectedCrossings,route.crossings.length);assert.equal(route.bridgeComplete,true);
 for(const span of route.crossings){assert.ok(span.clearance>=5.9);assert.ok(span.minClearance>=5.9);}
 for(let i=1;i<route.bridgeSpans.length;i++)assert.ok(route.bridgeSpans[i-1].end<route.bridgeSpans[i].start);
 const race=createRace(route,{count:5,difficulty:'hard'});for(let i=0;i<100000&&!race.cars[0].finished;i++)stepRace(race,{},1/60,{autopilot:true});
 assert.ok(race.cars[0].finished);assert.equal(race.cars[0].lap,5);
 assert.equal(race.cars[0].respawns,0);
 console.log('Recreated hairpins, '+Math.round(route.length)+'m, '+route.crossings.length+' crossings, five laps '+race.time.toFixed(1)+'s');
});
test('unfinished drawings survive save, reload, edit and removal without altering others',()=>{
 const storage=store(),draft=starterCircuit('island');draft.points=[[0,0,.8],[32,0,.8]];assert.equal(saveCustomCircuit(draft,storage).playable,false);
 const other=starterCircuit('canyon');assert.ok(saveCustomCircuit(other,storage).playable);
 assert.equal(listCustomCircuits(storage).length,2);assert.equal(listPlayableCustomCircuits(storage).length,1);
 assert.deepEqual(readCustomDraft(draft.id,storage).points,draft.points);assert.equal(readCustomCircuit(draft.id,storage),null);
 draft.points=points;draft.name='Finished draft';assert.ok(saveCustomCircuit(draft,storage).playable);assert.equal(listCustomCircuits(storage).length,2);assert.equal(listPlayableCustomCircuits(storage).length,2);
 assert.ok(deleteCustomCircuit(draft.id,storage));assert.equal(readCustomDraft(draft.id,storage),null);assert.equal(listCustomCircuits(storage).length,1);
});
test('production library and editor preserve continuous controller access and distinguish drafts from race-ready circuits',()=>{
 const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),src=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),editor=fs.readFileSync(new URL('../src/circuit-editor.js',import.meta.url),'utf8');
 assert.match(html,/id="customTracksContainer"/);assert.match(src,/mountCustomTrackLibrary\(/);assert.match(src,/show\('customTracksContainer'\)/);
 assert.match(src,/listPlayableCustomCircuits\(\)/);assert.match(editor,/\$\('save'\)\.disabled=false/);assert.match(editor,/readCustomDraft\(e.target.value,storage\)/);
 assert.match(editor,/play.disabled=!v.ok/);assert.match(editor,/Confirm delete/);
});

test('all generated crossings in playable drafts are grade separated; tangled drawings are still saved',()=>{
 const storage=store();let seed=12345;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);let count=0;
 for(let k=0;k<16;k++){const c=starterCircuit('island');c.id='custom-crossing-fuzz-'+k;c.points=Array.from({length:9},()=>[(random()-.5)*220,(random()-.5)*220,2]);const saved=saveCustomCircuit(c,storage);assert.ok(saved.ok);
  if(saved.playable){assert.equal(saved.route.expectedCrossings,saved.route.crossings.length);assert.ok(saved.route.crossings.every(b=>b.minClearance>=5.9));count++;}
 }
 assert.equal(listCustomCircuits(storage).length,16);assert.ok(count>0);
});
