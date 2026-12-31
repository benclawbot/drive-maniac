import test from 'node:test';import assert from 'node:assert/strict';
import {resolutionLimits,resolutionStep,classifyFrame,playerLod,vehicleLod} from '../src/render-resolution.js';
test('High density portrait phone renders substantially more actual pixels, within budget',()=>{
 const p=resolutionLimits(390,820,2.37,true,'auto');
 assert.ok(p.start>1.45&&p.ceiling>1.8);assert.ok(390*820*p.start**2<=900001);assert.ok(390*820*p.ceiling**2<=1650001);
 let r=p.start;for(let i=0;i<20;i++)r=resolutionStep(r,p,1);assert.equal(r,p.ceiling);
 for(let i=0;i<40;i++)r=resolutionStep(r,p,-1);assert.equal(r,p.floor);assert.ok(r>=.85);
});
test('Refresh locked 60Hz is healthy; a 45fps-class frame demands relief but hysteresis is neutral between',()=>{
 assert.equal(classifyFrame(1000/60),'healthy');assert.equal(classifyFrame(19.5),'hold');assert.equal(classifyFrame(26),'slow');
});
test('Same-area rotation does not move the pixel budget; benchmark remains exactly 75% CSS',()=>{
 assert.deepEqual(resolutionLimits(390,820,2.37,true),resolutionLimits(820,390,2.37,true));assert.deepEqual(resolutionLimits(390,820,2.37,true,'benchmark'),{floor:.75,start:.75,ceiling:.75});
});
test('Low profile explicitly bounds mobile workload; only a visible player avoids the cheapest LOD',()=>{
 const r=resolutionLimits(390,820,2.37,true,'low');assert.ok(r.ceiling**2*390*820<=520001);assert.equal(r.start,r.ceiling);
 assert.equal(playerLod('distant',35),'medium');assert.equal(playerLod('distant',20),'distant');assert.equal(playerLod('high',220),'high');
});
test('V37 reserves ultra-detailed opponent mesh for genuinely close screen footprints, without altering player thresholds',()=>{
 const original=(px,prev)=>playerLod(px>(prev==='high'?150:185)?'high':px>(prev==='far'?115:136)?'far':px>(prev==='medium'?74:85)?'medium':'distant',px);
 for(const prev of ['high','far','medium','distant',undefined])for(let px=0;px<=400;px++)assert.equal(vehicleLod(px,prev,true),original(px,prev));
 assert.equal(vehicleLod(220,'far',false),'far');assert.equal(vehicleLod(266,'far',false),'high');
 assert.equal(vehicleLod(220,'high',false),'high');assert.equal(vehicleLod(214,'high',false),'far');
 assert.equal(vehicleLod(265,'far',false),'far');assert.equal(vehicleLod(136,'far',false),'far');
});

test('native presentation remains sharp while adaptive scene budget changes',async()=>{
 const {presentationRatio,projectedVehiclePixels}=await import('../src/render-resolution.js');
 const w=1956,h=1021,limits=resolutionLimits(w,h,1,false);
 assert.equal(limits.floor,.72);assert.equal(limits.start,.88);
 for(const scene of [.72,.8,.88,1]) assert.equal(presentationRatio(w,h,1,false,scene),1);
 assert.equal(presentationRatio(w,h,1,false,.60,'low'),.60);
 assert.equal(presentationRatio(w,h,1,false,.75,'benchmark'),.75);
 assert.ok(presentationRatio(3840,2160,1,false,resolutionLimits(3840,2160).floor)**2*3840*2160<=2560001);
 const px=projectedVehiclePixels(h,h,12,3.8,45,false,true);
 assert.ok(px>300);assert.equal(vehicleLod(px,undefined,true),'high');
 assert.equal(projectedVehiclePixels(820,410,12,3.8,45,true,false),projectedVehiclePixels(410,410,12,3.8,45,true,false));
});
