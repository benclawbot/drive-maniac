import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
const {createWeatherParticlePool,createPrecipitation,rainTerminalSpeed}=await import(process.env.WEATHER_DETAIL_MODULE||'../src/weather-detail.js');
const car=(x=0,y=3,z=0,air=false)=>({x,y,z,air});
test('rain sizes have physically plausible terminal velocities; snow falls more slowly',()=>{
  assert.ok(rainTerminalSpeed(.65)>2&&rainTerminalSpeed(.65)<3);
  assert.ok(rainTerminalSpeed(3.8)>8&&rainTerminalSpeed(3.8)<9);
  let rain=createWeatherParticlePool(690),snow=createWeatherParticlePool(690);
  rain.update(0,car(),1);snow.update(0,car(),2);
  assert.ok(rain.stats.meanFall>3&&rain.stats.meanFall<8);
  assert.ok(snow.stats.meanFall>.45&&snow.stats.meanFall<1.6);
  assert.ok(rain.stats.meanFall>snow.stats.meanFall*3);
});
test('particles are world anchored and settle/catch wind; finite bounded pool and deterministic replay/season cut',()=>{
 const p=createWeatherParticlePool(690);
 p.update(0,car(),1);
 const initial=p.centers.slice(),motion=p.motion.slice();
 p.update(.01,car(0,3,.32),1);
 let unchanged=0,falls=0;
 for(let i=0;i<690;i++){
  const j=4*i;
  if(Math.abs(p.centers[j]-(initial[j]+motion[j]*.01))<.001&&Math.abs(p.centers[j+2]-(initial[j+2]+motion[j+2]*.01))<.001)unchanged++;
  if(Math.abs(p.centers[j+1]-(initial[j+1]+motion[j+1]*.01))<.001)falls++;
 }
 assert.ok(unchanged>660,'camera/car translation does not carry particles');assert.ok(falls>680,'persistent actual gravity trajectory');
 for(let i=1;i<600;i++)p.update(1/60,car(0,3,i*.4),1);
 assert.ok(p.stats.localGroundRecycles>100);assert.ok(p.stats.boundaryWraps>100);
 assert.ok(p.centers.every(Number.isFinite));assert.ok(p.motion.every((v,i)=>i%4!==3||v>=0&&v<=1));
 const avgX=Array.from({length:690},(_,i)=>p.motion[i*4]).reduce((a,b)=>a+b,0)/690;
 assert.ok(avgX>1.3&&avgX<2.2);
 p.update(0,car(),2);const fresh=createWeatherParticlePool(690);fresh.update(0,car(),2);
 assert.deepEqual(p.centers,fresh.centers);
 const before=p.centers.slice();p.update(.1,car(0,30,0,true),2);
 assert.ok(p.centers.every((v,i)=>i%4!==1||v<37),'jump never relocates rain/snow with airborne car');
 assert.ok(p.centers.some((v,i)=>i%4===1&&v<before[i]));
});
test('one existing instanced batch; no dry uploads; bounded uploads, depth and real presenting eye velocity',()=>{
 const s=new T.Scene(),fx=createPrecipitation(s,true),q=fx.quads,cam=new T.PerspectiveCamera(47,16/9,.1,260);
 const renderer={getCurrentViewport(v){v.set(0,0,1280,720);return v;}};
 assert.equal(s.children.length,1);assert.equal(q.geometry.instanceCount,360);assert.equal(q.material.forceSinglePass,true);assert.equal(q.material.depthTest,true);assert.equal(q.material.depthWrite,false);
 fx.update(.016,car(), 'rain');const v=q.geometry.attributes.wxVelocity.version;
 cam.position.set(0,20,-18);cam.updateMatrixWorld();q.onBeforeRender(renderer,s,cam);
 assert.deepEqual(q.material.uniforms.wxEyeVelocity.value.toArray(),[0,0,0]);
 fx.update(.016,car(0,3,.32),'rain');cam.position.set(0,20.032,-17.68);cam.updateMatrixWorld();q.onBeforeRender(renderer,s,cam);
 assert.ok(Math.abs(q.material.uniforms.wxEyeVelocity.value.z-20)<1e-6);assert.ok(Math.abs(q.material.uniforms.wxEyeVelocity.value.y-2)<1e-6);
 assert.equal(fx.stats.uploadedBytes,11520);assert.equal(q.geometry.attributes.wxVelocity.version,v+1);
 q.onBeforeRender(renderer,s,cam);assert.ok(Math.abs(q.material.uniforms.wxEyeVelocity.value.z-20)<1e-6);
 fx.update(.016,car(0,3,.64),'rain');cam.position.set(0,300,-100);cam.updateMatrixWorld();q.onBeforeRender(renderer,s,cam);
 assert.deepEqual(q.material.uniforms.wxEyeVelocity.value.toArray(),[0,0,0]);
 const dryVersion=q.geometry.attributes.wxPosition.version;fx.update(.016,car(),'night');
 assert.equal(q.visible,false);assert.equal(fx.stats.uploadedBytes,0);assert.equal(q.geometry.attributes.wxPosition.version,dryVersion);
 fx.update(.016,car(),'snow');assert.equal(q.material.uniforms.wxMode.value,2);assert.equal(q.visible,true);
});
