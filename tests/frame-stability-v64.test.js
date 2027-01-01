import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {GpuFrameGate,consumeFixedSteps,FramePresentationClock} from '../src/frame-stability-v64.js';
import {CacheVerificationLimiter,verifiedAssetResponse} from '../src/asset-cache.js';
import {DT} from '../src/physics.js';

function fixture(){let lost=false,ready=false,failed=false,id=0,deleteCount=0,ffff=0;
 const gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,WAIT_FAILED:5,isContextLost:()=>lost,
 fenceSync:()=>++id,clientWaitSync:(f,flags,timeout)=>{assert.equal(flags,0);assert.equal(timeout,0);return failed?5:ready?2:4;},
 deleteSync:()=>deleteCount++,flush:()=>ffff++};
 return {gl,get deletes(){return deleteCount},get flushes(){return ffff},set ready(v){ready=v},set lost(v){lost=v},set failed(v){failed=v}};
}
test('bounded GPU queue skips a congested frame without waiting; frees completed fences',()=>{
 const f=fixture(),g=new GpuFrameGate({maxPending:2,stallMs:1000});
 assert.equal(g.ready(f.gl,0),'render');g.submit(f.gl,0);assert.equal(g.ready(f.gl,16),'render');g.submit(f.gl,16);
 assert.equal(g.ready(f.gl,32),'skip');assert.equal(g.status.pending,2);assert.equal(g.status.skipped,1);assert.equal(f.flushes,2);
 f.ready=true;assert.equal(g.ready(f.gl,48),'render');assert.equal(g.status.pending,0);assert.equal(f.deletes,2);
});
test('uncompleted GPU work detects a true stall and context loss, reset makes recovery bounded',()=>{
 const f=fixture(),g=new GpuFrameGate({stallMs:1000});g.ready(f.gl,0);g.submit(f.gl,0);g.submit(f.gl,16);
 assert.equal(g.ready(f.gl,1100),'stalled');f.lost=true;assert.equal(g.ready(f.gl,1200),'lost');
 f.lost=false;g.reset(f.gl);assert.equal(f.deletes,2);assert.equal(g.ready(f.gl,1400),'render');
 f.failed=true;g.submit(f.gl,1400);assert.equal(g.ready(f.gl,1416),'render');assert.equal(g.status.enabled,false);
 g.reset(f.gl);assert.equal(g.status.enabled,true);
});
test('unsupported GPU sync APIs fail open rather than freeze',()=>{const g=new GpuFrameGate();assert.equal(g.ready({},1),'render');g.submit({},2);assert.equal(g.status.pending,0);});
test('60 and 30 FPS fixed-step simulation still advances every expected tick',()=>{
 for(const rate of [60,30,120]){let a=0,n=0,dropped=0;for(let f=0;f<rate*10;f++){const r=consumeFixedSteps(a,1/rate,DT,()=>{n++;return false;},{now:()=>0});a=r.remainder;dropped+=r.dropped;}
 assert.equal(n,Math.round(10/DT));assert.ok(dropped<1e-8);assert.ok(a<DT);}
});
test('long hitches and expensive tick bursts cannot create runaway catch-up work',()=>{
 let n=0,t=0;const slow=consumeFixedSteps(0,.75,DT,()=>{n++;t+=4;return false;},{now:()=>t});
 assert.equal(n,2);assert.ok(slow.remainder<=DT);assert.ok(slow.dropped>.5);
 n=0;const cheap=consumeFixedSteps(0,.75,DT,()=>{n++;return false;},{now:()=>0});assert.equal(n,8);assert.ok(cheap.dropped>.5);
 const stop=consumeFixedSteps(0,DT*6,DT,()=>true,{now:()=>0});assert.equal(stop.steps,1);assert.equal(stop.remainder,0);assert(stop.finished);
});
test('frame clock measures presented-frame intervals, not faster skipped RAF ticks',()=>{
 const c=new FramePresentationClock();c.presented(0);for(let i=1;i<=60;i++){if(i%2===0)c.presented(i*16.667);else assert.ok(c.estimate(i*16.667)>0);}
 assert.ok(c.ms>31&&c.ms<34);assert.ok(c.estimate(2000)>=100);c.reset();assert.equal(c.estimate(5000),16.7);
});
test('background cache verification is strictly bounded and saturated responses are not cloned',async()=>{
 const body=new Uint8Array([1,2,3,4]),sha=createHash('sha256').update(body).digest('hex'),g=new CacheVerificationLimiter(2,1024);
 let release=[],puts=0,clones=0;const cache={put:async()=>{puts++;await new Promise(r=>release.push(r));}};
 const make=()=>{const r=new Response(body);const orig=r.clone.bind(r);r.clone=()=>{clones++;return orig();};return r;};
 const a=g.store(make(),sha,cache,'a'),b=g.store(make(),sha,cache,'b'),saturated=await g.store(make(),sha,cache,'c');
 assert.equal(saturated,false);assert.equal(clones,2);assert.equal(g.active,2);
 for(let i=0;i<100&&release.length<2;i++)await new Promise(r=>setTimeout(r,1));
 assert.equal(puts,2);release.forEach(r=>r());assert.deepEqual(await Promise.all([a,b]),[true,true]);assert.equal(g.active,0);
 const bad=await verifiedAssetResponse(new Response(body),'nohash');assert.equal(bad,null);
 const huge=await verifiedAssetResponse(new Response(body,{headers:{'content-length':'10000'}}),sha,globalThis.crypto.subtle,8);assert.equal(huge,null);
});
test('live entry uses guarded graphics submission, context-loss pause and same-race compatibility path',()=>{
 const s=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.match(s,/function frame\(t\)\{\s*if\(warmInProgress\|\|startPending\|\|runtimeFault\)/);
 assert.match(s,/if\(draw3d\)flushGameRendererSize\(\)/);assert.match(s,/if\(draw3d\)\{\s*const visualDt/);
 assert.match(s,/if\(!qa\)gpuGate.submit\(gl,t\)/);assert.match(s,/webglcontextlost.*e.preventDefault\(\).*freezeRuntime\('lost'/);
 assert.match(s,/webglcontextrestored.*restoreRuntime/);assert.match(s,/function activateCompatibility\(\)[\s\S]*setupFallback\(\)/);
 assert.match(s,/if\(document.hidden&&!qa\)\{last=t;acc=0/);
 assert.match(s,/consumeFixedSteps\(acc,raceDt,DT/);
 const garage=fs.readFileSync(new URL('../src/garage-vehicle.js',import.meta.url),'utf8');assert.ok(garage.indexOf('await waitForGpu')<garage.indexOf('renderer.readRenderTargetPixels'));
});
