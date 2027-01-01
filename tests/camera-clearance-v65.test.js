import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {performance} from 'node:perf_hooks';
import {installGltfDiagnosticImages} from '../tools/gltf-diagnostic-images.mjs';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,rampElevation,inJumpGap} from '../src/race-engine.js';
import {createCameraClearance,cameraSolidKind} from '../src/camera-clearance.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
installGltfDiagnosticImages();
const loader=new GLTFLoader(),load=async f=>{const b=fs.readFileSync(new URL('../assets/runtime/'+f+'.glb',import.meta.url));return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene};
const hero=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));hero.stuntGap=true;
const pose=(track,i,off=0)=>{const p=routePose(track,i,off);return {...p,y:p.y+rampElevation(i,track),progress:i,yaw:p.yaw};};
function cameraAt(p,az,el,d,aspect=16/9){const center=new T.Vector3(p.x,p.y+.76,p.z),camera=new T.PerspectiveCamera(47,aspect,.15,420),h=d*Math.cos(el);camera.position.set(center.x+h*Math.sin(az),center.y+d*Math.sin(el),center.z+h*Math.cos(az));camera.lookAt(center);camera.updateMatrixWorld(true);return {camera,center};}
function checkSweep(solver,track,{stride=9,angles=8,zoom=[.40,.75,1.2,2.2],elevation=[.38,.66,1.25]}={}){
 let cases=0,blocked=0,corrected=0,unresolved=[],worst=0,times=[],sample=null;
 for(let i=0;i<track.n;i+=stride){if(inJumpGap(i,track))continue;const p=pose(track,i);for(let a=0;a<angles;a++)for(const el of elevation)for(const z of zoom){
  solver.reset();const {camera,center}=cameraAt(p,a/angles*Math.PI*2,el,z*22);
  const previous=camera.position.clone(),t=performance.now(),result=solver.update(camera,center,p,1/60,true);times.push(performance.now()-t);cases++;if(result.blocked){blocked++;if(!sample)sample={i,a,el,z,reason:result.reason,before:previous.toArray(),after:camera.position.toArray()};}
  if(result.adjusted)corrected++;else assert.ok(camera.position.distanceTo(previous)<1e-8);
  const hit=solver.check(camera.position,p);if(hit&&unresolved.length<20)unresolved.push({i,a,el,z,kind:hit.kind,name:hit.name,reason:result.reason});
  worst=Math.max(worst,result.checks);assert.ok(camera.position.toArray().every(Number.isFinite));
 }}
 times.sort((a,b)=>a-b);return {cases,blocked,corrected,unresolved,worst,medianMs:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)],sample};
}
test('Cascade Cove actual authored meshes: all zoom/elevation/azimuth combinations keep the car sightlines clear',async()=>{
 const root=new T.Group(),[course,props,ocean,water]=await Promise.all(['hero-course-erosion-v60','hero-props-grounded','hero-ocean-depth','hero-water'].map(load));root.add(course,props,ocean,water);
 const start=performance.now(),solver=createCameraClearance(root,hero);
 assert.ok(solver.index.counts.ground>1000&&solver.index.counts.road>1000);
 const results=checkSweep(solver,hero,{stride:6,angles:12,zoom:[.4,.65,1,1.5,2.2],elevation:[.38,.66,1.15,1.53]});
 console.log('Cascade',JSON.stringify({index:solver.index.counts,ms:performance.now()-start,...results}));
 assert.ok(results.blocked>100);assert.deepEqual(results.unresolved,[],'No opaque collisions remain');
});
test('Synthetic near-camera terrain and same-level road remain opaque; clear orbit does not move',()=>{
 const root=new T.Group(),tr={...hero},p=pose(tr,420),wall=new T.Mesh(new T.BoxGeometry(9,20,2),new T.MeshStandardMaterial());wall.name='Sculpted connected cliff terraces';wall.position.set(p.x,p.y+5,p.z+7);root.add(wall);
 const solver=createCameraClearance(root,tr),{camera,center}=cameraAt(p,0,.38,22);const original=camera.position.clone(),q=solver.update(camera,center,p,1/60,true);assert.ok(q.blocked&&q.adjusted);assert.equal(wall.visible,true);assert.equal(wall.material.opacity,1);assert.equal(solver.check(camera.position,p),null);assert.ok(camera.position.distanceTo(original)>0);
 solver.reset();const clear=cameraAt(p,Math.PI,.9,22);const orig=clear.camera.position.clone();assert.equal(solver.update(clear.camera,clear.center,p,.016,true).adjusted,false);assert.ok(clear.camera.position.distanceTo(orig)<1e-9);
});
test('Generated circuits use their real terrain and solid landmarks; close/far zoom is clear',async()=>{
 const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical','hero-botanical-far','hero-botanical-distant','crag-variants'].map(load));
 const tx=()=>new T.Texture(),foliage=tx(),landTextures=Object.fromEntries(['rock','grass','sand','detail','erosion','biomeBase','biomeAccent','plaster','roof','pavers','wood','brick','brickAlt','metal','stone'].flatMap(k=>[[k,tx()],[k+'Normal',tx()],[k+'Arm',tx()],[k+'Relief',tx()]])),scan={map:tx(),normalMap:tx(),roughnessMap:tx()},roadProbe={field:tx(),detail:tx()};
 const reports=[];
 for(const spec of CIRCUITS.filter(s=>s.id!=='cascade')){
  const scene=new T.Scene(),track=makeCircuitRoute(spec);createCircuitWorld(scene,track,spec,{scan,landTextures,foliage,roadProbe,treesHigh,treesFar,treesDistant,crags,mobile:true,skipLightingBake:true});
  const solver=createCameraClearance(scene,track);assert.ok(solver.index.counts.ground>100);
  const r=checkSweep(solver,track,{stride:32,angles:6,zoom:[.4,1,2.2],elevation:[.38,.90,1.53]});
  console.log(spec.id,JSON.stringify({counts:solver.index.counts,...r}));assert.deepEqual(r.unresolved,[],spec.id);reports.push(r);
 }
 assert.ok(reports.length>=9);
});
test('Close portrait zoom widens only the lens needed to keep vehicle bounds in the frame',()=>{
 const root=new T.Group(),solver=createCameraClearance(root,hero),p=pose(hero,421),{camera,center}=cameraAt(p,p.yaw+Math.PI/2,1.45,8.8,390/844),pos=camera.position.clone();solver.update(camera,center,p,1/60,true);assert.ok(camera.position.distanceTo(pos)<1e-7);assert.ok(camera.fov>=47&&camera.fov<=78);
});
