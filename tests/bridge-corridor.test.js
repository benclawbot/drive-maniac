import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {createBridgeVisibility,createBridgeFootprint} from '../src/bridge-visibility.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose} from '../src/race-engine.js';
const tr=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
// The terrain is the shipping GLB, not a flat test plane. No embedded artwork
// or texture decoders are needed to exercise its exact positions + triangles.
function exportedTerrain(){
 const b=fs.readFileSync(new URL('../assets/runtime/hero-course-ao.glb',import.meta.url)),size=b.readUInt32LE(12),data=JSON.parse(b.subarray(20,20+size)),bin=28+size;
 const node=data.nodes.find(n=>/Sculpted connected cliff terraces/i.test(n.name)),prim=data.meshes[node.mesh].primitives[0];
 function attribute(id,vector){
  const a=data.accessors[id],v=data.bufferViews[a.bufferView],start=(v.byteOffset||0)+(a.byteOffset||0)+bin;
  const ar=new (a.componentType===5126?Float32Array:a.componentType===5123?Uint16Array:Uint32Array)(a.count*vector);
  for(let i=0;i<a.count;i++)for(let c=0;c<vector;c++){const q=start+i*(v.byteStride||ar.BYTES_PER_ELEMENT*vector)+c*ar.BYTES_PER_ELEMENT;ar[i*vector+c]=a.componentType===5126?b.readFloatLE(q):a.componentType===5123?b.readUInt16LE(q):b.readUInt32LE(q);}return new T.BufferAttribute(ar,vector);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',attribute(prim.attributes.POSITION,3));g.setIndex(attribute(prim.indices,1));
 const m=new T.MeshStandardMaterial({name:'Hero terrain vertex color',side:T.DoubleSide});const o=new T.Mesh(g,m);o.name=node.name;return o;
}
const terrain=exportedTerrain(),root=new T.Scene();root.add(terrain);
const deco=new T.InstancedMesh(new T.BoxGeometry(.8,.8,.8),new T.MeshStandardMaterial(),1);deco.name='Upper road trackside props';root.add(deco);
const car=new T.InstancedMesh(new T.BoxGeometry(2,1.5,3.85),new T.MeshPhysicalMaterial(),1);car.name='high body';root.add(car);
const phaseMat=new T.MeshPhysicalMaterial({name:'Scanned asphalt'});phaseMat.onBeforeCompile=s=>{s.fragmentShader='varying vec3 roadFrame;\n'+s.fragmentShader;};
const road=new T.Mesh(new T.PlaneGeometry(9.4,25),phaseMat);root.add(road);
const f=createBridgeVisibility(root,tr);
function program(m){const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};m.onBeforeCompile(s);return s;}
const programTerrain=program(terrain.material),U=programTerrain.uniforms;
function position(i,yaw,elev,d,lateral=0){
 const p={...routePose(tr,i,lateral),progress:i,lateral},center=new T.Vector3(p.x,p.y+.76,p.z),c=new T.PerspectiveCamera(47,2.17,.15,420);
 const a=yaw*Math.PI/180,h=elev*Math.PI/180;c.position.copy(center).add(new T.Vector3(d*Math.sin(a)*Math.cos(h),d*Math.sin(h),d*Math.cos(a)*Math.cos(h)));c.lookAt(center);c.updateMatrixWorld(true);return {p,center,c};
}
const settle=(c,p,on=true,n=120)=>{for(let i=0;i<n;i++)f.update(c,p,1/60,on);};
const smooth=(a,b,v)=>{const x=Math.max(0,Math.min(1,(v-a)/(b-a)));return x*x*(3-2*x);};
// Evaluate the published GLSL equations on real occluder fragment points and
// the actual uniforms. The browser gallery separately validates rendered pixels.
function coverage(v,c,floor=.08){
 const mv=v.clone().applyMatrix4(c.matrixWorldInverse),iz=-1/mv.z,qx=mv.x*iz,qy=mv.y*iz,open=U.dmBridgeOpen.value,outer=U.dmBridgeWidth.value,inner=Math.max(0,outer-1.45);
 if(open<=.001)return 1;let pass=1;
 for(let i=0;i<3;i++){const a=U.dmBridgeSeg.value[i],d=U.dmBridgeDelta.value[i],il=U.dmBridgeInv.value.getComponent(i);if(il<0)continue;
  const x=qx-a.x,y=qy-a.y,t=Math.max(0,Math.min(1,(x*d.x+y*d.y)*il)),d2=(x-t*d.x)**2+(y-t*d.y)**2,invz=a.z+t*d.z,h=v.y*invz-a.w-t*d.w;
  if(-mv.z*invz>1.008||h<=floor*invz)continue;
  const k=(1-smooth((inner*invz)**2,(outer*invz)**2,d2))*smooth(floor*invz,(floor+.48)*invz,h)*smooth(0,.70,open);
  pass=Math.min(pass,1-k);
 }return pass;
}
test('Real oblique camera failure: exported terrain lies between camera and player; its fragment is removed',()=>{
 const {p,center,c}=position(521,65,25,22*1.02);
 const ray=new T.Raycaster(c.position,center.clone().sub(c.position).normalize(),.1,c.position.distanceTo(center)-.12);
 const hits=ray.intersectObject(terrain,false);assert.ok(hits.length>=1);
 settle(c,p);assert.equal(f.state.blocked,true);assert.equal(f.state.reason,'foreground terrain/structure');assert.equal(coverage(hits[0].point,c),0);
 assert.equal(f.overlayCount,0);assert.equal(f.materialCount,4);
});
test('Route-shaped view keeps a full-width lower lane clear over hand-held orbit/zoom and removes only foreground',()=>{
 for(const [az,elev,dist,lateral] of [[28,79,24,0],[65,25,22,-1],[145,50,31,1.3],[12,62,46,1],[215,70,36,0]]){
  const {p,c}=position(521,az,elev,dist,lateral);settle(c,p);assert.ok(f.opacity>.99);
  // Both edges ahead and behind, not just a ray to the car roof.
  for(const dm of [-9,0,8,17,24]){
   for(const edge of [-3.0,0,3.0]){
    const a=routePose(tr,521+dm*tr.n/tr.length,edge);const level=new T.Vector3(a.x,a.y,a.z);assert.equal(coverage(level,c,1.16),1);
    const primary=level.clone();primary.y+=.65;const coverPoint=c.position.clone().lerp(primary,.40);assert.ok(coverage(coverPoint,c)<.04,`inside lane ${az}/${elev}/${dm}/${edge}`);
   }
  }
  const behind=new T.Vector3(p.x,p.y+1,p.z).sub(c.position).multiplyScalar(1.5).add(c.position);
  assert.equal(coverage(behind,c),1,'objects behind the player are never cut');
 }
});
test('V10 circular road station survives composition, unlike interpolating progress across the start seam',()=>{
 const roadS=program(phaseMat);assert.match(roadS.fragmentShader,/#define DM_BRANCH_PHASE/);assert.match(roadS.fragmentShader,/dot\(roadFrame.yz,dmBridgePhase.xy\)/);assert.match(roadS.vertexShader,/#include <project_vertex>\s*dmBridgePos/);
 assert.match(program(car.material).fragmentShader,/#define DM_FLOOR 2\.12/);
 const {p,c}=position(521,50,74,32);settle(c,p);
 assert.ok(U.dmBridgePhase.value.x*Math.cos(521/tr.n*Math.PI*2)+U.dmBridgePhase.value.y*Math.sin(521/tr.n*Math.PI*2)>U.dmBridgePhase.value.z);
 assert.ok(U.dmBridgePhase.value.x*Math.cos(997/tr.n*Math.PI*2)+U.dmBridgePhase.value.y*Math.sin(997/tr.n*Math.PI*2)<U.dmBridgePhase.value.z);
 const up=position(997,140,68,30);settle(up.c,up.p);assert.equal(f.opacity,0);assert.equal(terrain.material.blending,T.NormalBlending);
});
test('Overview does not erase the circuit and the broad phase is throttled while stopped',()=>{
 const t=position(521,28,79,24);settle(t.c,t.p);const n=f.state.tests;settle(t.c,t.p,true,120);
 assert.ok(f.state.tests-n<32&&f.state.tests-n>15);settle(t.c,t.p,false);assert.equal(f.opacity,0);
});

test('Direct deck footprint remains exact; exposed waterfall and upper road do not open a corridor',()=>{
 const gate=createBridgeFootprint(tr);
 const genuinelyUnder=[512,521,530];
 for(const i of genuinelyUnder)assert.ok(gate.above(routePose(tr,i,0),i),`lower crossing ${i}`);
 for(const i of [0,294,315,318,321,324,340,492,500,534,535,550,997]){
  assert.equal(gate.above(routePose(tr,i,0),i),null,`not underneath at ${i}`);
 }
 const bridge=position(521,65,25,22);settle(bridge.c,bridge.p);assert.ok(f.opacity>.99&&f.state.underBridge);
 // The pictured exposed waterfall poses previously triggered the old terrain
 // proximity heuristic. A real bridge exit must clear the cutaway immediately.
 const checks=[[315,45,38,-3],[321,180,38,0],[324,90,38,0],[997,65,25,0]];
 for(const [i,yaw,elev,lat] of checks){const v=position(i,yaw,elev,30,lat);const count=f.state.tests;f.update(v.c,v.p,1/60);assert.equal(f.state.underBridge,false);assert.equal(f.state.blocked,false);assert.equal(f.opacity,0);assert.equal(f.state.tests,count);assert.equal(terrain.material.blending,T.NormalBlending);}
});
test('Full course orbit sweep: outside deck footprint an extended corridor requires exact elevated sightline',()=>{
 const gate=createBridgeFootprint(tr);let outside=0,under=0;
 for(let i=0;i<tr.n;i+=4)for(const lateral of [-3,0,3]){
  const p=routePose(tr,i,lateral),deck=gate.above(p,i);
  if(deck){under++;continue;}
  for(const yaw of [45,180,315]){const v=position(i,yaw,38,30,lateral);f.update(v.c,v.p,.1);assert.equal(f.state.underBridge,false);if(f.opacity>0)assert.ok(f.state.upperSightline);outside++;}
 }
 assert.ok(outside>2000&&under>15);
});
test('The full corridor appears gradually even at the near deck edge; only verified sightlines remain after exit',()=>{
 const entry=position(505,28,79,24);settle(entry.c,entry.p);
 assert.equal(f.state.underBridge,true);assert.ok(f.state.deckClearance<.1);assert.ok(f.opacity>.99);
 const center=position(521,28,79,24);settle(center.c,center.p);assert.ok(f.opacity>.99);
 const exit=position(534,28,79,24);f.update(exit.c,exit.p,1/60);assert.equal(f.state.underBridge,false);if(f.opacity>0)assert.ok(f.state.upperSightline);
});
test('Approach at station 485 reveals actual obstructed lower lane before the car itself reaches the bridge',()=>{
 const {p,c}=position(485,0,.8*180/Math.PI,38),gate=createBridgeFootprint(tr);c.aspect=390/820;c.updateProjectionMatrix();c.updateMatrixWorld(true);
 const center=new T.Vector3(p.x,p.y+.58,p.z);assert.equal(gate.above(p,485),null);assert.equal(gate.trace(c.position,center,p,485),null,'old car-center-only rule misses this overlap');
 settle(c,p);assert.ok(f.state.upperSightline&&f.opacity>.99);let hits=0;
 for(let m=-9;m<=30;m+=2)for(const edge of [-3,0,3]){
  const q=routePose(tr,485+m*tr.n/tr.length,edge),target=new T.Vector3(q.x,q.y+.58,q.z);const ndc=target.clone().project(c);
  if(Math.abs(ndc.x)>.95||Math.abs(ndc.y)>.95)continue;
  const hit=gate.trace(c.position,target,p,485);if(!hit)continue;
  const fragment=c.position.clone().addScaledVector(target.clone().sub(c.position).normalize(),hit.distance);
  assert.ok(coverage(fragment,c,1.8)<.05,`occluded lane at ${m}m, edge ${edge}`);hits++;
 }
 assert.ok(hits>=6,`only ${hits} actual obstructed visible road samples`);
});
