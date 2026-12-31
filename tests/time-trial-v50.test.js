import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import fs from 'node:fs';
import {createGhostStore,TimeTrialSession,SectorTimer,ghostKey,validGhost,sampleGhost,formatSplitTime,formatSplitDelta,updateSectorHud,lapGhostKey,extractFlyingLap} from '../src/time-trial.js';
import {createGhostView,drawGhost2D} from '../src/ghost-view.js';
import {createRace,stepRace} from '../src/race-engine.js';
import {makeCircuitRoute,getCircuit} from '../src/circuit-catalog.js';
import {planCircuitHazards} from '../src/circuit-hazards.js';
import {DT} from '../src/physics.js';

const track=()=>({id:'custom-test',n:900,length:600,width:10,samples:[{x:0,y:0,z:0},{x:10,y:0,z:8},{x:4,y:0,z:14}],stunts:[{start:100,end:110}]});
const race=(t=track(),count=1)=>({track:t,time:0,cars:Array.from({length:count},(_,id)=>({id,x:0,y:1,z:0,yaw:Math.PI-.01,roadYaw:0,vx:1,vz:10,distance:-5,respawns:0,finished:false})),lapGoal:5,playerIndex:0,events:[]});
const local=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),m}};
async function drive(session,r,weather='sun',speed=3){
 await session.begin(r,weather);
 for(let i=1;i<=15;i++){
  r.time=i*speed;Object.assign(r.cars[0],{distance:i*r.track.n/3,x:i*2,z:i*3,yaw:-Math.PI+.01,finished:i===15,finishTime:i===15?r.time:null});session.record(r,weather);
 }
 return await session.finish(r,weather);
}
test('First genuine complete solo run stores a PB ghost; slower runs preserve it across a fresh store',async()=>{
 const storage=local(),first=new TimeTrialSession(createGhostStore({storage})),r=race();assert.equal(first.ghost(0),null);
 const saved=await drive(first,r);assert.ok(saved.saved&&saved.persistent);assert.equal(saved.record.bestTime,45);assert.equal(saved.record.splits.length,15);assert.ok(validGhost(saved.record,first.key,5));assert.equal(saved.record.splits.at(-1),r.cars[0].finishTime);
 const second=new TimeTrialSession(createGhostStore({storage}));await second.begin(race(),'sun');assert.equal(second.best.bestTime,45);assert.ok(second.ghost(3));assert.equal(second.ghost(46),null);
 const slower=await drive(second,race(),'sun',4);assert.equal(slower.saved,false);assert.equal(slower.record.bestTime,45);
 const faster=await drive(second,race(),'sun',2);assert.equal(faster.saved,true);assert.equal(faster.record.bestTime,30);
});
test('Weather and actual geometry/ramp/contact layout separate ghost records',async()=>{
 const storage=local(),s=new TimeTrialSession(createGhostStore({storage}));await drive(s,race());
 const base=track(),edited=track();edited.samples[1].x+=.2;
 const ramps=track();ramps.stunts[0].start++;
 assert.notEqual(ghostKey(base,'sun'),ghostKey(base,'rain'));
 assert.notEqual(ghostKey(base,'sun'),ghostKey(edited,'sun'));
 assert.notEqual(ghostKey(base,'sun'),ghostKey(ramps,'sun'));
 assert.notEqual(ghostKey(base,'sun',5),ghostKey(base,'sun',3));
 await s.begin(race(),'snow');assert.equal(s.best,null);
 await s.begin(race(edited),'sun');assert.equal(s.best,null);
});
test('No ghost saved for aborted, mixed-weather, battle, multi-racer or diagnostic runs',async()=>{
 const storage=local(),s=new TimeTrialSession(createGhostStore({storage})),r=race();
 await s.begin(r,'sun');r.time=1;r.cars[0].distance=100;s.record(r,'sun');assert.equal(await s.finish(r,'sun'),null);assert.equal(storage.m.size,0);
 await s.begin(race(),'sun');s.weatherChanged('rain');assert.equal(s.recordable,false);assert.equal(s.mixedWeather,true);assert.equal(s.ghost(0),null);
 const multi=await drive(s,race(track(),2));assert.equal(multi,null);
 const battle=race();battle.battle={};assert.equal(await drive(s,battle),null);
 await s.begin(race(),'sun',{allowGhost:false});assert.equal(s.recordable,false);assert.equal(s.best,null);assert.equal(storage.m.size,0);
});
test('Sector gates interpolate fixed-step times and never increment again when reversing',()=>{
 const r=race(),timer=new SectorTimer(r,[2,4,6,8,10,12,14,16,18,20,22,24,26,28,30]),c=r.cars[0];
 c.distance=305;timer.record(2,c);assert.equal(timer.splits.length,1);assert.ok(timer.splits[0]<2);assert.equal(timer.last.sector,1);assert.ok(timer.last.delta<0);
 c.distance=250;timer.record(3,c);c.distance=400;timer.record(4,c);assert.equal(timer.splits.length,1);
 c.distance=610;timer.record(5,c);assert.equal(timer.splits.length,2);assert.equal(timer.last.sector,2);assert.ok(timer.last.delta>0);
 c.distance=905;c.respawns++;timer.record(6,c);assert.equal(timer.splits[2],6);assert.equal(timer.snapshot(6).lap,2);
 assert.equal(formatSplitTime(59.999),'1:00.00');assert.equal(formatSplitDelta(-.21),'−0.21 s');assert.equal(formatSplitDelta(.5),'+0.50 s');
});
test('Actual fixed-step five-lap race stores complete timed gates and real positions; no race mutation',async()=>{
 const spec=getCircuit('rainforest'),t=makeCircuitRoute(spec);t.hazards=planCircuitHazards(t,spec);
 const r=createRace(t,{count:1,laps:5,difficulty:'hard'}),s=new TimeTrialSession(createGhostStore({storage:local()}));r.grip=.76;
 await s.begin(r,'rain');assert.equal(s.best,null);
 for(let i=0;i<60*800&&!r.cars[0].finished;i++){stepRace(r,{},DT,{autopilot:true});s.record(r,'rain');}
 assert.ok(r.cars[0].finished);const before=structuredClone(r),result=await s.finish(r,'rain');assert.equal(result.saved,true);assert.equal(result.record.splits.length,15);
 const pose=sampleGhost(result.record,r.time),player=r.cars[r.playerIndex];assert.ok(Math.hypot(pose.x-player.x,pose.y-player.y,pose.z-player.z)<.01);
 assert.deepEqual(r,before);
 console.log('ACTUAL 5 LAP GHOST',r.time.toFixed(3),'seconds',result.record.data.length/17,'poses',result.record.data.byteLength,'bytes');
});
test('Ghost uses shortest angle interpolation and never glides across a respawn',async()=>{
 const s=new TimeTrialSession(createGhostStore({storage:local()})),r=race();await s.begin(r,'sun');const c=r.cars[0];
 r.time=.1;Object.assign(c,{x:1,yaw:-Math.PI+.01});s.record(r,'sun');
 r.time=.2;Object.assign(c,{x:40,respawns:1,respawnFlickerUntil:.7});r.events=[{kind:'jump-miss',id:0}];s.record(r,'sun');
 const recording={data:Float32Array.from(s.data),bestTime:.2};
 assert.ok(Math.abs(Math.abs(sampleGhost(recording,.05).yaw)-Math.PI)<.001);assert.ok(Math.abs(sampleGhost(recording,.05).x-.5)<.001);
 assert.equal(sampleGhost(recording,.199).x,1);assert.equal(sampleGhost(recording,.2).x,40);
});
test('Ghost visual reuses normal GT3 geometry, is nonphysical, depth tested, and hides near player',()=>{
 const scene=new T.Scene(),geometry=new T.BoxGeometry(1,2,3),base=new T.MeshBasicMaterial();
 const parts=[{name:'body',batch:{geometry,material:base},pivot:new T.Vector3(),local:new T.Matrix4()}];
 const view=createGhostView(scene,parts),pose={x:8,y:1,z:0,yaw:0,roadYaw:0,steer:0,spin:0},player={x:0,y:1,z:0};
 assert.equal(view.group.visible,false);view.update(pose,player,1);assert.equal(view.group.visible,true);
 const mesh=view.group.children[0];assert.equal(mesh.geometry,geometry);assert.notEqual(mesh.material,base);assert.ok(mesh.material.transparent&&mesh.material.depthTest&&!mesh.material.depthWrite&&!mesh.castShadow);
 assert.ok(mesh.matrix.elements.every(Number.isFinite));view.update(pose,pose,1);assert.equal(view.group.visible,false);view.update(null);assert.equal(view.group.visible,false);
});
test('Sector HUD is readable and does not invent a comparison on the first run',async()=>{
 const fields=Object.fromEntries(['line','split','delta','caption'].map(k=>['[data-'+(k==='caption'?'ghost-caption':'sector-'+k)+']',{textContent:'',dataset:{}}]));
 const root={hidden:true,querySelector:k=>fields[k]},s=new TimeTrialSession(createGhostStore({storage:local()})),r=race();
 await s.begin(r,'sun');r.time=3;r.cars[0].distance=310;s.record(r,'sun');updateSectorHud(root,s,3,true);
 assert.equal(root.hidden,false);assert.equal(fields['[data-sector-line]'].textContent,'L1 · S2 / 3');assert.equal(fields['[data-ghost-caption]'].textContent,'First ghost run');assert.equal(fields['[data-sector-delta]'].textContent,'—');
 updateSectorHud(root,s,3,false);assert.equal(root.hidden,true);
});
test('Live entry wires the recorder to fixed simulation steps, not autopilot, with visible results and fallback',()=>{
 const js=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 assert.match(js,/stepRace\(race,inp,DT\);timeTrial\.record/);assert.match(js,/timeTrial\.begin\(race,weather,\{allowGhost:!qa,lapGhost:timeTrialMode\}\)/);assert.match(js,/timeTrial\.finish\(race,weather\)/);assert.match(js,/drawGhost2D\(g,ghostPose/);assert.match(js,/ghostView\?\.update\(ghostPose,visualPlayer/);assert.match(html,/id="sectorHud"/);assert.match(html,/id="sectorResults"/);
});

test('Explicit time trial updates the ghost immediately after each completed flying lap and persists even if the run is abandoned',async()=>{
 const storage=local(),store=createGhostStore({storage}),s=new TimeTrialSession(store),r=race(),c=r.cars[0];
 await s.begin(r,'sun',{lapGhost:true});
 const at=(time,distance,x=distance)=>{r.time=time;Object.assign(c,{distance,x,z:distance/2,lap:Math.max(0,Math.floor(distance/r.track.n)),finished:false});s.record(r,'sun');};
 at(1,0,0);assert.equal(s.ghost(1.2),null);
 at(4,300);at(7,600);at(10,900,0);
 assert.equal(s.best.bestTime,9);assert.equal(s.best.laps,1);assert.ok(validGhost(s.best,lapGhostKey(r.track,'sun'),1));
 assert.equal(s.ghost(10).time,0);assert.ok(s.ghost(12));assert.equal(s.ghost(19.01),null);
 at(14,1200);at(18,1500);at(22,1800,0);assert.equal(s.best.bestTime,9,'slower lap cannot replace PB');
 at(24,2100);at(26,2400);at(28,2700,0);assert.equal(s.best.bestTime,6,'faster lap immediately replaces PB');
 assert.ok(s.ghost(29));const tracker=s.flying;s.reset();await tracker.pending;
 const other=new TimeTrialSession(createGhostStore({storage}));await other.begin(race(),'sun',{lapGhost:true});
 assert.equal(other.best.bestTime,6,'completed lap survives abandoned race and reload');assert.equal(other.ghost(.5),null,'ghost starts only at timed line crossing');
 const otherCar=other.race.cars[0];other.race.time=1;otherCar.distance=0;other.record(other.race,'sun');assert.ok(other.ghost(2));
});
test('Existing race PB is not overwritten and its fastest complete flying lap is available to the explicit time trial',async()=>{
 const storage=local(),first=new TimeTrialSession(createGhostStore({storage}));
 const old=await drive(first,race(),'sun',3),key=lapGhostKey(track(),'sun');
 const converted=extractFlyingLap(old.record,key);assert.ok(validGhost(converted,key,1));assert.equal(converted.bestTime,9);
 const second=new TimeTrialSession(createGhostStore({storage}));await second.begin(race(),'sun',{lapGhost:true});
 assert.equal(second.best.bestTime,9);assert.equal((await createGhostStore({storage}).read(old.record.key,5)).bestTime,45);
 await second.begin(race(),'rain',{lapGhost:true});assert.equal(second.best,null,'weather-specific records');
});
test('Actual five-lap race captures valid flying laps with exact sector gates and ghost positions',async()=>{
 const spec=getCircuit('rainforest'),t=makeCircuitRoute(spec);t.hazards=planCircuitHazards(t,spec);
 const storage=local(),s=new TimeTrialSession(createGhostStore({storage})),r=createRace(t,{count:1,laps:5,difficulty:'hard'});r.grip=.76;
 await s.begin(r,'rain',{lapGhost:true});
 let ghostSeen=false;
 for(let i=0;i<60*800&&!r.cars[0].finished;i++){
  stepRace(r,{},DT,{autopilot:true});s.record(r,'rain');
  if(r.cars[0].lap>0&&!ghostSeen)ghostSeen=!!s.ghost(r.time);
 }
 assert.ok(r.cars[0].finished&&ghostSeen);const result=await s.finish(r,'rain');
 assert.ok(validGhost(result.record,lapGhostKey(t,'rain'),1));assert.ok(result.record.bestTime<r.time/4);
 const reloaded=new TimeTrialSession(createGhostStore({storage}));await reloaded.begin(createRace(t,{count:1}),'rain',{lapGhost:true});
 assert.equal(reloaded.best.bestTime,result.record.bestTime);
 console.log('ACTUAL FLYING-LAP PB',result.record.bestTime,'s',result.record.data.length/17,'poses');
});
