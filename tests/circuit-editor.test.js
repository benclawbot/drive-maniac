import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {starterCircuit,validateCustomCircuit,saveCustomCircuit,listCustomCircuits,readCustomCircuit,readCustomDraft,listPlayableCustomCircuits,deleteCustomCircuit,isCustomCircuitId} from '../src/circuit-editor.js';
class Storage {constructor(){this.data=new Map();}getItem(k){return this.data.get(k)??null;}setItem(k,v){this.data.set(k,v);}}
test('every environment including generated Cascade Coast is available, with both starter layouts',()=>{
 for(const theme of CIRCUITS){for(const layout of ['oval','technical']){
  const c=starterCircuit(theme.id,layout);assert.equal(c.theme,theme.id);assert.ok(isCustomCircuitId(c.id));
  const v=validateCustomCircuit(c);assert.ok(v.ok,theme.id+' '+layout+': '+v.error);assert.equal(v.route.n,1000);
  assert.ok(v.route.length>200);assert.equal(v.route.stuntGap,false);assert.equal(v.route.biome,theme.id==='cascade'?'island':theme.biome);
 }}
});
test('saved custom track retains weather, gravel, elevation, width and route exactly across reloads',()=>{
 const storage=new Storage(),c=starterCircuit('alpine','oval');
 Object.assign(c,{weather:'night',gravel:true,width:11,name:'My Night Gravel'});
 c.points.forEach((p,i)=>p[2]=3+2*Math.cos(i*2*Math.PI/c.points.length));
 const before=saveCustomCircuit(c,storage),saved=readCustomCircuit(c.id,storage);
 assert.ok(before.ok,before.error);assert.equal(saved.weather,'night');assert.equal(saved.gravel,true);assert.equal(saved.width,11);assert.equal(saved.name,'My Night Gravel');assert.deepEqual(saved.points,c.points);
 assert.deepEqual(makeCircuitRoute(saved),before.route);
 c.name='Changed';assert.ok(saveCustomCircuit(c,storage).ok);assert.equal(listCustomCircuits(storage).length,1);
 const c2=starterCircuit('zen','technical');assert.ok(saveCustomCircuit(c2,storage).ok);assert.equal(listCustomCircuits(storage).length,2);
 assert.equal(deleteCustomCircuit(c.id,storage),true);assert.equal(readCustomCircuit(c.id,storage),null);assert.ok(readCustomCircuit(c2.id,storage));
});
test('hairpins, steep grades and crossings no longer block saving; a degenerate drawing is an editable draft',()=>{
 const storage=new Storage();let c=starterCircuit('island','oval');c.points=[[-70,-70,1],[70,70,1],[90,0,1],[70,-70,1],[-70,70,1],[-90,0,1]];
 const v=validateCustomCircuit(c);assert.ok(v.ok,v.error);assert.ok(v.route.crossings.length);assert.ok(saveCustomCircuit(c,storage).playable);
 c=starterCircuit('island','oval');c.points[2]=c.points[1].slice();assert.ok(saveCustomCircuit(c,storage).ok);
 c=starterCircuit('island','oval');c.points[3]=[20,-63,0];assert.ok(saveCustomCircuit(c,storage).ok);
 c=starterCircuit('island','oval');c.points[2][2]=32;assert.ok(saveCustomCircuit(c,storage).ok);
 c=starterCircuit('island','oval');c.points=c.points.map(([x,z,y])=>[x*.2,z*.2,y]);assert.ok(saveCustomCircuit(c,storage).ok);
 c=starterCircuit('island','oval');c.points=[];let draft=saveCustomCircuit(c,storage);assert.ok(draft.ok);assert.equal(draft.playable,false);assert.deepEqual(readCustomDraft(c.id,storage).points,[]);assert.equal(readCustomCircuit(c.id,storage),null);assert.ok(!listPlayableCustomCircuits(storage).some(x=>x.id===c.id));
 c.points=starterCircuit('island','technical').points;assert.ok(saveCustomCircuit(c,storage).playable);assert.ok(readCustomCircuit(c.id,storage));assert.equal(listCustomCircuits(storage).filter(x=>x.id===c.id).length,1);
});
test('browser storage capacity and failure are reported, invalid records never launched',()=>{
 const storage=new Storage(),c=starterCircuit('island','oval');
 assert.equal(saveCustomCircuit(c,{getItem(){return null},setItem(){throw Error('Quota')}}).ok,false);
 const invalid={...c,id:'custom-badbad',points:[[0,0],[0,0],[0,0],[0,0],[0,0],[0,0]]};
 storage.setItem('drive-maniac-custom-circuits-v1',JSON.stringify([invalid]));
 assert.equal(readCustomCircuit(invalid.id,storage),null);
 assert.equal(readCustomCircuit('missing',storage),null);
});
test('automatic crest count is editable, stored, restored, and previewed from exact route stunts',()=>{
 const storage=new Storage(),c=starterCircuit('neon','oval');
 for(const count of [0,1,2]){
  c.stuntCount=count;const result=saveCustomCircuit(c,storage);
  assert.ok(result.ok,result.error);
  const restored=readCustomCircuit(c.id,storage);assert.equal(restored.stuntCount,count);
  assert.equal(result.route.stunts.length,count);
  assert.deepEqual(result.route.stunts,makeCircuitRoute(restored).stunts);
  for(const s of result.route.stunts){assert.ok(s.start<s.lip&&s.lip<s.end);assert.ok(s.rise>0&&s.launchGrade>0);}
 }
 c.stuntCount=99;assert.equal(validateCustomCircuit(c).spec.stuntCount,5);
});
test('environment starter preserves safe editor geometry instead of copying built-in flyovers; legacy saves remain loadable',()=>{
 const storage=new Storage();
 for(const theme of CIRCUITS){
  const c=starterCircuit(theme.id,'theme'),v=validateCustomCircuit(c);
  assert.ok(v.ok,theme.id+': '+v.error);
  if(theme.editorPoints)assert.deepEqual(c.points,theme.editorPoints);
  assert.ok(!v.route.crossings?.length);
  const saved=saveCustomCircuit(c,storage);
  assert.ok(saved.ok,saved.error);
  const restored=readCustomCircuit(c.id,storage);
  assert.deepEqual(restored.points,c.points);
 }
});
test('mixed road preference survives save/reload and explicit legacy gravel flag wins',()=>{
 const storage=new Storage(),c=starterCircuit('vineyard','oval');
 c.surface='mixed';c.gravel=false;
 assert.ok(saveCustomCircuit(c,storage).ok);
 assert.equal(readCustomCircuit(c.id,storage).surface,'mixed');
 c.gravel=true;
 assert.ok(saveCustomCircuit(c,storage).ok);
 assert.equal(readCustomCircuit(c.id,storage).surface,'gravel');
});
