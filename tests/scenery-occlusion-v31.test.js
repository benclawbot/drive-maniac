import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {routePose} from '../src/race-engine.js';
import {createSceneryOcclusion,sceneryEligible,makeSceneryProjection,sceneryCoverage,towerSightHits} from '../src/scenery-occlusion.js';

const makeCamera=(p,az,el,dist,aspect)=>{const cam=new T.PerspectiveCamera(47,aspect,.15,600),center=new T.Vector3(p.x,p.y+.76,p.z);cam.position.copy(center).add(new T.Vector3(Math.sin(az)*Math.cos(el)*dist,Math.sin(el)*dist,Math.cos(az)*Math.cos(el)*dist));cam.lookAt(center);cam.updateMatrixWorld(true);return cam;};
const texture=new T.Texture(),landTextures={grass:texture,rock:texture,sand:texture},scan={map:texture,normalMap:texture,roughnessMap:texture};
test('all nine live circuit worlds protect only scenery, all aspects and camera azimuths',()=>{
 let count=0,checks=0;
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec),scene=new T.Scene(),world=createCircuitWorld(scene,track,spec,{foliage:texture,scan,landTextures});
  const vis=createSceneryOcclusion(scene,track);
  assert.ok(vis.state.eligibleMeshes>5,spec.id);
  assert.equal(vis.uniforms.dmSceneEnabled.value,0);
  for(const o of scene.children){if(o.isMesh&&!sceneryEligible(o))assert.ok(!o.material.userData.dmSceneryInstalled);}
  scene.traverse(o=>{if(o.isMesh&&!sceneryEligible(o))for(const m of [o.material].flat())assert.ok(!m.userData.dmSceneryInstalled,o.name);});
  for(const i of [0,130,315,610,805])for(const az of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(const aspect of [.5625,16/9]){
   const p={...routePose(track,i),progress:i},cam=makeCamera(p,az,.7,30,aspect),projection=makeSceneryProjection(track,cam,p);
   const center=new T.Vector3(p.x,p.y+.78,p.z),foreground=cam.position.clone().lerp(center,.54);
   assert.ok(sceneryCoverage(foreground,cam,projection)<.01,spec.id+' car hidden');
   const behind=center.clone().lerp(cam.position,-.35);
   assert.equal(sceneryCoverage(behind,cam,projection),1,spec.id+' background was removed');
   const ground=new T.Vector3(p.x,p.y,p.z);
   assert.equal(sceneryCoverage(ground,cam,projection),1,spec.id+' local ground');
   vis.update(cam,p,1/60,true);assert.ok(vis.state.enabled);checks++;
  }
  vis.update(makeCamera(routePose(track,0),0,.7,30,1),{...routePose(track,0),progress:0},1/60,false);
  assert.equal(vis.state.activeFamilies,0);assert.equal(vis.uniforms.dmSceneEnabled.value,0);
  count++;
 }
 assert.equal(count,9);assert.equal(checks,360);
});
test('actual Neon tower body, roof, trim, windows and lights fade as one family; full restoration on clear side',()=>{
 const spec=CIRCUITS.find(s=>s.biome==='neon'),track=makeCircuitRoute(spec),scene=new T.Scene();
 createCircuitWorld(scene,track,spec,{foliage:texture,scan,landTextures});
 const vis=createSceneryOcclusion(scene,track);assert.ok(vis.families.length>15);assert.ok(vis.families.some(f=>f.sections.length>1));
 for(const name of ['Circuit details urbanBlock|tower','Circuit details urbanBlock|towerBrick','Circuit details box|towerTrim','Circuit details urbanPane|officeWindow','Circuit details box|urbanParapet','Circuit details box|urbanRoof','Circuit details box|neonLight']){
  const o=scene.getObjectByName(name);assert.ok(o?.material.userData.dmSceneryInstalled,name);
 }
 let obstructed=0,cameraInside=0,clear=0,first=null;
 for(let i=0;i<track.n;i+=9){
  const p={...routePose(track,i),progress:i};
  for(const az of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(const aspect of [.5625,16/9])for(const elevation of [.38,.62,.9])for(const distance of [15,25,38]){
   const cam=makeCamera(p,az,elevation,distance,aspect),pr=makeSceneryProjection(track,cam,p),hits=towerSightHits(vis.families,cam.position,pr);
   if(!hits.length){clear++;continue;}
   obstructed++;if(hits[0].d===0)cameraInside++;
   if(!first)first={cam,p,hits};
  }
 }
 assert.ok(clear>50);
 // A new authoring setback intentionally removes many default occlusions;
 // still exercise the exact body of an actual tower from inside it.
 if(!first){const f=vis.families[0],eye=f.body.getCenter(new T.Vector3());let best=Infinity,p;for(let i=0;i<track.n;i++){const q={...routePose(track,i),progress:i},d=Math.hypot(q.x-eye.x,q.z-eye.z);if(d<best){p=q;best=d;}}const cam=makeCamera(p,0,.62,25,.5625);cam.position.copy(eye);cam.lookAt(p.x,p.y+.76,p.z);cam.updateMatrixWorld(true);const hits=towerSightHits(vis.families,cam.position,makeSceneryProjection(track,cam,p));assert.ok(hits.length&&hits[0].d===0);first={cam,p,hits};}
 const {cam,p,hits}=first;
 for(let i=0;i<40;i++)vis.update(cam,p,1/60,true);
 let target=hits[0].f;
 assert.ok(target.fade>.999);assert.ok(vis.state.activeFamilies>0);
 const fam=vis.uniforms.dmSceneBoxMin.value[0],max=vis.uniforms.dmSceneBoxMax.value[0];
 assert.ok(fam.w>.999&&fam.x<=target.body.min.x&&max.y-target.body.max.y>=2.5);
 const clearCam=makeCamera(p,0,Math.PI*.5,25,.56);
 assert.equal(towerSightHits(vis.families,clearCam.position,makeSceneryProjection(track,clearCam,p)).length,0);
 vis.update(clearCam,p,1/60,true);assert.ok(target.fade>0&&target.fade<1);
 for(let i=0;i<90;i++)vis.update(clearCam,p,1/60,true);
 assert.equal(target.fade,0);assert.equal(vis.state.activeFamilies,0);
 console.log('actual Neon towers',vis.families.length,'occluded views',obstructed,'camera inside tower',cameraInside,'clear views',clear);
});
test('shared material cannot affect road, transparent scenery uses alpha only, and composing a prior hook keeps it intact',()=>{
 const track=makeCircuitRoute(CIRCUITS[1]),root=new T.Group(),m=new T.MeshStandardMaterial(),geo=new T.BoxGeometry();
 m.onBeforeCompile=s=>s.vertexShader='// original hook\n'+s.vertexShader;
 const road=new T.Mesh(geo,m);road.name='Complete drivable closed course';root.add(road);
 const tower=new T.Mesh(geo,m);tower.name='Circuit details box|tower';root.add(tower);
 const transparent=new T.Mesh(geo,new T.MeshStandardMaterial({transparent:true}));transparent.name='Crafted landmark box|glass';root.add(transparent);
 createSceneryOcclusion(root,track);
 assert.notEqual(tower.material,m);assert.equal(road.material,m);assert.ok(!m.userData.dmSceneryInstalled);
 for(const o of [tower,transparent]){
  const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};o.material.onBeforeCompile(s);
  assert.match(s.vertexShader,/dmSceneP=vec4/);assert.match(s.fragmentShader,/float dmSceneCover/);assert.ok(s.uniforms.dmSceneEnabled);
  if(o===tower)assert.match(s.vertexShader,/original hook/);else assert.match(s.fragmentShader,/gl_FragColor.a\*=dmSceneVisibility/);
 }
});
