import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCircuitRoute} from '../src/circuit-catalog.js';
import {starterCircuit} from '../src/circuit-editor.js';
import {exposedCircuitEdge,exposedEdgeIntervals,roadCoversPoint} from '../src/circuit-edge.js';
import {kerbBlocks,kerbGeometryData} from '../src/rounded-kerbs.js';
const points=[[-78,-29,.8],[-41,116,.8],[12,-54,.8],[49,-66,.8],[83,-31,.8],[-10,92,.8],[85,30,.8],[104,65,.8],[50,57,.8],[-24,-7,.8],[-31,35,.8],[-78,46,.8],[-92,13,.8]];
const t=makeCircuitRoute({...starterCircuit('island'),points,stuntCount:0});
test('inside folded hairpin edging is absent; perimeter kerbs stay rounded and paint remains on the exterior',()=>{
 const blocks=kerbBlocks(t);let buried=0,exposed=0;
 for(const side of [-1,1])for(let k=0;k<t.n;k++){
  const p=k+.5,visible=exposedCircuitEdge(t,p,side);
  const exists=blocks.some(b=>b.side===side&&b.start<=p&&b.end>=p);
  if(!visible){buried++;assert.equal(exists,false,`interior kerb at ${p}, side ${side}`);}
  else if(exists)exposed++;
 }
 assert(buried>0,'reproduces interior kerb');assert(exposed>1900,'retain nearly all perimeter');
 for(const g of kerbGeometryData(t))assert(g.positions.every(Number.isFinite));
});
test('vertically separate bridge roads do not erase kerbs from the other level',()=>{
 for(const c of t.crossings){
  assert(c.clearance>=5.9);
  for(const p of [c.lower,c.upper]){
   const i=Math.floor(p),s=t.samples[i];
   assert.equal(roadCoversPoint(t,s.x,s.y+20,s.z,p),false);
   // At an actual flyover the lower and upper centreline crossings must
   // not count as same-level cover.
   assert.equal(roadCoversPoint(t,c.x,c.upperY,c.z,c.lower,{excludeOwn:false,heightTolerance:.1,maxArc:3}),false);
   assert.equal(roadCoversPoint(t,c.x,c.lowerY,c.z,c.upper,{excludeOwn:false,heightTolerance:.1,maxArc:3}),false);
  }
 }
});
test('edge clipping preserves straight road and does not trim normal built-in tracks',()=>{
 const plain={...t,id:'alpine'};
 assert.deepEqual(exposedEdgeIntervals(plain,4,8,1),[[4,8]]);
 assert.deepEqual(exposedEdgeIntervals(t,0,1,1),[[0,1]]);
});
test('trimming a local inner edge removes its invisible collision but ordinary exposed edges still deflect',async()=>{
 const {routePose,resolveCurbContact}=await import('../src/race-engine.js');
 const lateral=t.width/2+.12;
 const p=539.5,cut=routePose(t,p,lateral);
 assert.equal(exposedCircuitEdge(t,p,1),false);
 const car={x:cut.x,z:cut.z,y:cut.y,vx:5,vz:0,yaw:cut.yaw,w:0,collisionCount:0,curbContact:true};
 assert.equal(resolveCurbContact(t,car,{progress:p,height:cut.y,lateral},1/60),false);
 assert.equal(car.x,cut.x);assert.equal(car.z,cut.z);assert.equal(car.curbContact,false);
 const ordinary=routePose(t,10,lateral);Object.assign(car,ordinary,{vx:5,vz:0});
 assert.equal(exposedCircuitEdge(t,10,1),true);
 assert.equal(resolveCurbContact(t,car,{progress:10,height:ordinary.y,lateral},1/60),true);
});
