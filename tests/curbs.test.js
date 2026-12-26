import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {prepareHeroRoute,projectHeroRoute} from '../src/hero-route.js';
import {routePose,createRace,stepRace,resolveCurbContact} from '../src/race-engine.js';
import {carState,DT,wrap} from '../src/physics.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
for(const sign of [-1,1])test('Shallow curb contact on '+sign+' keeps forward momentum and nudges inward',()=>{
 const limit=track.width*.5-.93,pose=routePose(track,15,sign*(limit+.1)),c=carState(pose.x,pose.z,pose.yaw,15);
 const tx=Math.sin(pose.yaw),tz=Math.cos(pose.yaw),nx=pose.nx*sign,nz=pose.nz*sign;
 c.vx=12*tx+1.4*nx;c.vz=12*tz+1.4*nz;c.collisionCount=0;
 const before=Math.hypot(c.vx,c.vz);assert.ok(resolveCurbContact(track,c,{progress:15,lateral:sign*(limit+.1)},DT));
 assert.ok(c.vx*tx+c.vz*tz>=11.9);assert.ok(c.vx*nx+c.vz*nz<0);assert.ok(Math.hypot(c.vx,c.vz)<=before+1e-6);
 assert.equal(c.collisionCount,0);const q=projectHeroRoute(track,c.x,c.z,{previousIndex:15,window:22});assert.ok(Math.abs(q.lateral)<limit+.01);
});
test('Perpendicular curb hit redirects speed into the route, without teleportation or reversal',()=>{
 const limit=track.width*.5-.93,pose=routePose(track,15,limit+.2),c=carState(pose.x,pose.z,Math.atan2(pose.nx,pose.nz),15);
 c.vx=10*pose.nx;c.vz=10*pose.nz;c.collisionCount=0;const old={x:c.x,z:c.z,yaw:c.yaw};
 assert.ok(resolveCurbContact(track,c,{progress:15,lateral:limit+.2},DT));
 const tx=Math.sin(pose.yaw),tz=Math.cos(pose.yaw);
 assert.ok(c.vx*tx+c.vz*tz>7);assert.ok(Math.hypot(c.vx,c.vz)<=10+1e-6);assert.ok(Math.hypot(c.x-old.x,c.z-old.z)<.4);
 assert.ok(Math.abs(wrap(c.yaw-old.yaw))<.25);
});
test('Stationary curb recovery cannot propel or reverse a parked car',()=>{
 const p=routePose(track,15,track.width*.5),c=carState(p.x,p.z,p.yaw,15);
 resolveCurbContact(track,c,{progress:15,lateral:track.width*.5},DT);assert.equal(c.vx,0);assert.equal(c.vz,0);
});
test('Sustained curb contact gently guides a moving player along the circuit',()=>{
 const r=createRace(track,{count:1}),c=r.cars[0],index=15,limit=track.width*.5-.93,pose=routePose(track,index,limit-.03);
 Object.assign(c,{x:pose.x,z:pose.z,y:pose.y,progress:index,distance:index,yaw:Math.atan2(Math.sin(pose.yaw)+pose.nx*.65,Math.cos(pose.yaw)+pose.nz*.65),vx:Math.sin(pose.yaw)*7+pose.nx*2,vz:Math.cos(pose.yaw)*7+pose.nz*2});
 const initial=c.distance;
 for(let i=0;i<180;i++)stepRace(r,{steer:0,throttle:1},DT);
 assert.ok(c.distance>initial+12);assert.ok(Math.hypot(c.vx,c.vz)>3);assert.ok(Math.abs(c.lateral)<=limit+.04);
});
