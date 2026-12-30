import test from 'node:test';
import assert from 'node:assert/strict';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {projectHeroRoute} from '../src/hero-route.js';
import {START_LINE,createRace,stepRace,routePose,recoverCar,mobileCornerLimit} from '../src/race-engine.js';
import {planCircuitSurfaces,dirtAt,mixedDirtGrip} from '../src/circuit-surfaces.js';
import {carContact} from '../src/vehicle-collision.js';
import {crestSafeSpeed} from '../src/opponent-racecraft.js';
import {DT,MAX_DRIVE_SPEED} from '../src/physics.js';
const mod=(a,n)=>((a%n)+n)%n;
const signed=(a,b,n)=>mod(a-b+n*.5,n)-n*.5;
const position=(track,c,station,speed=0,lap=2,lateral=0)=>{
 const q=routePose(track,station,lateral),distance=lap*track.n+mod(station-START_LINE,track.n);
 Object.assign(c,q,{progress:mod(station,track.n),lateral,lane:lateral,y:q.y,distance,maxForward:distance,lap,vx:Math.sin(q.yaw)*speed,vz:Math.cos(q.yaw)*speed,w:0,air:false,finished:false,finishTime:null});
};
test('Every authored flyover preserves independent branches for projection, recovery, and simultaneous real driving',()=>{
 let crossings=0,minimumClearance=Infinity,minimumArcGap=Infinity;
 for(const spec of CIRCUITS.slice(1)){
  const t=makeCircuitRoute(spec),m=t.length/t.n;
  for(const crossing of t.crossings||[]){
   crossings++;
   minimumClearance=Math.min(minimumClearance,crossing.clearance);
   minimumArcGap=Math.min(minimumArcGap,Math.abs(signed(crossing.upper,crossing.lower,t.n))*m);
   assert.ok(crossing.clearance>=6.3,'real vehicle-height clearance');
   const r=createRace(t,{count:2,laps:5,difficulty:'hard'});
   for(const [idx,station] of [crossing.lower,crossing.upper].entries()){
    const point=routePose(t,station,0),a=projectHeroRoute(t,crossing.x,crossing.z,{previousIndex:station,window:22}),b=projectHeroRoute(t,crossing.x,crossing.z,{altitude:point.y});
    assert.ok(Math.abs(signed(a.progress,station,t.n))<.04);
    assert.ok(Math.abs(signed(b.progress,station,t.n))<.04);
    assert.ok(Math.abs(a.height-point.y)<.04&&Math.abs(b.height-point.y)<.04);
    position(t,r.cars[idx],station,12);
   }
   assert.ok(Math.hypot(r.cars[0].x-r.cars[1].x,r.cars[0].z-r.cars[1].z)<.06);
   assert.equal(carContact(r.cars[0],r.cars[1]),null,'no inter-layer contact at identical planar positions');
   for(const c of r.cars){
    const distance=c.distance,station=c.progress,height=c.y;recoverCar(r,c);
    assert.equal(c.distance,distance);assert.equal(c.progress,station);assert.ok(Math.abs(c.y-height)<.04);
    // Restart with real velocity, as if both branches were driven at once.
    position(t,c,station,12);
   }
   const initial=r.cars.map(c=>c.progress);
   // Run simultaneous real physics/AI across each layer and keep all actual
   // station changes strictly local: no proximity-based branch teleport.
   for(let i=0;i<45;i++){
    const prev=r.cars.map(c=>[c.progress,c.distance,c.lap]);
    stepRace(r,{},DT,{autopilot:true});
    for(let j=0;j<r.cars.length;j++){
     const c=r.cars[j],q=projectHeroRoute(t,c.x,c.z,{previousIndex:c.progress,window:22});
     assert.ok(Math.abs(signed(c.progress,prev[j][0],t.n))*m<2.8);
     assert.ok(Math.abs(c.distance-prev[j][1])*m<2.8);
     assert.equal(c.lap,2);
     assert.ok(Math.abs(c.y-q.height)<.1);
     assert.equal(c.collisionCount,0,'opposite deck must never generate impact');
    }
   }
   for(let j=0;j<r.cars.length;j++)assert.ok(signed(r.cars[j].progress,initial[j],t.n)*m>3);
   // Reverse a player over the exact crossing. Signed station movement is
   // backwards; neither a lap nor a crossing-dependent recovery is awarded.
   for(const station of [crossing.lower,crossing.upper]){
    const solo=createRace(t,{count:1,laps:5});
    const c=solo.cars[0];position(t,c,station,-3);
    const distance=c.distance;for(let k=0;k<24;k++)stepRace(solo,{brake:1,steer:0,throttle:0},DT);
    assert.ok(c.distance<distance);assert.equal(c.lap,2);assert.equal(c.respawns,0);
    assert.ok(Math.abs(signed(c.progress,station,t.n))*m<8);
   }
  }
 }
 assert.ok(crossings>=5,'all five authored new flyovers exercised');
 console.log('V30 FLYOVERS',crossings,'minimum vertical clearance',minimumClearance.toFixed(3),'metres; min route arc separation',minimumArcGap.toFixed(2),'metres');
});
test('Ramp braking target is deterministic and capped by the real engine',()=>{
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec);assert.ok(track.stunts.length>=3);
  for(const st of track.stunts){
   const before=JSON.stringify(st),a=crestSafeSpeed(track,st,routePose),b=crestSafeSpeed(track,st,routePose);
   assert.equal(a,b);assert.ok(a>=12&&a<=MAX_DRIVE_SPEED);assert.equal(JSON.stringify(st),before);
  }
 }
});
test('Mixed sectors match actual road inputs and mobile corner preview, without double counting full gravel',()=>{
 const spec=CIRCUITS.find(s=>s.id==='vineyard'),track=makeCircuitRoute(spec);track.surfaceSectors=planCircuitSurfaces(track,spec);
 const z=track.surfaceSectors[0],station=(z.start+z.end)*.5,r=createRace(track,{count:1});
 const c=r.cars[0];position(track,c,station);
 assert.equal(dirtAt(track,station),1);assert.ok(Math.abs(mixedDirtGrip(track,c)-.82)<1e-12);
 const dryTrack={...track,surfaceSectors:[]};
 assert.ok(mobileCornerLimit(track,c,1)<mobileCornerLimit(dryTrack,c,1));
 const full={...track,gravel:true};assert.equal(mixedDirtGrip(full,c),1);assert.equal(mobileCornerLimit(full,c,.82),mobileCornerLimit(dryTrack,c,.82));
});
