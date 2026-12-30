import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {raceResultModel,createResultActionNavigation} from '../src/race-results.js';

const model=(rank, count=5, finished=true)=>raceResultModel({lapGoal:5,playerIndex:0,cars:Array.from({length:count},(_,id)=>({id,rank:id===0?rank:(id<rank?id:id+1),finishTime:id===0&&finished?120:null,lap:4}))});
test('actual podium rank determines trophy, never gives a solo or unfinished car a cup',()=>{
 assert.deepEqual([1,2,3,4,5].map(r=>model(r).podium),['gold','silver','bronze',null,null]);
 assert.equal(model(1,1).podium,null);assert.equal(model(1,5,false).podium,null);
});
function rig(){
 let doc;const make=()=>({disabled:false,hidden:false,clicks:0,closest(){return this.hidden?this:null;},focus(){doc.activeElement=this;},click(){this.clicks++;}});
 const menu=make(),replay=make(),cup=make();cup.hidden=true;const result={hidden:false,querySelectorAll:()=>[menu,replay,cup]};
 doc={activeElement:null,getElementById:id=>id==='again'?menu:result};
 const nav=createResultActionNavigation(doc);
 const gamepad=(button=-1,axes=[0,0])=>({axes,buttons:Array.from({length:16},(_,i)=>({pressed:i===button}))});
 return {doc,menu,replay,cup,result,nav,gamepad};
}
test('menu is focused first and on returning to results; controller must release handbrake before confirm',()=>{
 const {doc,menu,replay,nav,gamepad}=rig();nav.open();assert.equal(doc.activeElement,menu);
 nav.poll(gamepad(0));nav.poll(gamepad(0));assert.equal(menu.clicks,0);
 nav.poll(gamepad());nav.poll(gamepad(15));assert.equal(doc.activeElement,replay);
 nav.poll(gamepad(15));assert.equal(doc.activeElement,replay);
 nav.poll(gamepad());nav.poll(gamepad(0));assert.equal(replay.clicks,1);nav.poll(gamepad(0));assert.equal(replay.clicks,1);
 nav.open();assert.equal(doc.activeElement,menu);nav.poll(gamepad(0));assert.equal(menu.clicks,0);
 nav.poll(gamepad());nav.poll(gamepad(0));assert.equal(menu.clicks,1);
});
test('controller B goes back; hidden replay excluded; visible championship button reachable',()=>{
 const {doc,menu,replay,cup,nav,gamepad,result}=rig();replay.hidden=true;cup.hidden=false;
 nav.open();nav.poll(gamepad());nav.poll(gamepad(-1,[.8,0]));assert.equal(doc.activeElement,cup);
 nav.poll(gamepad());nav.poll(gamepad(1));assert.equal(menu.clicks,1);
 result.hidden=true;nav.poll(gamepad(0));assert.equal(cup.clicks,0);
});
test('keyboard arrows select actions, Enter/Space retain native behavior and Escape returns to menu',()=>{
 const {doc,menu,replay,nav,result}=rig();nav.open();
 const event=code=>({code,preventDefault(){this.prevented=true;}});
 let e=event('ArrowRight');assert.equal(nav.key(e),true);assert.equal(e.prevented,true);assert.equal(doc.activeElement,replay);
 e=event('Enter');assert.equal(nav.key(e),true);assert.equal(e.prevented,undefined);
 e=event('Space');assert.equal(nav.key(e),true);assert.equal(e.prevented,undefined);
 e=event('Escape');assert.equal(nav.key(e),true);assert.equal(menu.clicks,1);
 result.hidden=true;assert.equal(nav.key(event('Escape')),false);
});
test('production keeps two footer actions and wires default selection, correct menu return and cup art',()=>{
 const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),main=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.match(html,/<footer class="result-actions"><button type="button" class="primary" id="again">Main Menu<\/button>/);
 assert.match(html,/id="resultTrophy" role="img" hidden/);
 for(const metal of ['gold','silver','bronze'])assert.ok(html.includes('data-medal="'+metal+'"'));
 assert.match(main,/resultNavigation\.open\(\)/);assert.match(main,/resultNavigation\.poll\(gamepad\)/);
 assert.match(main,/if\(resultNavigation\.key\(e\)\)return/);
 assert.match(main,/\$\('again'\)\.onclick=\(\)=>\{if\(cupStage\)\{exitCup\(\);return;\}reset\(\);refreshCircuitList\(\)/);
});
