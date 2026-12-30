import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {makeCircuitRoute,CUSTOM_STUNT_LEVELS} from '../src/circuit-catalog.js';
import {starterCircuit,validateCustomCircuit,saveCustomCircuit,readCustomCircuit,readCustomDraft,CUSTOM_ROAD_LEVELS} from '../src/circuit-editor.js';
import {createRace,stepRace} from '../src/race-engine.js';
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
test('editor has 0–5 ramps, three independent ramp heights and three actual road-deck level presets',()=>{
 const editor=fs.readFileSync(new URL('../src/circuit-editor.js',import.meta.url),'utf8');
 const select=key=>editor.match(new RegExp('data-e="'+key+'">([\\s\\S]*?)<\\/select>'))?.[1]||'';
 assert.deepEqual([...select('ramps').matchAll(/value="(\d)"/g)].map(m=>+m[1]),[0,1,2,3,4,5]);
 assert.deepEqual([...select('stuntLevel').matchAll(/value="(\d)"/g)].map(m=>+m[1]),[1,2,3]);
 assert.deepEqual([...select('roadLevel').matchAll(/value="(\d)"/g)].map(m=>+m[1]),[1,2,3]);
 assert.deepEqual(CUSTOM_ROAD_LEVELS,[.8,8,16]);
});
test('every count persists; legacy default preserved, invalid counts and tiers clamped, draft settings retained',()=>{
 const store=storage(),s=starterCircuit('island','oval');
 for(let count=0;count<=5;count++){
  s.stuntCount=count;s.stuntLevel=2;
  const saved=saveCustomCircuit(s,store);assert.ok(saved.playable);
  assert.equal(saved.route.stunts.length,count);assert.equal(readCustomCircuit(s.id,store).stuntCount,count);
  assert.deepEqual(makeCircuitRoute(readCustomCircuit(s.id,store)),saved.route);
 }
 s.stuntCount=99;s.stuntLevel=99;assert.equal(validateCustomCircuit(s).spec.stuntCount,5);assert.equal(validateCustomCircuit(s).spec.stuntLevel,3);
 s.stuntCount=-99;s.stuntLevel=-99;assert.equal(validateCustomCircuit(s).spec.stuntCount,0);assert.equal(validateCustomCircuit(s).spec.stuntLevel,1);
 delete s.stuntLevel;s.stuntCount=2;const legacy=saveCustomCircuit(s,store);assert.equal(legacy.spec.stuntLevel,2);
 s.points=[];s.stuntCount=5;s.stuntLevel=3;
 assert.equal(saveCustomCircuit(s,store).playable,false);assert.equal(readCustomDraft(s.id,store).stuntLevel,3);assert.equal(readCustomDraft(s.id,store).stuntCount,5);
});
for(const tier of CUSTOM_STUNT_LEVELS)test('five Level '+tier.level+' jumps produce physical road crests and complete five racing laps',()=>{
 const store=storage(),s=starterCircuit('island','oval');s.stuntCount=5;s.stuntLevel=tier.level;
 const v=saveCustomCircuit(s,store);assert.ok(v.playable);assert.equal(v.route.stunts.length,5);
 const restored=readCustomCircuit(s.id,store);assert.equal(restored.stuntLevel,tier.level);
 const track=makeCircuitRoute(restored);assert.deepEqual(track,v.route);
 const base=makeCircuitRoute({...restored,stuntCount:0});
 for(let k=0;k<track.stunts.length;k++){
  const st=track.stunts[k];assert.ok(st.rise>=tier.minRise-1e-6&&st.rise<=tier.rise+1e-6);
  assert.ok(Math.abs(track.samples[st.lip].y-base.samples[st.lip].y-st.rise)<1e-7);
  assert.ok(st.launchGrade>.088&&st.launchGrade<.226);
  if(k>0)assert.ok(track.stunts[k-1].end<st.start);
  for(let j=st.start;j<st.end;j++){
   const p=track.samples[j],q=track.samples[j+1];assert.ok(Math.abs(q.y-p.y)/(track.length/track.n)<.226);
  }
 }
 const race=createRace(track,{count:5,laps:5,difficulty:'hard'});
 for(let i=0;i<60*500&&!race.done;i++)stepRace(race,{},1/60,{autopilot:true});
 assert.ok(race.done);assert.ok(race.cars.every(c=>c.lap===5&&c.jumps===c.landings+c.missedLandings));
 assert.equal(race.cars[0].jumps,25);assert.equal(race.cars[0].landings,25);assert.equal(race.cars[0].respawns,0);
 console.log('Level',tier.level,'5 crests, 5 laps:',race.time.toFixed(1),'s; player 25 clean jumps, rivals',race.cars.slice(1).map(c=>c.missedLandings).join(','));
});
test('three road levels survive save and translate into actual smooth drivable 3D deck heights',()=>{
 const store=storage(),s=starterCircuit('island','oval');s.stuntCount=0;
 s.points.forEach((p,i)=>p[2]=CUSTOM_ROAD_LEVELS[[0,0,1,2,2,2,1,0][i]]);
 const v=saveCustomCircuit(s,store);assert.ok(v.playable);assert.deepEqual(readCustomCircuit(s.id,store).points,s.points);
 for(const [x,z,y] of s.points){
  const q=v.route.samples.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b);
  assert.ok(Math.abs(q.y-y)<.5);
 }
 assert.ok(v.maxGrade<=.23);
});
test('requested high jumps never overlap either branch of a grade-separated crossing, even if fewer fit',()=>{
 const s=starterCircuit('island','oval');s.stuntCount=5;s.stuntLevel=3;
 s.points=[[-70,-70,1],[70,70,1],[90,0,1],[70,-70,1],[-70,70,1],[-90,0,1]];
 const v=validateCustomCircuit(s);assert.ok(v.ok);assert.ok(v.route.crossings.length);
 for(const span of v.route.crossings){
  assert.ok(span.minClearance>=5.9);
  for(const st of v.route.stunts){
   assert.ok(st.end<span.start||st.start>span.end);
   assert.ok(st.end<span.lowerStart||st.start>span.lowerEnd);
  }
 }
 assert.ok(v.route.stunts.length<=5);
});
