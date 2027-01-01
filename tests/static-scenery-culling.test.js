import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createStaticSceneryCulling,sceneryBatchEligible} from '../src/static-scenery-culling.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {collectTowerFamilies} from '../src/scenery-occlusion.js';
import {routePose} from '../src/race-engine.js';

const pv=new T.Matrix4(),frustum=c=>new T.Frustum().setFromProjectionMatrix(pv.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse),c.coordinateSystem,c.reversedDepth);
const sunFor=scene=>{const sun=new T.DirectionalLight();sun.castShadow=true;sun.position.set(-80,46,39);Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,near:1,far:220});sun.shadow.camera.updateProjectionMatrix();scene.add(sun,sun.target);return sun;};
function cameraAt(track,index,az=.52,elevation=1.03,d=22,aspect=16/9,fov=47){
 const p=routePose(track,index),cam=new T.PerspectiveCamera(fov,aspect,.15,420),center=new T.Vector3(p.x,p.y+.76,p.z);
 cam.position.copy(center).add(new T.Vector3(Math.sin(az)*Math.cos(elevation)*d,Math.sin(elevation)*d,Math.cos(az)*Math.cos(elevation)*d));cam.lookAt(center);cam.updateMatrixWorld(true);return {cam,center};
}
const tex=Object.fromEntries(['plaster','brick','brickAlt','wood','metal','pavers','roof','grass','rock','sand'].flatMap(k=>[[k,new T.Texture()],[k+'Normal',new T.Texture()],[k+'Arm',new T.Texture()]]));
const mx=new T.Matrix4(),box=new T.Box3(),hash=new Map(),av=new T.Vector3(),bv=new T.Vector3();
function audit(batch,views){
 const {o,source,colors,ids,n}=batch;
 const selected=new Set();let bytes=0;
 for(let i=0;i<o.count;i++){
  const j=ids[i];assert.ok(!selected.has(j)&&j<n);selected.add(j);
  for(let k=0;k<16;k++)assert.equal(o.instanceMatrix.array[16*i+k],source[16*j+k]);
  if(colors)for(let k=0;k<3;k++)assert.equal(o.instanceColor.array[3*i+k],colors[3*j+k]);
  bytes+=colors?76:64;
 }
 for(let j=0;j<n;j++){
  mx.fromArray(source,j*16).premultiply(o.matrixWorld);box.copy(o.geometry.boundingBox).applyMatrix4(mx);
  if(views.some(f=>f.intersectsBox(box)))assert.ok(selected.has(j),'omitted a visible/shadow caster instance on '+o.name);
 }
 return bytes;
}
test('actual authored Neon buildings preserve complete geometry, color and all visible and active shadow-frustum instances under immediate orbit cuts',()=>{
 let checked=0,frames=0,before=0,after=0,drawBefore=0,drawAfter=0;
 for(const mobile of [false,true]){
  const scene=new T.Scene(),spec=CIRCUITS.find(s=>s.id==='neon'),track=makeCircuitRoute(spec);
  const world=createCircuitWorld(scene,track,spec,{landTextures:tex,mobile,skipLightingBake:true}),c=world.staticCulling,sun=sunFor(scene);
  assert(c.batches.length>20);assert(c.state.instances>20000);
  const families=collectTowerFamilies(scene);
  const settings={enabled:true,autoUpdate:false,needsUpdate:false,type:T.PCFShadowMap},renderer={shadowMap:settings};
  for(let i=0;i<track.n;i+=25)for(const [az,elev,d,aspect] of [[0,1.03,22,16/9],[Math.PI,.65,38,390/844],[1.57,.43,11,16/9]]){
   const {cam,center}=cameraAt(track,i,az,elev,d,aspect,frames%2?62:47);settings.needsUpdate=frames%4===0;
   sun.target.position.copy(center);sun.position.copy(center).add(new T.Vector3(-80,46,39));scene.updateMatrixWorld(true);
   scene.onBeforeRender(renderer,scene,cam,null);
   const view=frustum(cam),shade=sun.shadow.getFrustum();
   for(const b of c.batches){
    const views=b.o.castShadow&&settings.needsUpdate?[view,shade]:[view];audit(b,views);checked+=b.n;
    before+=b.n*b.t;after+=b.o.count*b.t;drawBefore++;drawAfter+=b.o.count>0?1:0;
   }
   const old=c.batches.map(b=>b.o.instanceMatrix.version);scene.onBeforeRender(renderer,scene,cam,null);
   assert.deepEqual(c.batches.map(b=>b.o.instanceMatrix.version),old,'stationary camera must not reupload instance data');
   assert.equal(c.state.changedBatches,0);frames++;
  }
  // The existing visibility system is initialized before first render and
  // must retain all exact tower body metadata; the culler never edits its data.
  assert(families.length>100);assert(families.every(f=>f.sections.length>0));
 }
 console.log({frames,checked,before,after,drawBefore,drawAfter});
 assert(after<before*.30);assert(drawAfter<drawBefore);
});
test('unsupported cameras/lights and moved groups fail open; VSM receivers keep conservative shadow casters',()=>{
 const scene=new T.Scene(),group=new T.Group();scene.add(group);
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),128);mesh.name='Circuit details box|towerTrim';mesh.castShadow=false;mesh.receiveShadow=true;
 const matrix=new T.Matrix4();for(let i=0;i<mesh.count;i++)mesh.setMatrixAt(i,matrix.makeTranslation(i*2,2,0));
 mesh.computeBoundingSphere();group.add(mesh);const sun=sunFor(scene);
 let prior=0;scene.onBeforeRender=()=>prior++;const c=createStaticSceneryCulling(group,scene);
 const cam=new T.PerspectiveCamera(47,1,.15,70);cam.position.set(15,20,0);cam.lookAt(15,0,0);cam.updateMatrixWorld(true);scene.updateMatrixWorld(true);
 let sm={enabled:true,autoUpdate:true,type:T.PCFShadowMap};scene.onBeforeRender({shadowMap:sm},scene,cam,null);const count=mesh.count;assert(count<128&&count>0);assert.equal(prior,1);
 sm.type=T.VSMShadowMap;scene.onBeforeRender({shadowMap:sm},scene,cam,null);assert(mesh.count>count);audit(c.batches[0],[frustum(cam),sun.shadow.getFrustum()]);
 const point=new T.PointLight();point.castShadow=true;scene.add(point);scene.onBeforeRender({shadowMap:sm},scene,cam,null);assert.equal(mesh.count,128);
 point.castShadow=false;sm.enabled=false;scene.onBeforeRender({shadowMap:sm},scene,cam,null);assert.equal(mesh.count,count);
 group.position.x=10;scene.updateMatrixWorld(true);scene.onBeforeRender({shadowMap:sm},scene,cam,null);assert.equal(mesh.count,128);
 group.position.x=0;scene.updateMatrixWorld(true);scene.onBeforeRender({shadowMap:sm},scene,new T.ArrayCamera(),null);assert.equal(mesh.count,128);
});
test('excludes moving/deformed/transparent/protected road and car geometry',()=>{
 const g=new T.BoxGeometry(),m=new T.MeshStandardMaterial(),o=new T.InstancedMesh(g,m,128);o.name='Crafted landmark box|metal';assert(sceneryBatchEligible(o));
 o.name='Elevated crossing road deck';assert(!sceneryBatchEligible(o));o.name='Circuit details box|tower';o.material.transparent=true;assert(!sceneryBatchEligible(o));o.material.transparent=false;o.material.displacementMap=new T.Texture();assert(!sceneryBatchEligible(o));o.material.displacementMap=null;o.instanceMatrix.setUsage(T.DynamicDrawUsage);assert(!sceneryBatchEligible(o));
});
