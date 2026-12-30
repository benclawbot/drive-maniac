import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {planVegetationCorridor,createRoadsideVegetation} from '../src/roadside-corridor.js';
import {routePose} from '../src/race-engine.js';
import {startingCameraPose,CHASE_DISTANCE} from '../src/mobile-controls.js';
import {CAMERA_TARGET_HEIGHT,previewFov} from '../src/camera-follow.js';
function routeNear(track){
 const s=track.samples,N=track.n,cell=12,grid=new Map();
 for(let i=0;i<N;i++){const a=s[i],b=s[(i+1)%N],margin=32;for(let x=Math.floor((Math.min(a.x,b.x)-margin)/cell);x<=Math.floor((Math.max(a.x,b.x)+margin)/cell);x++)for(let z=Math.floor((Math.min(a.z,b.z)-margin)/cell);z<=Math.floor((Math.max(a.z,b.z)+margin)/cell);z++){const k=x+','+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i);}}
 return (x,z)=>{let d=Infinity;for(const i of grid.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){const a=s[i],b=s[(i+1)%N],dx=b.x-a.x,dz=b.z-a.z,u=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);d=Math.min(d,Math.hypot(x-a.x-dx*u,z-a.z-dz*u));}return {d};};
}
const aspect=390/844,vec=new T.Vector3(),tex=new T.Texture();
function mobileCam(track,station,fixed=false){
 const player={...routePose(track,station),progress:station};player.vx=Math.sin(player.yaw)*18;player.vz=Math.cos(player.yaw)*18;
 const p=startingCameraPose(fixed?routePose(track,START):player,aspect),d=p.distance*CHASE_DISTANCE,h=Math.cos(p.elevation)*d;
 const cam=new T.PerspectiveCamera(47,aspect,.15,1000),center=new T.Vector3(player.x,player.y+CAMERA_TARGET_HEIGHT,player.z);
 cam.fov=previewFov(track,player,p,d,aspect,d);cam.updateProjectionMatrix();cam.position.copy(center).add(new T.Vector3(h*Math.sin(p.yaw),Math.sin(p.elevation)*d,h*Math.cos(p.yaw)));cam.lookAt(center);cam.updateMatrixWorld();return {cam,center};
}
const START=130;
function projectVisible(list,cam,center,range=38){
 let count=0;
 for(const q of list){if(Math.hypot(q.x-center.x,q.z-center.z)>range)continue;
  vec.set(q.x,q.y+.42*q.s,q.z).project(cam);
  if(Math.abs(vec.x)<1&&Math.abs(vec.y)<1&&vec.z>-1&&vec.z<1)count++;
 }return count;
}
for(const spec of CIRCUITS.slice(1))test(spec.id+' mobile portrait chase coverage is continuous and safe',()=>{
 const track=makeCircuitRoute(spec),scene=new T.Scene(),world=createCircuitWorld(scene,track,spec),ground=terrainHeightSampler(world.terrain),near=routeNear(track);
 const plan=planVegetationCorridor(track,spec,near,ground,{mobile:true});
 assert.ok(plan.stats.covered>=plan.stats.segments*.96,'insufficient planned corridor coverage');
 // Exact road and crossing footprint, and actual triangle terrain seating.
 for(const q of plan.details){assert.ok(near(q.x,q.z).d>track.width*.5+.45);assert.ok(Math.abs(ground(q.x,q.z)-q.y)<1e-5);}
 for(const q of plan.midground){assert.ok(near(q.x,q.z).d>=12);assert.ok(Math.abs(ground(q.x,q.z)-q.y)<1e-5);}
 assert.ok(plan.midground.length>(spec.id==="docks"?20:80),spec.id+" lacks actual hillside scenic parcels");
 for(const q of plan.trees){assert.ok(near(q.x,q.z).d>track.width*.5+1.9);assert.ok(Math.abs(ground(q.x,q.z)-q.y)<1e-5);}
 const root=new T.Group(),landscape=createRoadsideVegetation(root,track,spec,near,ground,plan,{mobile:true,leafTex:tex,landTextures:{rock:tex,sand:tex,grass:tex}});
 let minimum=Infinity,average=0,frames=0,triangles=0,draws=0,minimumScreenshot=Infinity,zeroTrees=0;
 for(const fixed of [false,true])for(let i=0;i<track.n;i+=10){
  const {cam,center}=mobileCam(track,i,fixed);landscape.update(frames+1,cam);const visible=projectVisible(plan.details,cam,center),trees=projectVisible(plan.trees,cam,center);
  minimum=Math.min(minimum,visible);average+=visible;frames++;if(!trees)zeroTrees++;
  triangles=Math.max(triangles,landscape.stats.triangles);draws=Math.max(draws,landscape.stats.draws);
  if(i>=140&&i<=180)minimumScreenshot=Math.min(minimumScreenshot,visible);
 }
 assert.ok(minimum>=3,'one actual mobile chase view has essentially no nearby detail: '+minimum);
 assert.ok(average/frames>=15);assert.ok(triangles<25000&&draws<=24);
 if(spec.id==='vineyard'){assert.ok(minimumScreenshot>=44,'Golden Harvest screenshot segment remains sparse');assert.ok(plan.details.filter(q=>q.kind==='vine').length>400);}
 // Reserved footprint stays empty; neighboring segments still plant details.
 const anchor=plan.details.find(q=>q.station>140&&q.station<180),withReservation=planVegetationCorridor(track,spec,near,ground,{mobile:true,blocked:(x,z,r)=>Math.hypot(x-anchor.x,z-anchor.z)<2.5+r});
 assert.ok([...withReservation.details,...withReservation.midground].every(q=>Math.hypot(q.x-anchor.x,q.z-anchor.z)>=2.7));
 console.log(spec.id,'projected near details avg',(average/frames).toFixed(1),'min',minimum,'screenshot min',minimumScreenshot,'zero trees',zeroTrees,'peak additional tris',triangles,'draws',draws);
});

