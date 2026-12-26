import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import * as T from 'three';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose} from '../src/race-engine.js';
import {guardCoverage,guardProjection,createBridgeFootprint,createBridgeVisibility} from '../src/bridge-visibility.js';
const tr=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
const foot=createBridgeFootprint(tr),vec=(s,o)=>new T.Vector3(s.x+s.nx*o,s.y+(s.bank||0)*o,s.z+s.nz*o),half=tr.width*.5;
const triangles=tr.samples.flatMap((a,i)=>{const b=tr.samples[(i+1)%tr.n],q=[vec(a,-half),vec(a,half),vec(b,half),vec(b,-half)];return [{i,q:[q[0],q[1],q[2]]},{i,q:[q[0],q[2],q[3]]}]});
function cameraAt(p,az,elev,dist){const c=new T.PerspectiveCamera(47,411/807,.15,420),target=new T.Vector3(p.x,p.y+.8,p.z),a=az*Math.PI/180,e=elev*Math.PI/180;c.position.copy(target).add(new T.Vector3(dist*Math.sin(a)*Math.cos(e),dist*Math.sin(e),dist*Math.cos(a)*Math.cos(e)));c.lookAt(target);c.updateMatrixWorld(true);return {c,target};}
test('Actual elevated-road geometry occludes the car before and after the physical bridge footprint: safety cone reveals every center ray',()=>{
 let count=0,oldFails=0;const hit=new T.Vector3();
 for(let i=0;i<tr.n;i+=3){const p=routePose(tr,i,0),deck=foot.above(p,i);for(let az=0;az<360;az+=30){
  const {c,target}=cameraAt(p,az,38,22),ray=new T.Ray(c.position,target.clone().sub(c.position).normalize()),g=guardProjection(c,p);
  for(const q of triangles){const delta=Math.abs(q.i-i);if(Math.min(delta,tr.n-delta)<tr.n*28/tr.length)continue;const h=ray.intersectTriangle(...q.q,false,hit);if(!h||h.distanceTo(c.position)>=21.8||h.y-p.y<2.18)continue;
    assert.ok(foot.trace(c.position,target,p,i),'indexed precise upper deck intersection');assert.ok(guardCoverage(h,c,p,g)<.001,`sample ${i}, heading ${az}, deck ${q.i}`);count++;if(!deck)oldFails++;
  }
 }}
 console.log('Elevated intercepted road triangles:',count,'outside footprint:',oldFails);assert.ok(count>100&&oldFails>75);
});
test('Same-level road/curbs, car body, terrain behind the target and scenery away from the car stay opaque throughout all camera angles',()=>{
 let count=0;for(let i=0;i<tr.n;i+=9){const p=routePose(tr,i,0);for(let az=0;az<360;az+=45){const {c,target}=cameraAt(p,az,38,22),g=guardProjection(c,p);
  for(const offset of [-3,0,3])for(const y of [0,.45,1,1.7]){const q=routePose(tr,i,offset);assert.equal(guardCoverage(new T.Vector3(q.x,p.y+y,q.z),c,p,g),1);count++;}
  const behind=c.position.clone().lerp(target,1.3);behind.y=p.y+4; // independently check a point on the sight ray behind the target
  const behindRay=c.position.clone().lerp(target,1.1);assert.equal(guardCoverage(behindRay,c,p,g),1);
  const side=new T.Vector3(0,0,0).setFromMatrixColumn(c.matrixWorld,0).multiplyScalar(12).add(c.position.clone().lerp(target,.5));assert.equal(guardCoverage(side,c,p,g),1);
 }}
 assert.ok(count>9000);
});
test('Full car silhouette stays clear at close zoom and steep/low camera angles; mask is spatially smooth',()=>{
 for(const a of [0,45,90,155,225,300])for(const e of [22,40,60,85])for(const d of [9,22,44]){
  const p=routePose(tr,459,0),{c,target}=cameraAt(p,a,e,d),g=guardProjection(c,p);
  const rayTarget=target.clone().add(new T.Vector3(1.1,0,1.75));const h=c.position.clone().lerp(rayTarget,.3);
  if(h.y>=p.y+2.18)assert.ok(guardCoverage(h,c,p,g)<.04);
  const right=new T.Vector3().setFromMatrixColumn(c.matrixWorld,0),mid=c.position.clone().lerp(target,.5);
  if(mid.y<=p.y+2.18)continue;
  const point=mid.clone().addScaledVector(right,3.3*g.w*(-mid.clone().applyMatrix4(c.matrixWorldInverse).z));
  const alpha=guardCoverage(point,c,p,g);assert.ok(alpha>0&&alpha<1);
 }
});
test('GPU safety cone is enabled only in chase/follow and no additional scene meshes or passes are created',()=>{
 const root=new T.Group(),m=new T.MeshStandardMaterial({name:'Scanned asphalt'});root.add(new T.Mesh(new T.BoxGeometry(2,2,2),m));
 const f=createBridgeVisibility(root,tr),p=routePose(tr,459,0),{c}=cameraAt(p,270,38,22);
 const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};m.onBeforeCompile(s);
 f.update(c,p,1/60,true);assert.equal(f.state.sightGuard,true);assert.equal(f.state.underBridge,false);assert.equal(f.state.upperSightline,true);assert.equal(s.uniforms.dmGuardEnabled.value,1);assert.match(s.fragmentShader,/dmGuardThreshold/);assert.match(s.fragmentShader,/#define DM_FLOOR 1\.8/);assert.equal(root.children.length,1);assert.equal(f.overlayCount,0);
 f.update(c,p,1/60,false);assert.equal(f.state.sightGuard,false);assert.equal(s.uniforms.dmGuardEnabled.value,0);
});
