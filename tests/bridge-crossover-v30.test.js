import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {routePose} from '../src/race-engine.js';
import {createBridgeFootprint,createBridgeVisibility,guardCoverage} from '../src/bridge-visibility.js';
import {ReplayRecorder,replayCamera} from '../src/replay.js';
const mod=(x,n)=>((x%n)+n)%n;
const stationDistance=(a,b,n)=>Math.min(Math.abs(mod(a,n)-mod(b,n)),n-Math.abs(mod(a,n)-mod(b,n)));
const cameraFor=(p,upperY)=>{const cam=new T.PerspectiveCamera(47,1.77,.15,1000);cam.position.set(p.x+3,Math.max(p.y+25,upperY+10),p.z+2);cam.lookAt(p.x,p.y+.76,p.z);cam.updateMatrixWorld();cam.updateProjectionMatrix();return cam;};
test('actual V30 flyovers protect the lower road while leaving the upper deck opaque',()=>{
 let total=0;
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec);if(!track.crossings?.length)continue;
  const footprint=createBridgeFootprint(track),scene=new T.Scene();
  const material=new T.MeshStandardMaterial({name:'Scanned asphalt crossing'});scene.add(new T.Mesh(new T.PlaneGeometry(1,1),material));
  const bridge=createBridgeVisibility(scene,track);
  for(const crossing of track.crossings){
   total++;
   const lower={...routePose(track,crossing.lower),progress:crossing.lower,id:0},upper={...routePose(track,crossing.upper),progress:crossing.upper,id:0};
   assert.ok(Math.hypot(lower.x-upper.x,lower.z-upper.z)<.001,spec.name+' exact grade crossing');
   assert.ok(upper.y-lower.y>5.9,spec.name+' vertical clearance');
   const above=footprint.above(lower);
   assert.ok(above,spec.name+' underpass detected');
   assert.ok(stationDistance(above.index,crossing.upper,track.n)<(track.width*1.4)*track.n/track.length,spec.name+' elevated branch matches metadata');
   assert.equal(footprint.above(upper),null,spec.name+' upper car must not see lower branch as an occluder');
   const cam=cameraFor(lower,upper.y);
   for(let i=0;i<30;i++)bridge.update(cam,lower,1/60,true);
   assert.equal(bridge.state.underBridge,true,spec.name+' lower branch protection');
   assert.ok(bridge.state.fade>.8,spec.name+' lower branch opens road corridor');
   assert.equal(guardCoverage(new T.Vector3(lower.x,lower.y,lower.z),cam,lower),1);
   const upperCam=cameraFor(upper,upper.y);
   for(let i=0;i<30;i++)bridge.update(upperCam,upper,1/60,true);
   assert.equal(bridge.state.underBridge,false,spec.name+' upper branch is not below a deck');
   assert.equal(bridge.state.sightGuard,false,spec.name+' upper branch has no fake sightline cutout');
   assert.equal(bridge.state.fade,0,spec.name+' upper route stays opaque');
  }
 }
 assert.ok(total>=4,'actual new multi-level track inventory');
});
test('packed replay and all three cameras retain both elevations at identical X/Z crossing',()=>{
 let tested=0;
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec);if(!track.crossings?.length)continue;
  for(const crossing of track.crossings){
   const recorder=new ReplayRecorder({sampleRate:20}),race={time:0,playerIndex:0,track,cars:[{id:0}],events:[]};
   for(const [i,station] of [crossing.lower,crossing.upper].entries()){
    const pose=routePose(track,station);
    race.time=i+1;Object.assign(race.cars[0],pose,{progress:station,respawns:i});
    recorder.record(race,{weather:spec.weather,force:true});
   }
   const lower=recorder.sample(1),upper=recorder.sample(2);
   assert.ok(Math.hypot(lower.player.x-upper.player.x,lower.player.z-upper.player.z)<.001);
   assert.ok(upper.player.y-lower.player.y>5.9);
   assert.ok(stationDistance(lower.player.progress,crossing.lower,track.n)<.001);
   assert.ok(stationDistance(upper.player.progress,crossing.upper,track.n)<.001);
   const serialized=JSON.stringify(race);
   for(const frame of [lower,upper])for(const mode of ['cinematic','chase','tilt'])for(const aspect of [.5,1.77]){
    const shot=replayCamera(recorder,frame,track,aspect,mode);
    assert.ok(Object.values(shot.position).every(Number.isFinite));
    assert.ok(Math.abs(shot.target.y-frame.player.y)<2);
    assert.ok(shot.position.y>frame.player.y+3);
   }
   assert.equal(JSON.stringify(race),serialized);
   tested++;
  }
 }
 assert.ok(tested>=4);
});
