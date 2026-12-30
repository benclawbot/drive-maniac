import test from 'node:test';
import assert from 'node:assert/strict';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createRace,stepRace,routePose,inJumpGap,rampElevation} from '../src/race-engine.js';
import {DT} from '../src/physics.js';
import {kerbRuns} from '../src/rounded-kerbs.js';
test('ten catalog circuits, distinct tracks not weather variants',()=>{
  assert.equal(CIRCUITS.length,10);
  assert.equal(new Set(CIRCUITS.map(c=>c.id)).size,10);
  assert.equal(new Set(CIRCUITS.slice(1).map(c=>JSON.stringify(c.points))).size,9);
  assert.ok(CIRCUITS.some(c=>c.weather==='night'));
  assert.ok(CIRCUITS.some(c=>c.weather==='rain'));
  assert.ok(CIRCUITS.some(c=>c.weather==='snow'));
  assert.ok(CIRCUITS.some(c=>c.gravel));
});
for(const spec of CIRCUITS.slice(1))test(spec.name+' completes five actual racing laps with five cars and physically matched continuous ramps',()=>{
 const track=makeCircuitRoute(spec);assert.equal(track.stuntGap,false);assert.equal(track.n,1000);assert.ok(track.stunts?.length>=1);
 for(let i=0;i<track.n;i++){const a=routePose(track,i),b=routePose(track,i+1);assert.ok(Number.isFinite(a.x+a.y+a.z+a.yaw));assert.ok(Math.abs(Math.hypot(b.x-a.x,b.z-a.z)-track.length/track.n)<.025);assert.equal(inJumpGap(i,track),false);assert.equal(rampElevation(i,track),0);}
 assert.deepEqual(kerbRuns(track).map(k=>[k.start,k.end]),[[0,track.n]]);
 const race=createRace(track,{count:5,difficulty:'hard'});
 race.grip=(spec.weather==='rain'?.76:spec.weather==='snow'?.52:1)*(spec.gravel?.82:1);
 let worst=0;for(let i=0;i<60*600&&!race.done;i++){stepRace(race,{},DT,{autopilot:true});for(const c of race.cars)worst=Math.max(worst,Math.abs(c.lateral));}
 assert.ok(race.done,spec.name+' race did not finish');assert.ok(race.cars.every(c=>c.lap===5&&c.jumps>0&&c.jumps===c.landings+c.missedLandings&&Number.isFinite(c.finishTime)));
 assert.ok(worst<=track.width/2-.93+.06);
 console.log(spec.name,track.length.toFixed(1)+'m',race.time.toFixed(2)+'s',race.cars.map(c=>c.finishTime.toFixed(2)).join(' '));
});
test('Custom ramp counts work, slow crest traversal stays grounded, and fast aligned car launches',()=>{
 const base=CIRCUITS.find(t=>t.id==='vineyard');
 for(const count of [0,1,2]){const track=makeCircuitRoute({...base,id:'custom-fixture',points:base.editorPoints||base.points,stuntCount:count});assert.equal(track.stunts.length,count);
 const race=createRace(track,{count:1,laps:1});for(let i=0;i<60*160&&!race.done;i++)stepRace(race,{},DT,{autopilot:true});assert.ok(race.done);assert.ok(race.cars[0].jumps<=count);if(count>0)assert.ok(race.cars[0].jumps>0);assert.equal(race.cars[0].landings,race.cars[0].jumps);}
 const track=makeCircuitRoute(base),stunt=track.stunts[0];
 for(const speed of [5,19]){
  const race=createRace(track,{count:1}),c=race.cars[0],p=stunt.lip-1,pose=routePose(track,p,0);
  Object.assign(c,pose,{progress:p,lateral:0,y:pose.y,vx:Math.sin(pose.yaw)*speed,vz:Math.cos(pose.yaw)*speed,distance:((p-130+track.n)%track.n)});
  for(let i=0;i<30;i++){const heading=routePose(track,c.progress+5,0).yaw;
   stepRace(race,{throttle:speed>9?.1:0,steer:0,headingTarget:heading,headingStrength:1},DT);
  }
  assert.equal(c.jumps,speed>9?1:0);
 }
});
