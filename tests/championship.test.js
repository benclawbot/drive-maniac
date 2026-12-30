import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 CHAMPIONSHIP_CUPS,CHAMPIONSHIP_POINTS,readChampionship,startChampionship,resumeChampionship,
 readChampionshipStage,submitChampionshipResult,championshipStandings,championshipAwards,
 championshipStageURL,abandonChampionship
} from '../src/championship.js';
import {CIRCUITS,makeCircuitRoute,getCircuit} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {createRace,stepRace} from '../src/race-engine.js';
import {DT} from '../src/physics.js';
import {readFileSync} from 'node:fs';
class Storage{constructor(){this.map=new Map();}getItem(k){return this.map.get(k)??null;}setItem(k,v){this.map.set(k,v);}}
function fixture(stage,order=Array.from({length:stage.racerCount},(_,i)=>i)){
 const rankById=order.reduce((a,id,i)=>(a[id]=i+1,a),{});
 const p=rankById[0];
 return {track:{id:stage.trackId,n:1000},playerIndex:0,lapGoal:5,difficulty:stage.difficulty,mixedDifficulty:false,cars:Array.from({length:stage.racerCount},(_,id)=>({
  id,rank:rankById[id],finished:rankById[id]<=p,lap:rankById[id]<=p?5:4,distance:rankById[id]<=p?5000:4990-rankById[id],finishTime:rankById[id]<=p?100+rankById[id]*2:null
 }))};
}
function runCup(storage,cupId,position=1,difficulty='normal'){
 let stage=startChampionship({cupId,difficulty,racerCount:5},storage).stage;let result;
 assert.ok(stage);
 while(stage){
  const order=[1,2,3,4];order.splice(position-1,0,0);
  result=submitChampionshipResult(stage,fixture(stage,order),stage.weather,storage);assert.ok(result.ok,result.error);
  stage=result.nextStage;
 }
 return result;
}
test('five circuits sets, final world tour includes exactly all existing ten circuits, free race unchanged',()=>{
 assert.equal(CHAMPIONSHIP_CUPS.length,5);
 const world=CHAMPIONSHIP_CUPS.find(c=>c.id==='world');
 assert.deepEqual([...world.tracks].sort(),CIRCUITS.map(c=>c.id).sort());
 assert.equal(CHAMPIONSHIP_POINTS.reduce((a,b)=>a+b,0),101);
});
test('championship settings are fixed, stage url valid, restart and wrong query ignored',()=>{
 const storage=new Storage();
 assert.equal(startChampionship({cupId:'world'},storage).ok,false);
 const {stage}=startChampionship({cupId:'coastal',difficulty:'hard',racerCount:6},storage);assert.equal(stage.laps,5);assert.equal(stage.weather,'sun');
 assert.equal(startChampionship({cupId:'terrain'},storage).ok,false);
 assert.deepEqual(readChampionshipStage(stage,storage),stage);
 assert.equal(readChampionshipStage({...stage,round:1},storage),null);
 assert.equal(readChampionshipStage({...stage,trackId:'alpine'},storage),null);
 const url=new URL(championshipStageURL(stage,'https://game.test/?qa=1&weather=snow&other=x'));
 assert.equal(url.searchParams.get('track'),'cascade');assert.equal(url.searchParams.get('cup'),stage.sessionId);assert.equal(url.searchParams.get('round'),'0');assert.equal(url.searchParams.get('qa'),null);
 assert.equal(url.searchParams.get('other'),'x');
 assert.deepEqual(resumeChampionship(storage),stage);
 assert.equal(abandonChampionship('other-id',storage),false);assert.equal(abandonChampionship(stage.sessionId,storage),true);assert.equal(resumeChampionship(storage),null);
});
test('finish accepted once only and persists resume, points awarded to actual rank',()=>{
 const storage=new Storage(),{stage}=startChampionship({cupId:'coastal',difficulty:'expert'},storage);
 const result=submitChampionshipResult(stage,fixture(stage,[1,0,2,3,4]),stage.weather,storage);
 assert.ok(result.ok);assert.equal(result.roundResult.playerRank,2);assert.equal(result.standings.find(d=>d.id===0).points,18);
 assert.equal(result.roundResult.finishes.find(f=>f.id===2).time,null);
 assert.equal(result.nextStage.trackId,'island');assert.equal(result.nextStage.difficulty,'expert');
 assert.deepEqual(resumeChampionship(storage),result.nextStage);
 assert.equal(submitChampionshipResult(stage,fixture(stage),stage.weather,storage).ok,false);
 assert.equal(readChampionshipStage(stage,storage),null);
 assert.equal(readChampionship(storage).active.results.length,1);
});
test('invalid race settings, fake rank, unfinished or incomplete race cannot earn points',()=>{
 const storage=new Storage(),{stage}=startChampionship({cupId:'midnight'},storage);
 let r=fixture(stage);r.lapGoal=4;assert.equal(submitChampionshipResult(stage,r,stage.weather,storage).ok,false);
 r=fixture(stage);r.mixedDifficulty=true;assert.equal(submitChampionshipResult(stage,r,stage.weather,storage).ok,false);
 r=fixture(stage);r.cars[0].finished=false;assert.equal(submitChampionshipResult(stage,r,stage.weather,storage).ok,false);
 r=fixture(stage);r.cars[0].distance=4999;assert.equal(submitChampionshipResult(stage,r,stage.weather,storage).ok,false);
 r=fixture(stage);r.cars[1].rank=r.cars[0].rank;assert.equal(submitChampionshipResult(stage,r,stage.weather,storage).ok,false);
 r=fixture(stage);r.difficulty='expert';assert.equal(submitChampionshipResult(stage,r,stage.weather,storage).ok,false);
 r=fixture(stage);assert.equal(submitChampionshipResult(stage,r,'sun',storage).ok,false);
 assert.equal(readChampionship(storage).active.results.length,0);
});
test('podium unlock progression, ten-round champion, medal archive and achievement restore',()=>{
 const storage=new Storage();
 let r=runCup(storage,'coastal',1);assert.equal(r.trophy,'Gold');assert.ok(r.newlyUnlocked.includes('masters'));assert.ok(!r.newlyUnlocked.includes('world'));assert.ok(r.newAchievements.includes('Clean sweep'));
 assert.equal(resumeChampionship(storage),null);
 r=runCup(storage,'terrain',3);assert.equal(r.trophy,'Bronze');const a=championshipAwards(readChampionship(storage));assert.ok(a.unlocked.includes('world'));
 r=runCup(storage,'world',1,'expert');assert.equal(r.trophy,'Gold');assert.equal(r.roundResult.round,9);assert.equal(r.standings[0].points,250);assert.ok(r.newAchievements.includes('World champion'));assert.ok(r.newAchievements.includes('Expert champion'));
 const state=readChampionship(storage);assert.equal(state.archive.length,3);assert.equal(state.latest.results.length,10);
 // A worse replay cannot erase the best medal.
 r=runCup(storage,'coastal',5);assert.notEqual(r.trophy,'Gold');assert.equal(championshipAwards(readChampionship(storage)).records.coastal.trophy,'Gold');
});
test('points tie uses countback and most recent finish',()=>{
 const storage=new Storage(),{stage}=startChampionship({cupId:'coastal'},storage);
 let r=submitChampionshipResult(stage,fixture(stage,[0,1,2,3,4]),stage.weather,storage);
 r=submitChampionshipResult(r.nextStage,fixture(r.nextStage,[1,0,2,3,4]),r.nextStage.weather,storage);
 const standing=championshipStandings(readChampionship(storage).active);
 assert.equal(standing[0].points,43);assert.equal(standing[1].points,43);assert.equal(standing[0].id,1);
});
test('storage failure does not advance a stage',()=>{
 const storage=new Storage(),{stage}=startChampionship({cupId:'terrain'},storage);
 const blocked={getItem:k=>storage.getItem(k),setItem(){throw Error('Quota');}};
 assert.equal(submitChampionshipResult(stage,fixture(stage),stage.weather,blocked).ok,false);
 assert.deepEqual(resumeChampionship(storage),stage);
});
test('actual physical five-lap race outcome submits with official engine rank',()=>{
 const storage=new Storage(),{stage}=startChampionship({cupId:'coastal',difficulty:'normal',racerCount:3},storage);
 const data=JSON.parse(readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url),'utf8')); // original route verified by the normal race engine
 const track=prepareHeroRoute(data);track.id=stage.trackId;track.stuntGap=true;
 const race=createRace(track,{count:stage.racerCount,laps:stage.laps,difficulty:stage.difficulty});
 for(let n=0;n<24000&&!race.cars[0].finished;n++)stepRace(race,{},DT,{autopilot:true});
 assert.ok(race.cars[0].finished);
 const result=submitChampionshipResult(stage,race,stage.weather,storage);assert.ok(result.ok,result.error);assert.equal(result.roundResult.playerRank,race.cars[0].rank);
});
