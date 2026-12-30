import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createBridgeFootprint,createBridgeVisibility} from '../src/bridge-visibility.js';
import {routePose} from '../src/race-engine.js';

test('new flyover views distinguish upper and lower road layers on the actual routes',()=>{
 let crossings=0;
 for(const spec of CIRCUITS.filter(c=>c.bridges)){
  const route=makeCircuitRoute(spec),footprint=createBridgeFootprint(route);
  const scene=new T.Scene(),material=new T.MeshStandardMaterial({name:'Scanned asphalt'});
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  const guard=createBridgeVisibility(scene,route);
  for(const c of route.crossings){
   crossings++;
   const lower={...routePose(route,c.lower,0),progress:c.lower};
   const upper={...routePose(route,c.upper,0),progress:c.upper};
   assert.ok(c.clearance>5.8);
   for(const lateral of [-route.width*.32,0,route.width*.32]){
    const p={...routePose(route,c.lower,lateral),progress:c.lower};
    const deck=footprint.above(p,p.progress);
    assert.ok(deck,spec.id+' lower deck '+lateral);
    assert.ok(Math.abs(deck.height-upper.y)<3.2);
    for(const az of [0,90,180,270]){
     const camera=new T.PerspectiveCamera(47,.55,.15,600),a=az*Math.PI/180,center=new T.Vector3(p.x,p.y+.8,p.z);
     camera.position.copy(center).add(new T.Vector3(18*Math.sin(a),34,18*Math.cos(a)));camera.lookAt(center);camera.updateMatrixWorld(true);
     for(let i=0;i<40;i++)guard.update(camera,p,1/60,true);
     assert.ok(guard.state.underBridge&&guard.opacity>.95,spec.id+' cutaway lower');
    }
   }
   assert.equal(footprint.above(upper,upper.progress),null,spec.id+' upper road cannot hide itself');
   const cam=new T.PerspectiveCamera();cam.position.set(upper.x,upper.y+40,upper.z+5);cam.lookAt(upper.x,upper.y,upper.z);cam.updateMatrixWorld(true);
   guard.update(cam,upper,.25,true);
   assert.equal(guard.state.underBridge,false);
   assert.equal(guard.opacity,0,'upper lane remains opaque');
  }
 }
 assert.ok(crossings>=5);
});
