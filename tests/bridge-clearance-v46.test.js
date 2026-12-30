import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeCircuitRoute} from '../src/circuit-catalog.js';
import {starterCircuit} from '../src/circuit-editor.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {routePose} from '../src/race-engine.js';
const fixtures=[
 // The thirteen-point custom design from the previous user report.
 [[-78,-29,.8],[-41,116,.8],[12,-54,.8],[49,-66,.8],[83,-31,.8],[-10,92,.8],[85,30,.8],[104,65,.8],[50,57,.8],[-24,-7,.8],[-31,35,.8],[-78,46,.8],[-92,13,.8]],
 // A separate folded approach. V45 put a pier/its capital inside the lane,
 // as well as 23 intruding shoulder and three bridge fascia intersections.
 [[-78.34872455801815,51.74729995429516,4.8],[-32.116678124293685,-51.16260483395308,2.8],[77.9473671829328,-56.14759367890656,2.8],[4.1905502602458,-41.83582924772054,4.8],[51.6771810175851,-37.774469051510096,2.8],[45.213625794276595,-7.032546638511121,.8],[70.77852438669652,-34.20299886725843,.8],[-8.691157009452581,-5.62892394606024,.8],[89.00791982654482,-69.75848536938429,4.8],[-16.4558098744601,75.56094941217452,.8]]
];
for(const [index,points] of fixtures.entries())test('V46 custom bridge '+(index+1)+' has no structural geometry in the driveable corridor, including tight approaches',()=>{
 const spec={...starterCircuit('autumn'),id:'custom-bridge-clearance-'+index,name:'Clearance fixture '+index,points,stuntCount:0},track=makeCircuitRoute(spec);
 assert.ok(track.bridgeComplete&&track.crossings.length>=3,'fixture retains grade-separated flyovers');
 const scene=new T.Scene(),world=createCircuitWorld(scene,track,spec,{skipLightingBake:true});
 scene.updateMatrixWorld(true);
 const terrain=terrainHeightSampler(world.terrain),pieces=[];
 world.group.traverse(m=>{if(m.isMesh&&/Concrete bridge piers|Concrete pier capitals|Steel longitudinal bridge girder|Elevated bridge slab|Continuous graded road shoulder|Elevated crossing shoulder|Roadside embankment closure/i.test(m.name))pieces.push(m);});
 const pier=scene.getObjectByName('Concrete bridge piers'),caps=scene.getObjectByName('Concrete pier capitals');
 assert.ok(pier.count>0&&pier.count===caps.count,'not simply removing all support structures');
 const vertical=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0),.04,2),side=new T.Raycaster(),rayStart=new T.Vector3(),rayEnd=new T.Vector3();
 let samples=0;
 for(let i=0;i<track.n;i+=2){
  for(let l=-.48;l<=.4801;l+=.12){
   const p=routePose(track,i,l*track.width);
   assert.ok(terrain(p.x,p.z)<p.y-.03,'ground intrusion at station '+i);
   vertical.ray.origin.set(p.x,p.y+.10,p.z);
   const hit=vertical.intersectObjects(pieces,false)[0];
   assert.ok(!hit,`structural obstruction at ${i} lane ${l}: ${hit?.object.name}`);
   samples++;
  }
  if(i%4===0){
   // Horizontal lane cross-section catches upright skirts/fascias/columns
   // that might be parallel to a vertical clearance ray.
   const a=routePose(track,i,-.46*track.width),b=routePose(track,i,.46*track.width);
   rayStart.set(a.x,a.y+.85,a.z);rayEnd.set(b.x,b.y+.85,b.z);side.set(rayStart,rayEnd.clone().sub(rayStart).normalize());side.near=.03;side.far=rayStart.distanceTo(rayEnd)-.03;
   const hit=side.intersectObjects(pieces,false)[0];
   assert.ok(!hit,'upright obstruction at station '+i+': '+hit?.object.name);
   samples++;
  }
 }
 const geom=world.road.geometry,pos=geom.attributes.position,idx=geom.index.array;
 for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2],nx=(pos.getZ(b)-pos.getZ(a))*(pos.getX(c)-pos.getX(a))-(pos.getX(b)-pos.getX(a))*(pos.getZ(c)-pos.getZ(a));assert.ok(nx>=-1e-4,'back-face fold in custom road');}
 console.log(spec.name,track.crossings.length,'crossings',samples,'native clearance rays',pier.count,'safe piers');
});
