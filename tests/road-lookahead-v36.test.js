import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {RoadLookAhead,PresentationPoses,SmoothOrbit,CAMERA_FOV,CAMERA_PREVIEW_FOV,CAMERA_TARGET_HEIGHT,previewFov} from '../src/camera-follow.js';
import {startDistance,CHASE_DISTANCE} from '../src/mobile-controls.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {routePose,rampElevation,inJumpGap} from '../src/race-engine.js';
const hero=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));hero.stuntGap=true;hero.id='cascade';
const routes=[hero,...CIRCUITS.slice(1).map(makeCircuitRoute)];
const makeCar=(track,progress,speed,reverse=false,lateral=0)=>{
 const p=routePose(track,progress,lateral),v=reverse?-speed:speed;
 return {...p,y:p.y+rampElevation(progress,track),vx:Math.sin(p.yaw)*v,vz:Math.cos(p.yaw)*v,progress,lateral,id:0,respawns:0};
};
function rig(c,aspect,zoom=1,angle=0,elevation=.655){const d=startDistance(aspect);return new SmoothOrbit().reset(c.yaw+Math.PI+angle,elevation,d/CHASE_DISTANCE*zoom);}
function camera(c,r,aspect,offset={x:0,y:0,z:0},fov=CAMERA_FOV){const center=new T.Vector3(c.x+offset.x,c.y+CAMERA_TARGET_HEIGHT+offset.y,c.z+offset.z),position=r.position(center,CHASE_DISTANCE),cam=new T.PerspectiveCamera(fov,aspect,.15,3000);cam.position.set(position.x,position.y,position.z);cam.lookAt(center);cam.updateMatrixWorld();return {cam,center};}
const proj=(cam,p)=>new T.Vector3(p.x,p.y,p.z).project(cam);
const visible=(cam,p)=>{const v=proj(cam,p);return v.z>-1&&v.z<1&&Math.abs(v.x)<.95&&Math.abs(v.y)<.95;};
function corners(c){const s=Math.sin(c.yaw),q=Math.cos(c.yaw),out=[];for(const x of [-1.14,1.14])for(const z of [-2.25,2.25])for(const y of [-.92,.82])out.push({x:c.x+q*x+s*z,y:c.y+CAMERA_TARGET_HEIGHT+y,z:c.z-s*x+q*z});return out;}
test('interpolated visual player contains exact route progress, lateral and recovery metadata even at wrap',()=>{
 const presentation=new PresentationPoses(),c=makeCar(hero,hero.n-1,12);presentation.capture([c]);Object.assign(c,makeCar(hero,.2,12,false,1),{respawns:2});const p=presentation.sample([c],.43)[0];assert.equal(p.progress,.2);assert.equal(p.lateral,1);assert.equal(p.respawns,2);
});
test('meaningful look-ahead at standstill and walking pace; grows with speed, actual car in the lower third of driver view',()=>{
 for(const aspect of [.45,1,16/9,2.16])for(const i of [120,220,350,545,920]){
  const c=makeCar(hero,i,0),r=rig(c,aspect),d=CHASE_DISTANCE*r.distance;
  const a=new RoadLookAhead().update(hero,c,r,d,aspect,startDistance(aspect),1/60);
  const center=proj(camera(c,r,aspect,a).cam,{x:c.x,y:c.y+CAMERA_TARGET_HEIGHT,z:c.z});assert.ok(a.metres>1.4&&center.y<-.07);
  const faster=makeCar(hero,i,24),b=new RoadLookAhead().update(hero,faster,r,d,aspect,startDistance(aspect),1/60);
  const v=proj(camera(faster,r,aspect,b).cam,{x:c.x,y:c.y+CAMERA_TARGET_HEIGHT,z:c.z});assert.ok(b.metres>a.metres&&v.y<center.y&&v.y>=-.551);
 }
});
test('all real courses, curves, elevations, manual orbit and close portrait zoom preserve visible vehicle and unchanged orbit geometry',()=>{
 let checks=0,preclipped=0,maxX=0,maxY=0;
 for(const track of routes)for(const aspect of [.36,.451,1,16/9,2.16])for(let i=0;i<track.n;i+=79)for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(const zoom of [.4,.75,1,2.2]){
  const c=makeCar(track,i,24,false,track.width*.27),r=rig(c,aspect,zoom,angle,.38+(i%100)*.0115),d=CHASE_DISTANCE*r.distance;
  const before=camera(c,r,aspect),off=new RoadLookAhead().update(track,c,r,d,aspect,startDistance(aspect),1/60),after=camera(c,r,aspect,off);
  const center=proj(after.cam,{x:c.x,y:c.y+CAMERA_TARGET_HEIGHT,z:c.z});maxX=Math.max(maxX,Math.abs(center.x));maxY=Math.max(maxY,Math.abs(center.y));
  assert.ok(Math.abs(center.x)<=.59001&&Math.abs(center.y)<=.55001,track.id);assert.ok(Math.abs(after.cam.position.distanceTo(after.center)-d)<1e-8);
  for(const p of corners(c)){const a=proj(before.cam,p),b=proj(after.cam,p);if(Math.abs(a.x)>.965||Math.abs(a.y)>.965){preclipped++;assert.ok(Math.abs(b.x-a.x)<1e-7&&Math.abs(b.y-a.y)<1e-7,'must not worsen manual zoom');}else assert.ok(Math.abs(b.x)<=.971&&Math.abs(b.y)<=.971,'whole car remains inside canvas');}
  checks++;
 }
 console.log('look-ahead frustum',checks,'view cases, already-cropped corners',preclipped,'max body center NDC',maxX.toFixed(4),maxY.toFixed(4));
 assert.ok(checks>=8000);
});
test('sustained reverse switches look direction; fleeting side-slip and collision bounce do not; recovery resets stale lead',()=>{
 const c=makeCar(hero,220,18),aspect=16/9,r=rig(c,aspect),d=CHASE_DISTANCE*r.distance,l=new RoadLookAhead(),run=c=>l.update(hero,c,r,d,aspect,startDistance(aspect),1/60);
 const a={...run(c)},back={...c,vx:-c.vx,vz:-c.vz};
 for(let i=0;i<5;i++)assert.equal(run(back).direction,1);
 for(let i=0;i<20;i++)assert.equal(run({...c,vx:c.vz,vz:-c.vx}).direction,1);
 for(let i=0;i<60;i++)run(back);
 assert.equal(l.offset.direction,-1);assert.ok(l.offset.x*a.x+l.offset.z*a.z<0);
 const recovery={...makeCar(hero,800,0),respawns:1};const b=run(recovery);assert.equal(b.direction,1);assert.ok(b.metres<.8);
 assert.deepEqual(l.update(hero,c,r,d,aspect,startDistance(aspect),1/60,{enabled:false}),{x:0,y:0,z:0,direction:1,metres:0});
});
test('frame-rate-independent offset smoothing at steady pose, wrap and ramp jump are finite and reverse follows real ramp lip',()=>{
 const c=makeCar(hero,900,4),fast=makeCar(hero,900,24),aspect=1,r=rig(c,aspect),d=CHASE_DISTANCE*r.distance,targets=[];
 for(const hz of [30,60,120]){const l=new RoadLookAhead();l.update(hero,c,r,d,aspect,startDistance(aspect),1/hz);for(let i=0;i<hz;i++)l.update(hero,fast,r,d,aspect,startDistance(aspect),1/hz);targets.push({...l.offset});}
 for(const o of targets)assert.ok(Math.hypot(o.x-targets[0].x,o.z-targets[0].z)<1e-6);
 const l=new RoadLookAhead();
 for(let i=950;i<1050;i+=.4){const car=makeCar(hero,i%hero.n,24),o=l.update(hero,car,r,d,aspect,startDistance(aspect),1/60);const f=previewFov(hero,car,r,d,aspect,startDistance(aspect),o);assert.ok(Number.isFinite(o.x+o.z+f)&&f>=CAMERA_FOV&&f<=CAMERA_PREVIEW_FOV);}
});
test('actual ahead road visibility increases at slow and racing speeds relative to old centered lens, including ramp approach',()=>{
 for(const speed of [3,24])for(const aspect of [.451,16/9]){
  let old=0,next=0,n=0,oldRamp=0,nextRamp=0,rampN=0;
  for(const track of routes)for(let i=0;i<track.n;i+=13){
   const c=makeCar(track,i,speed),r=rig(c,aspect),d=CHASE_DISTANCE*r.distance,off=new RoadLookAhead().update(track,c,r,d,aspect,startDistance(aspect),1/60);
   const before=camera(c,r,aspect,{x:0,y:0,z:0},previewFov(track,c,r,d,aspect,startDistance(aspect))).cam;
   const after=camera(c,r,aspect,off,previewFov(track,c,r,d,aspect,startDistance(aspect),off)).cam;
   const horizon=speed<5?38:52;
   for(let m=5;m<=horizon;m+=1.5){const p=i+m*track.n/track.length;if(track.stuntGap&&inJumpGap(p,track))continue;
    for(const lat of [-track.width*.5,0,track.width*.5]){const q=routePose(track,p,lat);q.y+=rampElevation(p,track);const a=visible(before,q),b=visible(after,q);old+=a;next+=b;n++;if(track.stuntGap&&(i>930||i<79)){oldRamp+=a;nextRamp+=b;rampN++;}}
   }
  }
  console.log('ahead pavement',speed,aspect,'old',old/n,'new',next/n,'ramp',oldRamp/rampN,nextRamp/rampN,'samples',n);
  assert.ok(next>=old,'route coverage should not degrade');assert.ok(nextRamp>=oldRamp,'ramp sightline should not degrade');
 }
});
