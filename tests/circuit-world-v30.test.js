import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler,inElevatedSpan} from '../src/circuit-world.js';
import {planCircuitSurfaces} from '../src/circuit-surfaces.js';
const load=async name=>{const b=fs.readFileSync(new URL('../assets/runtime/'+name,import.meta.url));return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;};
const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical.glb','hero-botanical-far.glb','hero-botanical-distant.glb','crag-variants.glb'].map(load));
const texture=new T.Texture(),landTextures={grass:texture,rock:texture,sand:texture},scan={map:texture,normalMap:texture,roughnessMap:texture,normalScale:new T.Vector2(.68,.68)};
function vertex(tr,i,l){const p=tr.samples[i%tr.n];return [p.x+p.nx*l,p.y+p.bank*l,p.z+p.nz*l];}
function distSeg(x,z,a,b){const dx=b.x-a.x,dz=b.z-a.z;const u=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-a.x-u*dx,z-a.z-u*dz);}
for(const spec of CIRCUITS.slice(1))test(spec.id+' real authored botanical LODs, layered facies, rich groundcover and exact upper/lower geometry',()=>{
 const tr=makeCircuitRoute(spec);planCircuitSurfaces(tr,spec);const scene=new T.Scene(),w=createCircuitWorld(scene,tr,spec,{treesHigh,treesFar,treesDistant,crags,foliage:texture,scan,landTextures});
 assert.ok(w.terrain.geometry.attributes.dmTerrainFacies.count>17000);
 assert.ok(w.stats.trees>=20&&w.stats.botanical?.trees===w.stats.trees,'authored LODs not consumed');
 if(!['neon','docks'].includes(spec.biome))assert.ok(w.stats.groundCover>1000);
 const decks=[];scene.traverse(o=>{if(o.name==='Complete drivable closed course'||o.name==='Elevated crossing road deck')decks.push(o);});
 assert.equal(decks.length,1+tr.crossings.length);
 const support=new Uint8Array(tr.n),baseNormals=decks[0].geometry.attributes.normal.array;
 for(const [i,deck] of decks.entries()){
  const idx=deck.geometry.index.array;assert.equal(idx.length%24,0);
  for(let k=0;k<idx.length;k+=24){const start=idx[k]/5|0;support[start]++;assert.equal(inElevatedSpan(tr,start+.5),i>0);}
  assert.deepEqual(deck.geometry.attributes.normal.array,baseNormals);
 }
 assert.ok([...support].every(v=>v===1),'road segment missing or duplicated');
 const ground=terrainHeightSampler(w.terrain);
 for(let i=0;i<tr.n;i++)for(const side of [-1,-.5,0,.5,1]){
  const a=vertex(tr,i,tr.width*.5*side),b=vertex(tr,i+1,tr.width*.5*side);
  assert.ok(a[1]-ground(a[0],a[2])>.08);
  const q=a.map((v,k)=>(v+b[k])*.5);assert.ok(q[1]-ground(q[0],q[2])>.06,'road midpoint terrain breach');
 }
 if(tr.crossings.length){
  const piers=scene.getObjectByName('Concrete bridge piers');assert.ok(piers.count>=tr.crossings.length);
  const mat=new T.Matrix4(),p=new T.Vector3();
  for(let i=0;i<piers.count;i++){
   piers.getMatrixAt(i,mat);p.setFromMatrixPosition(mat);
   for(const span of tr.crossings)for(let j=span.lowerStart;j<span.lowerEnd;j++){
    assert.ok(distSeg(p.x,p.z,tr.samples[j],tr.samples[(j+1)%tr.n])>tr.width*.5+.65,'pier in lower road footprint');
   }
  }
 }
 const cam=new T.PerspectiveCamera(58,16/9,.15,420);
 let maxTriangles=0,maxDraws=0;
 for(const [i,sample] of [130,315,610,805].entries()){
  const p=tr.samples[sample],near=tr.samples[(sample+1)%tr.n],yaw=Math.atan2(near.x-p.x,near.z-p.z);
  cam.position.set(p.x-Math.sin(yaw)*22,p.y+24,p.z-Math.cos(yaw)*22);cam.lookAt(p.x,p.y,p.z);cam.updateMatrixWorld();w.update(2+i,cam);
  const frust=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));let triangles=0,draws=0;
  scene.traverse(o=>{if(o.isMesh&&o.visible&&(!o.frustumCulled||frust.intersectsObject(o))){const count=o.count??1;if(count>0){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*count;}}});
  assert.ok(w.stats.botanical.trees<=w.stats.trees);assert.ok(triangles<700000&&draws<135);
  maxTriangles=Math.max(maxTriangles,triangles);maxDraws=Math.max(maxDraws,draws);
 }
 console.log(spec.id, 'trees',w.stats.trees,'groundcover',w.stats.groundCover,'peak world tris',maxTriangles,'draws',maxDraws);
});
