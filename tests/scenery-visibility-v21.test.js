import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {leafCards,leafMaterial} from '../src/foliage.js';
import {makeNatureMotion} from '../src/nature-motion.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,rampElevation,inJumpGap} from '../src/race-engine.js';
import {createBridgeVisibility,createBridgeFootprint,guardProjection,guardCoverage,sceneryNearCoverage} from '../src/bridge-visibility.js';

const readJSON=name=>JSON.parse(fs.readFileSync(new URL('../assets/'+name,import.meta.url)));
const tr=prepareHeroRoute(readJSON('hero/hero-route.json')),meta=readJSON('runtime/hero-scene.json');
const gate=createBridgeFootprint(tr);
function actualLeafGeometry(){
 const b=fs.readFileSync(new URL('../assets/runtime/hero-botanical.glb',import.meta.url));
 const length=b.readUInt32LE(12),data=JSON.parse(b.subarray(20,20+length)),start=28+length;
 const pieces=new Map();
 for(const node of data.nodes){
  const id=node.name.match(/^Botanical-(\d+)$/)?.[1];if(id===undefined)continue;
  const primitive=data.meshes[node.mesh].primitives.find(p=>data.materials[p.material].name.includes('Leaf shade'));
  const a=data.accessors[primitive.attributes.POSITION],v=data.bufferViews[a.bufferView],offset=start+(a.byteOffset||0)+(v.byteOffset||0),ar=new Float32Array(a.count*3);
  for(let row=0;row<a.count;row++)for(let k=0;k<3;k++)ar[row*3+k]=b.readFloatLE(offset+row*(v.byteStride||12)+k*4);
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(ar,3));
  const cards=leafCards(geom,.054,1541+Number(id));cards.computeBoundingBox();
  pieces.set(id,cards);
 }return pieces;
}
const geoms=actualLeafGeometry(),forest=[];
for(const [species,poses] of Object.entries(meta.trees)){
 const geo=geoms.get(species);
 for(const pose of poses){
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}));mesh.position.fromArray(pose.p);mesh.scale.fromArray(pose.s);mesh.rotation.y=-pose.yaw;mesh.updateMatrixWorld(true);
  forest.push({mesh,box:geo.boundingBox.clone().applyMatrix4(mesh.matrixWorld)});
 }
}
function cameraAt(i,angle,elev,distance,aspect=1.628){
 const q=routePose(tr,i,0),p={...q,y:q.y+(tr.stuntGap?rampElevation(i):0),progress:i};
 const c=new T.PerspectiveCamera(47,aspect,.15,420),target=new T.Vector3(p.x,p.y+.76,p.z);
 c.position.copy(target).add(new T.Vector3(distance*Math.cos(elev)*Math.sin(angle),distance*Math.sin(elev),distance*Math.cos(elev)*Math.cos(angle)));
 c.lookAt(target);c.updateMatrixWorld(true);return {p,c,target};
}
test('Shipped tree-card geometry reproduces the non-bridge camera-in-canopy failure; close overhead fragments clear at the first frame',()=>{
 let hits=0,close=0,poses=0;const examples=[];
 for(let i=0;i<tr.n;i+=5){
  if(tr.stuntGap&&inJumpGap(i))continue;
  const q=routePose(tr,i,0);
  for(const a of [q.yaw+Math.PI,0,Math.PI*.5,Math.PI,Math.PI*1.5]){
   const {p,c,target}=cameraAt(i,a,.655,22);
   if(gate.above(p,i)||gate.trace(c.position,target,p,i))continue;
   const ray=new T.Raycaster(c.position,target.clone().sub(c.position).normalize(),.15,21.8);
   const possible=forest.filter(o=>ray.ray.intersectsBox(o.box));
   if(!possible.length)continue;poses++;
   for(const hit of ray.intersectObjects(possible.map(o=>o.mesh),false)){
    if(hit.point.y<=p.y+2.18)continue;
    hits++;
    assert.ok(guardCoverage(hit.point,c,p)<.001, 'player centre stays clear');
    if(hit.distance<3){close++;assert.ok(sceneryNearCoverage(hit.point,c,p)<.001);if(examples.length<4)examples.push({station:i,angle:a,depth:hit.distance});}
   }
  }
 }
 console.log('Actual canopy triangles across camera poses:',hits,'close:',close,'candidate poses:',poses,JSON.stringify(examples));
 assert.ok(hits>100&&close>10);
});
test('Camera-near scenery fades across the view, not just a small hole; same-level, distant and rear scenery remain solid',()=>{
 const {p,c,target}=cameraAt(435,1.15,.65,22);const right=new T.Vector3().setFromMatrixColumn(c.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(c.matrixWorld,1),forward=target.clone().sub(c.position).normalize();
 for(const aspect of [.48,1.628,2.1])for(const u of [-.95,-.5,0,.5,.95])for(const v of [-.95,0,.95]){
  const point=c.position.clone().addScaledVector(forward,1).addScaledVector(right,u*aspect*.435).addScaledVector(up,v*.435);
  assert.equal(sceneryNearCoverage(point,c,p),0,'leaves crossing the lens cannot fill screen');
 }
 const low=target.clone();low.y=p.y+1.7;
 assert.equal(sceneryNearCoverage(low,c,p),1);
 assert.equal(sceneryNearCoverage(c.position.clone().lerp(target,.6),c,p),1);
 assert.equal(sceneryNearCoverage(c.position.clone().lerp(target,1.2),c,p),1);
});
test('Actual leaf material and wind hook receive independent scenery coverage; bridge and car do not',()=>{
 const {p,c}=cameraAt(250,0,.65,22), root=new T.Group();
 const foliage=new T.MeshStandardMaterial({name:'Leaf shade 4'});leafMaterial(foliage,new T.Texture());makeNatureMotion().wind(foliage,.037);
 const road=new T.MeshStandardMaterial({name:'Scanned asphalt'}),car=new T.MeshPhysicalMaterial({name:'Runtime Scarlet'});
 root.add(new T.Mesh(geoms.get('4'),foliage),new T.Mesh(new T.BoxGeometry(),road));
 const body=new T.Mesh(new T.BoxGeometry(),car);body.name='high body';root.add(body);
 const system=createBridgeVisibility(root,tr);
 const hook=m=>{const base=m.isMeshPhysicalMaterial?T.ShaderLib.physical:T.ShaderLib.standard,shader={uniforms:{},vertexShader:base.vertexShader,fragmentShader:base.fragmentShader};m.onBeforeCompile(shader);return shader;};
 const leaf=hook(foliage),asphalt=hook(road),vehicle=hook(car);
 assert.match(leaf.fragmentShader,/#define DM_SCENERY/);assert.doesNotMatch(asphalt.fragmentShader,/#define DM_SCENERY/);assert.doesNotMatch(vehicle.fragmentShader,/#define DM_SCENERY/);
 assert.match(leaf.vertexShader,/natureTime/);assert.match(leaf.fragmentShader,/dmGuardThreshold\(\)/);
 system.update(c,p,1/60,true);assert.equal(leaf.uniforms.dmFollowEnabled.value,1);
 system.update(c,p,1/60,false);assert.equal(leaf.uniforms.dmFollowEnabled.value,0);
 assert.equal(foliage.transparent,false);assert.equal(foliage.depthWrite,true);assert.equal(foliage.blending,T.NormalBlending);
});
