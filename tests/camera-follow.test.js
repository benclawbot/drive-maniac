import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {SmoothOrbit,PresentationPoses,capturePose,interpolatePose,CAMERA_TARGET_HEIGHT} from '../src/camera-follow.js';
import {DT,wrap} from '../src/physics.js';
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<=eps,`${a} != ${b}`);
test('orbit remains centered at every speed, elevation, rotation and aspect',()=>{
 const rig=new SmoothOrbit(), camera=new T.PerspectiveCamera(47,1,.15,420),car={id:0,x:0,y:0,z:0,yaw:0};
 const sample=new PresentationPoses(),p=new T.Vector3();
 for(const aspect of [411/911,844/390,16/9]){
  camera.aspect=aspect;camera.updateProjectionMatrix();
  for(let i=0;i<480;i++){
   sample.capture([car]);car.x+=Math.sin(i*.04)*32*DT;car.z+=Math.cos(i*.04)*32*DT;car.y=5+Math.sin(i*.07)*3;
   const c=sample.sample([car],.31)[0];
   rig.update(i*.025,.38+i%100*.01,.4+i%110*.015,1/90);
   p.set(c.x,c.y+CAMERA_TARGET_HEIGHT,c.z);
   const pos=rig.position(p,22);camera.position.set(pos.x,pos.y,pos.z);camera.lookAt(p);camera.updateMatrixWorld();
   const projected=p.clone().project(camera);near(projected.x,0);near(projected.y,0);
  }
 }
});
test('sixty-hertz fixed steps interpolate continuous poses even at 120 Hz',()=>{
 const car={id:0,x:0,y:0,z:0,yaw:Math.PI-.05};
 const prev=capturePose(car);Object.assign(car,{x:.5,z:.2,y:.01,yaw:-Math.PI+.05});
 const p=interpolatePose(car,prev,.5);near(p.x,.25);near(p.z,.1);near(p.y,.005);near(Math.abs(p.yaw),Math.PI);
 assert.equal(car.x,.5);assert.ok(p!==car);
});
test('teleport recovery snaps to the new location instead of interpolating across scenery',()=>{
 const car={id:0,x:2,y:1,z:1,yaw:0};const prev=capturePose(car);car.x=55;car.z=45;
 const p=interpolatePose(car,prev,.1);near(p.x,55);near(p.z,45);
});
test('orbit damping is elapsed-time based across 30, 60, 90 and 120 FPS',()=>{
 const baseline=new SmoothOrbit().reset(.1,.5,1);baseline.update(1.4,1.2,1.9,1);
 for(const hz of [30,60,90,120]){const r=new SmoothOrbit().reset(.1,.5,1);for(let i=0;i<hz;i++)r.update(1.4,1.2,1.9,1/hz);near(r.yaw,baseline.yaw);near(r.elevation,baseline.elevation);near(r.distance,baseline.distance);}
});
test('rotation takes the shortest arc and zoom progresses monotonically',()=>{
 const r=new SmoothOrbit().reset(Math.PI-.04,.5,1);let old=1;
 for(let i=0;i<180;i++){r.update(-Math.PI+.04,1.3,2,1/90);assert.ok(r.distance>=old&&r.distance<=2);old=r.distance;assert.ok(Math.abs(wrap(r.yaw-Math.PI))<.045);}
 near(wrap(r.yaw-(-Math.PI+.04)),0,1e-7);near(r.distance,2,1e-6);
});
test('position has no speed-dependent lead, lag or distance change',()=>{
 const r=new SmoothOrbit().reset(.9,.7,1.5);
 for(const c of [{x:0,y:.76,z:0},{x:32,y:10,z:-20},{x:-200,y:3,z:110}]){
  const p=r.position(c,22);near(Math.hypot(p.x-c.x,p.y-c.y,p.z-c.z),33);
 }
});
