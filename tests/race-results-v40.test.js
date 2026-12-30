import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {formatResultTime,raceResultModel,renderRaceResults} from '../src/race-results.js';
import {makeCircuitRoute,getCircuit} from '../src/circuit-catalog.js';
import {createRace,stepRace} from '../src/race-engine.js';
test('timing is tabular and rolls over correctly, without inventing missing times',()=>{
 assert.equal(formatResultTime(337),'5:37.0');assert.equal(formatResultTime(59.96),'1:00.0');
 assert.equal(formatResultTime(0),'0:00.0');assert.equal(formatResultTime(null),'—');assert.equal(formatResultTime(NaN),'—');assert.equal(formatResultTime(-1),'—');
});
test('five-driver race snapshot preserves classification, real times, gaps and unfinished laps',()=>{
 const race={lapGoal:5,playerIndex:0,cars:[
  {id:3,rank:4,finishTime:null,lap:3},{id:0,rank:2,finishTime:337,lap:5},
  {id:1,rank:1,finishTime:334.7,lap:5},{id:4,rank:5,finishTime:null,lap:0},{id:2,rank:3,finishTime:null,lap:4}
 ]};
 const m=raceResultModel(race,{courseName:'Maple Ridge',weather:'rain',difficulty:'hard'});
 assert.equal(m.context,'5 laps · Wet · Hard difficulty');assert.equal(m.course,'Maple Ridge');assert.equal(m.total,5);assert.equal(m.finished,2);assert.equal(m.position,'2 / 5');assert.equal(m.time,'5:37.0');assert.equal(m.winner,false);
 assert.deepEqual(m.rows.map(x=>x.rank),[1,2,3,4,5]);assert.deepEqual(m.rows.map(x=>x.primary),['5:34.7','5:37.0','Lap 5/5','Lap 4/5','Lap 1/5']);
 assert.deepEqual(m.rows.map(x=>x.secondary),['Winner','+2.3s','On track','On track','On track']);assert.equal(m.rows[1].you,true);assert.match(m.note,/at your finish/);
 assert.equal(race.cars[0].id,3,'the live race array is not reordered');
});
test('solo, ten entrants, all-finished gaps and nonzero player IDs are represented',()=>{
 let m=raceResultModel({lapGoal:5,playerIndex:3,cars:[{id:3,rank:1,finishTime:62.3,lap:5}]});
 assert.equal(m.position,'SOLO');assert.equal(m.context,'5 laps · Dry · Time trial');assert.equal(m.rows[0].name,'You');assert.equal(m.rows[0].secondary,'Finished');
 m=raceResultModel({lapGoal:5,playerIndex:4,cars:Array.from({length:10},(_,id)=>({id,rank:id+1,finishTime:120+id*15,lap:5})).reverse()},{weather:'night',difficulty:'expert'});
 assert.equal(m.finished,10);assert.equal(m.total,10);assert.equal(m.rows[4].name,'You');assert.equal(m.rows[9].secondary,'+2:15.0');assert.equal(m.note,'All drivers finished.');
});
test('rendered semantic rows, livery and player highlight use real results and do not clip count',()=>{
 function node(tag){return {tag,className:'',textContent:'',children:[],attributes:{},style:{setProperty(k,v){this[k]=v;}},classList:{toggle(k,v){this[k]=v;}},setAttribute(k,v){this.attributes[k]=v;},append(...v){this.children.push(...v);},replaceChildren(...v){this.children=v;}};}
 const ids=Object.fromEntries(['raceStandings','resultCourse','resultContext','place','finishTime','resultCount','resultNote','resultBody'].map(k=>[k,node(k)]));
 const doc={getElementById:k=>ids[k],createElement:node};
 const race={lapGoal:5,playerIndex:0,cars:Array.from({length:10},(_,id)=>({id,rank:id+1,finishTime:id===0?337:null,lap:4}))};
 renderRaceResults(doc,raceResultModel(race,{courseName:'Maple Ridge'}));
 assert.equal(ids.raceStandings.children.length,10);
 const row=ids.raceStandings.children[0];assert.match(row.className,/you/);assert.equal(row.children[1].tag,'th');assert.equal(row.children[1].scope,'row');assert.equal(row.children[1].children[1].textContent,'You');assert.equal(row.children[2].children[0].textContent,'5:37.0');
 assert.equal(ids.resultCount.textContent,'1/10 finished');assert.equal(ids.resultBody.scrollTop,0);assert.equal(ids.place.classList['result-winner'],true);
});
test('a live full race simulation produces real classified results',()=>{
 const track=makeCircuitRoute(getCircuit('autumn')),race=createRace(track,{count:5});
 for(let i=0;i<48000&&!race.cars[race.playerIndex].finished;i++)stepRace(race,{},1/60,{autopilot:true});
 assert.ok(race.cars[race.playerIndex].finished);
 const m=raceResultModel(race,{courseName:'Maple Ridge'});
 assert.equal(m.rows.length,5);assert.equal(m.rows.filter(a=>a.you).length,1);assert.ok(m.rows.find(a=>a.you).complete);assert.deepEqual(m.rows.map(a=>a.rank),[1,2,3,4,5]);
});
test('production overlay has semantic table and fixed footer, with no global huge row fonts or clipped cap',()=>{
 const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),main=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),replay=fs.readFileSync(new URL('../src/replay.js',import.meta.url),'utf8');
 assert.match(html,/<table class="race-standings"/);assert.match(html,/<tbody id="raceStandings"><\/tbody>/);assert.match(html,/<footer class="result-actions">/);assert.match(html,/\.result-body\{[^}]*overflow-y:auto/);assert.match(html,/\.result-actions\{[^}]*flex:none/);
 assert.doesNotMatch(html,/\.result-card strong\{[^}]*font-size:62px/);
 assert.doesNotMatch(html,/\.race-standings\{[^}]*max-height:22vh/);
 assert.match(main,/renderRaceResults\(document,raceResultModel\(race/);
 assert.match(replay,/#result \.result-actions/);
});
