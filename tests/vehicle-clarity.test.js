import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {projectVehicleFocus,VEHICLE_CLARITY_GLSL,VEHICLE_FOCUS_LIMIT,createPostFX,supportedSceneSamples} from '../src/post-fx.js';
const camera=new T.PerspectiveCamera(48,16/9,.1,400);
camera.position.set(0,12,-12);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
test('every on-screen car is protected from motion blur, including off-centre and elevated vehicles',()=>{
 const cars=[{x:0,y:0,z:0},{x:5,y:2,z:1},{x:-5,y:0,z:1},{x:200,y:0,z:0}];
 const result=projectVehicleFocus(camera,cars);
 assert.equal(result.length,3);
 for(let i=0;i<3;i++){
  const c=cars[i],p=new T.Vector3(c.x,c.y+.6,c.z).project(camera),r=result[i];
  const x=p.x*.5+.5,y=p.y*.5+.5;
  assert.ok(x>=r.x&&x<=r.z&&y>=r.y&&y<=r.w);
 }
 assert.ok(result[1].x!==result[0].x);
 assert.equal(projectVehicleFocus(camera,cars,c=>c!==cars[1],result).length,2);
});
test('focus list has a fixed uniform budget and clipped bounds',()=>{
 const list=Array.from({length:20},()=>({x:0,y:0,z:0}));
 const rects=projectVehicleFocus(camera,list);
 assert.equal(rects.length,VEHICLE_FOCUS_LIMIT);assert.ok(rects.every(r=>r.x>=0&&r.y>=0&&r.z<=1&&r.w<=1));
});
test('clarity shader uses a clamped local reconstruction instead of unconstrained oversharpening',()=>{
 assert.match(VEHICLE_CLARITY_GLSL,/clamp\(result,lo,hi\)/);
 assert.match(VEHICLE_CLARITY_GLSL,/if\(i>=vehicleFocusCount\)break/);
});

test('actual scene target requests 4x MSAA with clamped capability and a 2x economy fallback',()=>{
 const f=createPostFX({capabilities:{maxSamples:4}},{mobile:true});
 assert.equal(f.state.msaaSamples,4);assert.equal(f.state.spatialFallback,false);
 assert.equal(f.setSamples(2),true);assert.equal(f.state.msaaSamples,2);assert.equal(f.setSamples(2),false);
 assert.equal(f.setSamples(4),true);assert.equal(f.state.msaaSamples,4);
 const fallback=createPostFX({capabilities:{maxSamples:1}},{mobile:true});
 assert.equal(fallback.state.msaaSamples,1);assert.equal(fallback.state.spatialFallback,true);
 assert.equal(fallback.setSamples(4),false);
 assert.match(VEHICLE_CLARITY_GLSL,/resolveSpatialAA/);
});

test('HDR color and depth renderbuffer sample support must intersect',()=>{
 const gl={RENDERBUFFER:1,RGBA16F:2,DEPTH_COMPONENT24:3,SAMPLES:4,getInternalformatParameter(_target,format){return format===2?new Int32Array([2]):new Int32Array([4,2]);}};
 const renderer={capabilities:{maxSamples:4},getContext:()=>gl};
 assert.equal(supportedSceneSamples(renderer,4),2);
 assert.equal(supportedSceneSamples(renderer,1),0);
 gl.getInternalformatParameter=()=>new Int32Array(0);
 assert.equal(supportedSceneSamples(renderer,4),0);
});
