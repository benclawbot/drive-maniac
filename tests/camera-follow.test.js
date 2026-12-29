import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {SmoothOrbit,PresentationPoses,capturePose,interpolatePose,CAMERA_TARGET_HEIGHT,CAMERA_FOV,CAMERA_PREVIEW_FOV,previewFov,RoadPreviewLens} from '../src/camera-follow.js';
import {DT,wrap} from '../src/physics.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,rampElevation,inJumpGap} from '../src/race-engine.js';
import {startingCameraPose,startDistance,CHASE_DISTANCE} from '../src/mobile-controls.js';
import {guardProjection,guardCoverage} from '../src/bridge-visibility.js';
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

const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
track.stuntGap=true;
const moving=(progress,speed,lateral=0,reverse=false)=>{
 const p=routePose(track,progress,lateral),v=reverse?-speed:speed;
 return {...p,progress,lateral,y:p.y+rampElevation(progress),vx:Math.sin(p.yaw)*v,vz:Math.cos(p.yaw)*v};
};
function at(c,aspect,offset=0,elevation=37.5*Math.PI/180,zoom=1){
 const d=startDistance(aspect),r=new SmoothOrbit().reset(c.yaw+Math.PI+offset,elevation,d/CHASE_DISTANCE*zoom);
 const center=new T.Vector3(c.x,c.y+CAMERA_TARGET_HEIGHT,c.z),cam=new T.PerspectiveCamera(CAMERA_FOV,aspect,.15,420),p=r.position(center,CHASE_DISTANCE);
 cam.position.set(p.x,p.y,p.z);cam.lookAt(center);cam.updateMatrixWorld(true);
 const target=previewFov(track,c,r,d*zoom,aspect,d);
 return {cam,center,target,r,d};
}
function visible(cam,p){
 const q=new T.Vector3(p.x,p.y,p.z).project(cam);
 return q.z>=-1&&q.z<=1&&Math.abs(q.x)<=.95&&Math.abs(q.y)<=.95;
}
test('road preview preserves untouched initial pose and honors intentional close manual zoom',()=>{
 for(const aspect of [411/911,844/390,16/9]){
  const c=moving(120,0),a=at(c,aspect),start=startingCameraPose(c,aspect);
  assert.equal(a.target,CAMERA_FOV);
  near(a.r.distance,start.distance);
  near(a.r.elevation,start.elevation);
  near(wrap(a.r.yaw-start.yaw),0);
  for(const speed of [0,1,2.5,18,26.4])assert.equal(at(moving(982,speed),aspect,.2,.9,.6).target,CAMERA_FOV);
  const wide=at(moving(982,26.4),aspect,-.5,.7,1.35);
  assert.ok(wide.target>CAMERA_FOV&&wide.target<=CAMERA_PREVIEW_FOV);
 }
});
test('asymmetric preview easing is frame-rate independent and bounded; no change to orbit or follow point',()=>{
 for(const target of [47,55,62]){
  const baseline=new RoadPreviewLens();baseline.update(62,1);baseline.update(target,.5);
  for(const hz of [30,60,90,120]){
   const lens=new RoadPreviewLens();
   for(let i=0;i<hz;i++)lens.update(62,1/hz);
   for(let i=0;i<hz/2;i++)lens.update(target,1/hz);
   near(lens.fov,baseline.fov);assert.ok(lens.fov>=47&&lens.fov<=62);
   assert.equal(lens.reset(),47);
  }
 }
 const lens=new RoadPreviewLens();
 for(let i=0;i<600;i++){const value=lens.update(47+15*(i%120<60?1:0),1/60);assert.ok(value>=47&&value<=62);}
 for(let i=0;i<300;i++)lens.update(47,1/60);
 near(lens.fov,47,1e-3);
});
test('actual track across all headings: exact player center, same physical orbit and bridge safety ray',()=>{
 for(const aspect of [411/911,844/390,16/9])for(let i=0;i<track.n;i+=19){
  for(const offset of [0,Math.PI*.5,Math.PI,Math.PI*1.5]){
   const c=moving(i,20,1.5,i%2),a=at(c,aspect,offset,.38+(i%100)*.011),{cam,center}=a;
   const before=cam.position.clone(),matrix=cam.matrixWorld.clone(),guard=guardProjection(cam,c);
   const fragment=cam.position.clone().lerp(center,.3);
   const alpha=guardCoverage(fragment,cam,c,guard);
   cam.fov=a.target;cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
   const centerNdc=center.clone().project(cam);
   near(centerNdc.x,0);near(centerNdc.y,0);near(before.distanceTo(cam.position),0);
   assert.deepEqual(cam.matrixWorld.elements,matrix.elements);
   assert.deepEqual(guardProjection(cam,c).toArray(),guard.toArray());
   near(guardCoverage(fragment,cam,c),alpha);
  }
 }
});
test('forward pavement frustum coverage improves on the actual course at high speed, including the ramp and its landing',()=>{
 let rows=[];
 for(const aspect of [411/911,844/390,16/9]){
  const counts={old:0,after:0,total:0,rampOld:0,rampAfter:0,rampTotal:0,fixedOld:0,fixedAfter:0};
  const speed=26.4,horizon=Math.min(34,8+speed*.87),initialYaw=routePose(track,123).yaw;
  for(let i=0;i<track.n;i+=2){
   const c=moving(i,speed),a=at(c,aspect),fixed=at(c,aspect,initialYaw-c.yaw);
   const points=[];
   for(let m=5;m<=horizon;m+=1.5){
    const n=i+m*track.n/track.length;
    if(inJumpGap(n))continue;
    for(const lat of [-track.width*.5,0,track.width*.5]){
     const p=routePose(track,n,lat);p.y+=rampElevation(n);points.push(p);
    }
   }
   const nearRamp=i>=930||i<=79;
   for(const p of points){
    const b=visible(a.cam,p);counts.total++;counts.old+=b;counts.fixedOld+=visible(fixed.cam,p);
    if(nearRamp){counts.rampTotal++;counts.rampOld+=b;}
   }
   a.cam.fov=a.target;a.cam.updateProjectionMatrix();
   fixed.cam.fov=fixed.target;fixed.cam.updateProjectionMatrix();
   for(const p of points){
    const b=visible(a.cam,p);counts.after+=b;counts.fixedAfter+=visible(fixed.cam,p);
    if(nearRamp)counts.rampAfter+=b;
   }
  }
  assert.ok(counts.after>counts.old);assert.ok(counts.fixedAfter>counts.fixedOld);
  assert.ok(counts.rampAfter>counts.rampOld);
  assert.ok(counts.after/counts.total>(aspect<1?.80:.99));
  rows.push({aspect,...counts});
 }
 console.log('Forward pavement NDC coverage (fixed and driver-aligned orbits):',JSON.stringify(rows));
});
