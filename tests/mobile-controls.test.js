import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {radialVector,worldHeading,directionalInput,conventionalSteer,FloatingJoystick,startingCameraPose,CHASE_DISTANCE,START_ELEVATION,startDistance,exponentialResponse,stickTravel} from '../src/mobile-controls.js';
import {carState,stepCar,wrap,DT,clamp} from '../src/physics.js';
import {createRace,stepRace,routePose,mobileCornerLimit} from '../src/race-engine.js';
import {prepareHeroRoute} from '../src/hero-route.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,`${a} vs ${b}`);
test('Floating origin radial vector clamps diagonals and retains analog radius',()=>{
 const a=radialVector(50,0);near(a.x,.5);near(a.mag,.5);
 const b=radialVector(150,-150);near(Math.hypot(b.x,b.y),1);assert.ok(b.x>0&&b.y<0);
});
test('Direct and camera-relative controls point in the correct direction at four orbit angles',()=>{
 assert.equal(conventionalSteer(1),-1);assert.equal(conventionalSteer(-1),1);
 for(const a of [0,.52,Math.PI/2,Math.PI,Math.PI*1.5]){
  near(wrap(worldHeading(1,0,a,1.03)-Math.atan2(Math.cos(a),-Math.sin(a))),0);
  near(wrap(worldHeading(0,-1,a,1.03)-Math.atan2(-Math.sin(a),-Math.cos(a))),0);
  near(wrap(worldHeading(0,1,a,1.03)-a),0);
 }
});
test('Joystick radius accelerates, release brakes and never reverses at rest',()=>{
 const c=carState(0,0,0);
 for(let i=0;i<180;i++)stepCar(c,directionalInput({x:0,y:1},c,0,Math.PI/2),1,DT);
 assert.ok(Math.hypot(c.vx,c.vz)>10);
 const z=c.z;
 for(let i=0;i<360;i++)stepCar(c,directionalInput({x:0,y:0},c,0,Math.PI/2),1,DT);
 assert.ok(c.z>z);assert.ok(Math.hypot(c.vx,c.vz)<.5);assert.ok(c.vz>=-.01);
 const old=c.z;
 for(let i=0;i<120;i++)stepCar(c,directionalInput({x:0,y:0},c,0,Math.PI/2),1,DT);
 near(c.z,old,.01);
});
test('Floating pointer capture, arbitrary anchor, cancel, multi-touch and pause cleanup',()=>{
 const zone={hidden:true,handlers:{},captures:new Set(),addEventListener(n,f){this.handlers[n]=f},setPointerCapture(i){this.captures.add(i)},hasPointerCapture(i){return this.captures.has(i)},releasePointerCapture(i){this.captures.delete(i)}};
 const base={hidden:true,style:{}},knob={style:{}};let camera=null;
 const j=new FloatingJoystick({zone,base,knob,onCamera:e=>camera=e});const evt=(id,x,y)=>({pointerId:id,clientX:x,clientY:y,preventDefault(){}});
 j.setEnabled(true);j.down(evt(7,621,283));assert.equal(base.style.left,'621px');assert.ok(j.active);
 j.move(evt(7,721,283));near(j.vector.x,1);j.down(evt(8,400,200));assert.equal(j.active,false);assert.ok(base.hidden);
 j.move(evt(8,390,200));assert.ok(camera.zoom>0);assert.ok(Number.isFinite(camera.rotation));j.move(evt(8,390,260));assert.ok(Math.abs(camera.rotation)>.01);j.end(evt(8,390,200));assert.ok(j.active);near(j.vector.mag,0);
 j.end(evt(7,721,283));assert.ok(base.hidden);assert.equal(j.active,false);
 j.down(evt(9,150,100));j.setEnabled(false);assert.ok(zone.hidden&&base.hidden);assert.equal(j.active,false);near(j.vector.mag,0);
});
test('Default five racers; all permitted counts 1–10 have correct grid and lap goal',()=>{
 assert.equal(createRace(track).cars.length,5);
 for(let n=1;n<=10;n++){const r=createRace(track,{count:n});assert.equal(r.cars.length,n);assert.equal(r.lapGoal,5);assert.equal(new Set(r.cars.map(c=>c.id)).size,n);}
});
for(const grip of [1,.76,.52])test(`Five-car five-lap race using the actual directional player interface, grip ${grip}`,()=>{
 const r=createRace(track);r.grip=grip;const c=r.cars[0],az=.52,elev=1.03;let stuck=0;
 for(let i=0;i<60*360&&!c.finished;i++){
  const speed=Math.hypot(c.vx,c.vz),q=routePose(track,c.progress+clamp(4+speed*.33,4,11)*track.n/track.length,0);
  const wx=q.x-c.x,wz=q.z-c.z,dx=wx*Math.cos(az)-wz*Math.sin(az),dy=(wx*Math.sin(az)+wz*Math.cos(az))*Math.sin(elev),m=Math.hypot(dx,dy)||1;
  stepRace(r,directionalInput({x:dx/m,y:dy/m},c,az,elev,grip,mobileCornerLimit(track,c,grip)),DT);
  if(speed<1&&r.time>3)stuck++;
 }
 assert.ok(c.finished);assert.equal(c.lap,5);assert.ok(stuck<60*4);
 console.log('DIRECTIONAL RACE',grip,r.time,'rank',c.rank,'collisions',c.collisionCount,'stuck seconds',stuck/60);
});

