import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {getCircuit,makeCircuitRoute} from '../src/circuit-catalog.js';
import {planVegetationCorridor,stoneGeometry} from '../src/roadside-corridor.js';

test('quay reflectors and urban planting share their supports even when a site is blocked',()=>{
 for(const id of ['docks','neon']){
  const spec=getCircuit(id),track=makeCircuitRoute(spec);
  const {details}=planVegetationCorridor(track,spec,()=>({d:30}),()=>1,{
   blocked:(x,z)=>Math.cos(.25*x+.3*z)>.5
  });
  assert.ok(details.some(p=>p.kind==='planter'));
  assert.equal(details.some(p=>p.kind==='stop'),id==='docks');
  for(let i=0;i<details.length;i+=2){
   const base=details[i],top=details[i+1];
   assert.equal(top.kind,base.kind==='planter'?'hedge':'reflector');
   for(const key of ['x','y','z','yaw','s'])assert.equal(top[key],base[key]);
  }
 }
});

// Back-face culling exposed the inside of the old rocks, especially on slopes.
for(const high of [false,true])test('roadside rocks are closed and outward-facing at '+(high?'near':'far')+' range',()=>{
 const g=stoneGeometry(high),indices=g.index.array,{position,normal}=g.attributes;
 const edges=new Set(),point=i=>new Vector3().fromBufferAttribute(position,i);
 let volume=0;
 for(let i=0;i<indices.length;i+=3){
  const [a,b,c]=indices.subarray(i,i+3);
  const face=point(b).sub(point(a)).cross(point(c).sub(point(a)));
  assert.ok(face.lengthSq()>1e-10);
  volume+=point(a).dot(face)/6;
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   assert.ok(!edges.has(u+':'+v),'duplicated directed edge');
   edges.add(u+':'+v);
  }
 }
 for(const e of edges)assert.ok(edges.has(e.split(':').reverse().join(':')),'open seam');
 assert.ok(volume>0,'inverted faces');
 const ys=Array.from({length:position.count},(_,i)=>position.getY(i));
 assert.ok(normal.getY(ys.indexOf(Math.max(...ys)))>0,'inverted cap');
 assert.ok(normal.getY(ys.indexOf(Math.min(...ys)))<0,'inverted base');
});
