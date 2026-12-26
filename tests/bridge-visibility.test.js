import test from 'node:test';import assert from 'node:assert/strict';
import * as T from 'three';import fs from 'node:fs';
import {prepareHeroRoute} from '../src/hero-route.js';
import {bridgeCandidate,fadeStep,bridgeMask,createBridgeVisibility} from '../src/bridge-visibility.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
let best;for(let i=0;i<track.n;i++)for(let j=i+80;j<track.n;j++){const a=track.samples[i],b=track.samples[j];if(Math.abs(a.y-b.y)<8)continue;const d=Math.hypot(a.x-b.x,a.z-b.z);if(!best||d<best.d)best={d,lower:a.y<b.y?a:b,upper:a.y>b.y?a:b,i,j};}
test('Camera-ray broad phase detects the true grade-separated bridge, not the road carrying the car',()=>{
 const l=best.lower,u=best.upper,eye={x:l.x,y:u.y+20,z:l.z},target={x:l.x,y:l.y+.76,z:l.z};
 assert.ok(best.d<.5);assert.ok(bridgeCandidate(track,eye,target,l.y));
 const upperEye={x:u.x,y:u.y+20,z:u.z},upperTarget={x:u.x,y:u.y+.76,z:u.z};
 assert.equal(bridgeCandidate(track,upperEye,upperTarget,u.y),false);
});
test('Fade in and out is continuous with local geometry mask and lower road stays solid',()=>{
 let f=0,prev=0;for(let i=0;i<30;i++){f=fadeStep(f,1,1/60);assert.ok(f>prev&&f<1);prev=f;}assert.ok(f>.98);
 for(let i=0;i<60;i++){f=fadeStep(f,0,1/60);assert.ok(f<prev&&f>0);prev=f;}assert.ok(f<.02);
 assert.equal(bridgeMask({x:0,y:2,z:0},{x:0,y:8,z:0},2),0);
 assert.equal(bridgeMask({x:0,y:8,z:0},{x:0,y:8,z:0},2),1);
 assert.equal(bridgeMask({x:9,y:8,z:0},{x:0,y:8,z:0},2),0);
});
test('Overhead sight cone opens on the real material without allocating ghost triangles; upper road restores',()=>{
 const l=best.lower,u=best.upper,course=new T.Group(),m=new T.MeshStandardMaterial({name:'Scanned asphalt'}),bridge=new T.Mesh(new T.PlaneGeometry(18,18),m);
 bridge.rotation.x=-Math.PI/2;bridge.position.set(u.x,u.y,u.z);course.add(bridge);
 const f=createBridgeVisibility(course,track),cam=new T.PerspectiveCamera();cam.position.set(l.x,u.y+20,l.z);cam.updateMatrixWorld();
 for(let i=0;i<50;i++)f.update(cam,l,1/60);
 assert.ok(f.state.blocked&&f.opacity>.98);assert.equal(f.overlayCount,0);assert.equal(f.materialCount,1);
 const g=bridge.geometry,index=g.index;assert.ok(bridge.visible);assert.equal(bridge.children.length,0);assert.equal(bridge.material,m);assert.equal(m.transparent,false);assert.equal(m.depthWrite,true);assert.equal(m.blending,T.CustomBlending);
 for(let i=0;i<150;i++)f.update(cam,u,1/60);
 assert.equal(f.state.blocked,false);assert.equal(f.opacity,0);assert.equal(m.blending,T.NormalBlending);assert.equal(bridge.geometry,g);assert.equal(g.index,index);assert.equal(bridge.children.length,0);assert.ok(bridge.visible);
});
