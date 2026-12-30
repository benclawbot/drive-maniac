import test from 'node:test';
import assert from 'node:assert/strict';
import {drawLayeredRoute,recordLayoutKey} from '../src/circuit-map.js';
test('layered map paints dirt sectors and an elevated bridge above the whole lower route',()=>{
 const track={n:8,stuntGap:false,samples:Array.from({length:8},(_,i)=>({x:i,z:i*.5})),surfaceSectors:[{start:1,end:3}],crossings:[{start:6,end:1}]};
 const strokes=[];const g={save(){},restore(){},setLineDash(v){this.dash=v},beginPath(){this.path=[]},moveTo(...p){this.path.push(p)},lineTo(...p){this.path.push(p)},stroke(){strokes.push({col:this.strokeStyle,width:this.lineWidth,path:this.path.slice()})}};
 drawLayeredRoute(g,track,(x,z)=>[x,z],{width:6,center:true});
 assert.deepEqual(strokes.map(s=>s.col),['#071620','#c5e6e0','#cc9a59','#071620','#d9f3ff','#34556a']);
 assert.deepEqual(strokes[2].path,[[1,.5],[2,1],[3,1.5]]);
 assert.deepEqual(strokes[4].path,[[6,3],[7,3.5],[0,0],[1,.5]]);
 assert.equal(strokes[4].width,6);
});

test('record keys preserve Cascade and isolate changed geometries and surfaces',()=>{
 const a={id:'custom-fixture',width:10,length:300,samples:[{x:0,y:0,z:0},{x:10,y:1,z:5}],surfaceSectors:[]};
 assert.equal(recordLayoutKey({...a,id:'cascade'}),'');
 assert.equal(recordLayoutKey(a),recordLayoutKey(structuredClone(a)));
 assert.notEqual(recordLayoutKey(a),recordLayoutKey({...a,surfaceSectors:[{start:20,end:50}]}));
 assert.notEqual(recordLayoutKey(a),recordLayoutKey({...a,samples:a.samples.map(p=>({...p,y:p.y+2}))}));
});
