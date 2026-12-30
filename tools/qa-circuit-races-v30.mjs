// Exhaustive headless race QA: run the real deterministic fixed-step engine,
// standard five-car grid, 5 laps, all circuits and difficulties with actual
// default weather, mixed dirt, and planned hazards. An optional --hard-only
// and --cars=10 keep local iterations quick. No fabricated gameplay footage.
import fs from 'node:fs';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute,projectHeroRoute} from '../src/hero-route.js';
import {planCircuitHazards} from '../src/circuit-hazards.js';
import {planCircuitSurfaces} from '../src/circuit-surfaces.js';
import {createRace,stepRace,AI_DIFFICULTIES,rampElevation} from '../src/race-engine.js';
import {DT} from '../src/physics.js';
const argv=process.argv.slice(2),levels=argv.includes('--hard-only')?['hard']:Object.keys(AI_DIFFICULTIES),cars=Number(argv.find(v=>v.startsWith('--cars='))?.split('=')[1]||5);
const signed=(a,b,n)=>((a-b+n*.5)%n+n)%n-n*.5;
const round=v=>Math.round(v*1000)/1000;
let failures=0;
for(const spec of CIRCUITS){
 const track=spec.points?makeCircuitRoute(spec):Object.assign(prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url)))),{id:spec.id,stuntGap:true});
 const step=track.length/track.n;track.hazards=planCircuitHazards(track,spec);track.surfaceSectors=planCircuitSurfaces(track,spec);
 const stats={};
 for(const difficulty of levels){
  const race=createRace(track,{count:cars,laps:5,difficulty});race.grip=(spec.weather==='rain'?.76:spec.weather==='snow'?.52:1)*(track.gravel?.82:1);
  let maxAdvance=0,maxDistanceCredit=0,maxGroundError=0,maxLateral=0,maxSpeed=0,progressDiscontinuities=0,layerSwitches=0,lapAnomalies=0;
  const prev=race.cars.map(c=>({progress:c.progress,distance:c.distance,lap:c.lap,respawns:c.respawns}));
  for(let frame=0;frame<60*900&&!race.done;frame++){
   stepRace(race,{},DT,{autopilot:true});
   for(const c of race.cars){
    const old=prev[c.id],speed=Math.hypot(c.vx,c.vz),ds=Math.abs(signed(c.progress,old.progress,track.n))*step,credit=Math.abs(c.distance-old.distance)*step;
    if(c.respawns===old.respawns){
     maxAdvance=Math.max(maxAdvance,ds);maxDistanceCredit=Math.max(maxDistanceCredit,credit);
     if(ds>2*(speed*DT+1)+step*.20)progressDiscontinuities++;
     if(ds>track.width*1.2)layerSwitches++;
     if(c.lap-old.lap>1)lapAnomalies++;
    }
    if(frame%30===0&&!c.air&&!c.finished){
     const p=projectHeroRoute(track,c.x,c.z,{previousIndex:c.progress,window:22});const dy=Math.abs(c.y-p.height-rampElevation(p.progress,track));
     maxGroundError=Math.max(maxGroundError,dy);if(dy>1.2)layerSwitches++;
    }
    maxLateral=Math.max(maxLateral,Math.abs(c.lateral));maxSpeed=Math.max(maxSpeed,speed);
    Object.assign(old,{progress:c.progress,distance:c.distance,lap:c.lap,respawns:c.respawns});
   }
  }
  const finished=race.cars.filter(c=>c.finished&&c.lap===5&&Number.isFinite(c.finishTime)).length;
  const times=race.cars.filter(c=>c.finished).map(c=>c.finishTime);
  const record={finished,cars,time:round(race.time),first:times.length?round(Math.min(...times)):null,last:times.length?round(Math.max(...times)):null,launches:race.cars.reduce((a,c)=>a+c.jumps,0),misses:race.cars.reduce((a,c)=>a+c.missedLandings,0),landings:race.cars.reduce((a,c)=>a+c.landings,0),maxAdvanceMetres:round(maxAdvance),maxDistanceCreditMetres:round(maxDistanceCredit),maxGroundErrorMetres:round(maxGroundError),maxLateral:round(maxLateral),peakSpeedMps:round(maxSpeed),progressDiscontinuities,layerSwitches,lapAnomalies};
  stats[difficulty]=record;
  if(finished!==cars||layerSwitches||lapAnomalies||record.launches!==record.landings+record.misses)failures++;
  console.log(JSON.stringify({id:spec.id,lengthMetres:round(track.length),crossings:track.crossings?.length??0,dirtSectors:track.surfaceSectors.length,hazards:track.hazards.length,difficulty,...record}));
 }
 const first=levels.map(k=>stats[k].first),ordered=first.every((v,i)=>v!==null&&(!i||first[i-1]>v));
 console.log(JSON.stringify({id:spec.id,strictDifficultyOrdering:ordered,firstPlaceSeconds:first}));
 if(!ordered)failures++;
}
if(failures)process.exitCode=1;