// The reported sparse Golden Harvest screenshot is at 4.8 s, near station
// 150. Validate the real integrated world (including landmark/activity
// reservations, actual botanical assets, and visible submitted instances),
// not just theoretical scatter positions.
test('Golden Harvest actual portrait start contains visible trees and planting at stations 140–180',async()=>{
 const fs=await import('node:fs');const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const load=async file=>{const b=fs.readFileSync(new URL('../assets/runtime/'+file,import.meta.url));return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;};
 const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical.glb','hero-botanical-far.glb','hero-botanical-distant.glb','crag-variants.glb'].map(load));
 const spec=CIRCUITS.find(x=>x.id==='vineyard'),track=makeCircuitRoute(spec),scene=new T.Scene(),world=createCircuitWorld(scene,track,spec,{mobile:true,foliage:tex,landTextures:{rock:tex,sand:tex,grass:tex},scan:{map:tex,normalMap:tex,roughnessMap:tex},treesHigh,treesFar,treesDistant,crags});
 const mat=new T.Matrix4(),pos=new T.Vector3(),scale=new T.Vector3(),frustum=new T.Frustum(),viewProj=new T.Matrix4();
 let k=0,min=Infinity,minTrees=Infinity,reported=null;
 for(const fixed of [true,false])for(let i=140;i<=180;i+=10){
  const {cam,center}=mobileCam(track,i,fixed);world.update(++k,cam);scene.updateMatrixWorld(true);
  frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));let details=0,trees=0,triangles=0,draws=0;
  scene.traverseVisible(o=>{
   if(!o.isMesh||o.frustumCulled&&!frustum.intersectsObject(o))return;const count=o.count??1;
   if(count){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*count;}
   if(!o.isInstancedMesh||!/^Roadside .* LOD|^Circuit botanical .* bark$/.test(o.name))return;
   for(let j=0;j<count;j++){o.getMatrixAt(j,mat);pos.setFromMatrixPosition(mat);scale.setFromMatrixScale(mat);
    vec.copy(pos);vec.y+=scale.y*.42;vec.project(cam);
    if(Math.abs(vec.x)<1&&Math.abs(vec.y)<1&&vec.z>-1&&vec.z<1&&Math.hypot(pos.x-center.x,pos.z-center.z)<38){
     if(o.name.startsWith('Roadside'))details++;else trees++;
    }
   }
  });
  min=Math.min(min,details);minTrees=Math.min(minTrees,trees);if(trees<2||details<35)console.log('Sparse actual camera',i,fixed,details,trees);
  assert.ok(triangles<420000&&draws<110,'world scene exceeds close-portrait budget');
  if(i===150&&fixed)reported={details,trees,triangles,draws};
 }
 assert.ok(min>=35&&minTrees>=2,'actual portrait screenshot remains sparse');
 assert.ok(reported.details>=55&&reported.trees>=3);
 console.log('Integrated Golden Harvest station 150 fixed portrait',reported);
});
