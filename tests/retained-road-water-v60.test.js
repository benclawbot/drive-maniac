import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRoadWaterState,advanceRoadWater,updateRoadWater,roadWater,roadWakePoints,roadWakeDirections,ROAD_WATER_GLSL} from '../src/road-surface.js';
const car={x:5,z:8,y:7,yaw:0,vx:0,vz:20,air:false};
test('rain starts wet, dry post-rain retains shrinking water reservoir, and renewed rain fills it',()=>{
 const s=makeRoadWaterState('rain');assert.equal(s.pool,1);
 for(let i=0;i<100;i++)advanceRoadWater(s,.1,'sun');
 assert.ok(s.film>.50&&s.film<.56);assert.ok(s.pool>.73&&s.pool<.76);assert.ok(s.pool>s.film);
 for(let i=0;i<100;i++)advanceRoadWater(s,.1,'rain');
 assert.ok(s.pool>.92);assert.ok(s.film>.99);
});
test('wheel history is bounded, grounded and moving only with proper height and actual rear contacts',()=>{
 const s=makeRoadWaterState('rain');
 advanceRoadWater(s,.1,'rain',car);assert.equal(s.wakes.filter(w=>w.strength>0).length,2);
 assert.deepEqual(s.wakes.slice(0,2).map(w=>[w.x,w.y,w.z,w.dx,w.dz]),[[4.3,7,6.98,0,1],[5.7,7,6.98,0,1]]);
 for(let i=0;i<100;i++)advanceRoadWater(s,.1,'rain',car);
 assert.equal(s.wakes.length,8);
 const head=s.head;advanceRoadWater(s,.1,'rain',{...car,air:true});advanceRoadWater(s,.1,'rain',{...car,vz:0});advanceRoadWater(s,.1,'rain',car,false);advanceRoadWater(s,.1,'snow',car);
 assert.equal(s.head,head);
});
test('replay state stays isolated; wetness survives live weather switch and resets on new track',()=>{
 const t={};
 updateRoadWater(0,'rain',car,{track:t});
 updateRoadWater(.1,'sun',car,{track:t});
 assert.ok(roadWater.value.y>.99);assert.equal(roadWater.value.z,0);
 const pool=roadWater.value.y;
 updateRoadWater(0,'sun',car,{track:t,replay:true,time:1});
 assert.equal(roadWater.value.y,0);
 updateRoadWater(0,'sun',car,{track:t});
 assert.equal(roadWater.value.y,pool);
 updateRoadWater(0,'sun',car,{track:{}});
 assert.equal(roadWater.value.y,0);
 assert.equal(roadWakePoints.value.length,8);assert.equal(roadWakeDirections.value.length,8);
});
test('shader has bounded wake loop, bridge height guard, derivative filtering and no new texture samples',()=>{
 assert.match(ROAD_WATER_GLSL,/abs\(world.y-hit.y\)<.65/);
 assert.match(ROAD_WATER_GLSL,/i<8/);assert.match(ROAD_WATER_GLSL,/dFdx/);
 assert.doesNotMatch(ROAD_WATER_GLSL,/texture\w*\(/);
});
