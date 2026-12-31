import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startChampionship,readChampionship,readChampionshipStage,submitChampionshipResult,createChampionshipAdvance,championshipWinner,championshipStageURL} from '../src/championship.js';
import {circuitLaunchURL,readCircuitLaunch} from '../src/circuit-launch.js';
const makeStore=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
function race(stage,order){
 return {track:{id:stage.trackId,n:1000},playerIndex:0,lapGoal:5,difficulty:stage.difficulty,mixedDifficulty:false,cars:order.map((id,i)=>({id,rank:i+1,finished:i<=order.indexOf(0),lap:i<=order.indexOf(0)?5:4,distance:i<=order.indexOf(0)?5000:4980-i,finishTime:i<=order.indexOf(0)?100+i*3:null}))};
}
test('whole championship auto-progresses exactly once per saved round; NPC wins on cumulative points',()=>{
 const store=makeStore();let stage=startChampionship({cupId:'coastal',difficulty:'hard',racerCount:5},store).stage;
 const routes=['cascade','island','docks'],orders=[[0,1,2,3,4],[1,2,0,3,4],[1,0,2,3,4]];
 let result;
 for(let i=0;i<3;i++){
  assert.equal(stage.trackId,routes[i]);assert.deepEqual(readChampionshipStage(stage,store),stage);
  result=submitChampionshipResult(stage,race(stage,orders[i]),stage.weather,store);assert.ok(result.ok);
  assert.equal(submitChampionshipResult(stage,race(stage,orders[i]),stage.weather,store).ok,false);
  const calls=[];const timer=createChampionshipAdvance(result,s=>calls.push(s));
  assert.equal(timer.remaining,8);
  timer.tick(20,false);assert.equal(timer.remaining,8,'replay/hidden tab pauses progression');
  timer.tick(7.5,true);assert.equal(calls.length,0);
  timer.tick(.5,true);timer.tick(20,true);timer.advance();
  if(i<2){assert.equal(calls.length,1);stage=calls[0];const url=circuitLaunchURL(championshipStageURL(stage,'https://game.test/'),stage.trackId,{championship:true});assert.ok(readCircuitLaunch(url,stage.trackId,{validCup:true}));assert.equal(new URL(url).searchParams.get('round'),String(i+1));}
  else{assert.equal(calls.length,0);assert.equal(timer.pending,false);}
 }
 assert.equal(result.completed,true);
 assert.equal(result.standings.find(x=>x.id===0).points,58);
 assert.deepEqual(championshipWinner(result),{id:1,name:result.standings[0].name,points:68});
 assert.equal(readChampionship(store).active,null);
 assert.equal(readChampionship(store).latest.results.length,3);
});
test('manual next, exit, save failure, final result and duplicate events cannot navigate twice',()=>{
 const stage={trackId:'docks',round:1};let n=0;
 let t=createChampionshipAdvance({ok:true,nextStage:stage},()=>n++);t.tick(2);t.advance();t.tick(20);assert.equal(n,1);
 t=createChampionshipAdvance({ok:true,nextStage:stage},()=>n++);t.cancel();t.tick(20);assert.equal(n,1);
 for(const result of [{ok:false,nextStage:stage},{ok:true,completed:true,nextStage:stage},null]){
  t=createChampionshipAdvance(result,()=>n++);assert.equal(t.pending,false);t.tick(60);assert.equal(n,1);
 }
 assert.deepEqual(championshipWinner({ok:true,completed:true,standings:[{id:0,name:'You · Scarlet GT3',points:75}]}),{id:0,name:'You',points:75});
});
test('menu is a five-mode group; unnecessary car/roster removed and original tools retained',()=>{
 const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const block=html.match(/<div id="raceMode"[\s\S]*?<\/div>/)[0];
 for(const id of ['classicMode','battleMode','timeTrialMode','championshipButton','trackEditor'])assert.ok(block.includes('id="'+id+'"'));
 assert.doesNotMatch(html,/<label>Your car|id="driverRoster"|Rival driver roster/);
 for(const id of ['circuit','racers','weather','difficulty','graphics','steeringSensitivity','handlingBalance','musicVolume','tiltSettings','resetCamera','full','advancedOpen'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(main,/cupAdvance=createChampionshipAdvance\(cupResult,loadCupStage\)/);
 assert.match(main,/updateCupAdvance\(Math.min\(raw,.25\)\)/);
 assert.match(main,/resultTitle'\).textContent='Cup complete'/);
 assert.ok(html.includes('id="cupAutoStatus"'));
});
