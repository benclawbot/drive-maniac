import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {projectVehicleFocus,VEHICLE_CLARITY_GLSL,VEHICLE_FOCUS_LIMIT} from '../src/post-fx.js';
const camera=new T.PerspectiveCamera(48,16/9,.1,400);
camera.position.set(0,12,-12);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
test('every on-screen car is protected from motion blur, including off-centre and elevated vehicles',()=>{
 const cars=[{x:0,y:0,z:0},{x:5,y:2,z:1},{x:-5,y:0,z:1},{x:200,y:0,z:0}];
 const result=projectVehicleFocus(camera,cars);
 assert.equal(result.length,3);
 for(let i=0;i<3;i++){
  const c=cars[i],p=new T.Vector3(c.x,c.y+.6,c.z).project(camera),r=result[i];
  const x=p.x*.5+.5,y=p.y*.5+.5;
  assert.ok(x>=r.x&&x<=r.z&&y>=r.y&&y<=r.w);
 }
 assert.ok(result[1].x!==result[0].x);
 assert.equal(projectVehicleFocus(camera,cars,c=>c!==cars[1],result).length,2);
});
test('focus list has a fixed uniform budget and clipped bounds',()=>{
 const list=Array.from({length:20},()=>({x:0,y:0,z:0}));
 const rects=projectVehicleFocus(camera,list);
 assert.equal(rects.length,VEHICLE_FOCUS_LIMIT);assert.ok(rects.every(r=>r.x>=0&&r.y>=0&&r.z<=1&&r.w<=1));
});
test('clarity shader uses a clamped local reconstruction instead of unconstrained oversharpening',()=>{
 assert.match(VEHICLE_CLARITY_GLSL,/clamp\(center\+detail\*amount,lower,upper\)/);
 assert.match(VEHICLE_CLARITY_GLSL,/if\(i>=vehicleFocusCount\)break/);
});
