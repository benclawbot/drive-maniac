import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {roadQuaternion,composeVehicleFrames,VEHICLE_GROUND_CLEARANCE} from '../src/vehicle-presentation.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,RAMP,createRace,stepRace} from '../src/race-engine.js';
import {capturePose,interpolatePose} from '../src/camera-follow.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('car wheel plane stays aligned to the actual world road plane at all drift angles',()=>{
 const up=new T.Vector3(0,1,0),fwd=new T.Vector3(0,0,1);
 for(let i=0;i<track.n;i+=5){
  for(const lateral of [-2,0,2]){
   const p=routePose(track,i,lateral),a=up.clone().applyQuaternion(roadQuaternion(p));
   for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/2]){
    const yaw=p.yaw+angle,c={...p,yaw},q=roadQuaternion(c);
    near(up.clone().applyQuaternion(q).dot(a),1);
    const f=fwd.clone().applyQuaternion(q);near(Math.sin(Math.atan2(f.x,f.z)-yaw),0);
    near(f.dot(a),0);
   }
  }
 }
});
test('visual ramp pitch follows its actual additional slope while physics grade is unchanged',()=>{
 const on=routePose(track,(RAMP.start+RAMP.end)*.5),off=routePose(track,RAMP.start-2);
 assert.ok(on.surfaceGrade>on.grade+.10);near(off.surfaceGrade,off.grade);
 const c={...on,y:on.y,yaw:on.yaw+Math.PI/2},road=new T.Matrix4(),body=new T.Matrix4();composeVehicleFrames(c,road,body,new T.Vector3(.84,.84,.84));
 const wheelPlane=new T.Vector3(0,1,0).transformDirection(road);near(wheelPlane.dot(new T.Vector3(0,1,0).applyQuaternion(roadQuaternion(on))),1);
 assert.ok(VEHICLE_GROUND_CLEARANCE<.06);
});
test('airborne pose retains physical flight pitch and yaw, no arbitrary road banking',()=>{
 const p={...routePose(track,315),air:true,yaw:1.2,grade:.22,bank:.2};const q=roadQuaternion(p),f=new T.Vector3(0,0,1).applyQuaternion(q);
 near(Math.asin(f.y),.22);near(Math.atan2(f.x,f.z),1.2);
});
test('interpolation retains independent road yaw across +/- pi seam and ramp grade',()=>{
 const a={x:0,y:7,z:0,yaw:0,roadYaw:Math.PI-.03,surfaceGrade:.12};
 const b={...a,x:.1,roadYaw:-Math.PI+.03,surfaceGrade:.24};const p=interpolatePose(b,capturePose(a),.5);
 near(Math.abs(p.roadYaw),Math.PI);near(p.surfaceGrade,.18);
});