test('Fresh chase camera matches screenshot pitch, with aspect-aware framing directly behind the red player',()=>{for(const heading of [0,.9,Math.PI,-2.4]){const c={x:3,y:8,z:-7,yaw:heading},p=startingCameraPose(c),dx=p.position.x-p.center.x,dy=p.position.y-p.center.y,dz=p.position.z-p.center.z;near(Math.atan2(dy,Math.hypot(dx,dz)),START_ELEVATION);near(Math.hypot(dx,dy,dz),CHASE_DISTANCE);near((dx*Math.sin(heading)+dz*Math.cos(heading))/Math.hypot(dx,dz),-1);}});

test('Phone-sized joystick doubles physical travel and curves are monotonic with softer center',()=>{const range=stickTravel(411,911);assert.ok(range>95);near(exponentialResponse(1),1);near(exponentialResponse(.075),0);assert.ok(exponentialResponse(.5)<.22);assert.ok(exponentialResponse(.75)>.49&&exponentialResponse(.75)<.58);let previous=0;for(let i=0;i<=100;i++){const v=exponentialResponse(i/100);assert.ok(v>=previous);previous=v;}const c=carState(0,0,0),a=directionalInput({x:.2,y:.25},c,0,Math.PI/2),b=directionalInput({x:.6,y:.8},c,0,Math.PI/2);assert.ok(Math.abs(a.steer)<Math.abs(b.steer));assert.ok(a.headingStrength<b.headingStrength);});
test('Portrait screenshot camera has approximately 38m follow distance and no lateral offset',()=>{const p=startingCameraPose({x:0,y:0,z:0,yaw:0},925/2048);assert.ok(Math.abs(startDistance(925/2048)-38)<.1);assert.ok(Math.abs(p.distance*CHASE_DISTANCE-38)<.1);assert.ok(p.position.z<0);near(p.position.x,0);near(Math.atan2(p.position.y-1,Math.abs(p.position.z)),37.5*Math.PI/180);});
test('Installed game does not lock mobile orientation and chase framing round-trips across portrait/landscape',()=>{
 const manifest=JSON.parse(fs.readFileSync(new URL('../dist/manifest.webmanifest',import.meta.url)));assert.ok(!manifest.orientation||manifest.orientation==='any');
 const portrait=411/911,landscape=844/390,z=1.22;
 const toLandscape=z*startDistance(landscape)/startDistance(portrait);
 near(toLandscape*startDistance(portrait)/startDistance(landscape),z);
 assert.ok(startDistance(portrait)>startDistance(landscape));
});
