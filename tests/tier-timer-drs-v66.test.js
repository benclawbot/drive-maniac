import test from 'node:test';import assert from 'node:assert/strict';
import {resolutionLimits,presentationRatio,sceneSampleBudget,effectiveTier,rendererClass,readRenderCapabilities,FrameResizeQueue} from '../src/render-resolution.js';
import {GpuTimerQueries} from '../src/gpu-timer-v66.js';
import {AdaptiveResolution} from '../src/adaptive-resolution-v66.js';
const i={gpu:'integrated',maxWidth:8192,maxHeight:8192},d={gpu:'discrete',maxWidth:8192,maxHeight:8192};
test('desktop tier exact native caps and conservative fallback',()=>{
 for(const caps of [i,d,{}]){
  const high=resolutionLimits(1920,1080,1,false,'high',caps);assert.equal(high.start,1);assert.equal(high.floor,1);assert.equal(high.ceiling,1);
  assert.equal(presentationRatio(1920,1080,1,false,high.start,'high',caps),1);
  const low=resolutionLimits(1920,1080,1,false,'low',caps);assert.equal(low.start,.60);
 }
 assert.equal(resolutionLimits(2560,1440,1,false,'high',d).start,.75);
 assert.equal(resolutionLimits(2560,1440,1,false,'ultra',d).start,1);
 assert.equal(resolutionLimits(3840,2160,1,false,'ultra',d).start,1);
 assert.equal(presentationRatio(3840,2160,1,false,1,'ultra',d),1);
 assert.ok(resolutionLimits(3840,2160,1,false,'ultra',i).start<.56);
 assert.ok(resolutionLimits(2560,1440,1,false,'ultra',{}).start<.84);
 assert.equal(effectiveTier(false,'ultra',{}),'ultra-safe');
 assert.equal(effectiveTier(false,'ultra',d),'ultra-discrete');
 assert.equal(sceneSampleBudget(2560,1440,1,false,'ultra'),2);assert.equal(sceneSampleBudget(3840,2160,1,false,'ultra'),2);
 assert.equal(sceneSampleBudget(1920,1080,1,false,'high'),4);
 assert.equal(resolutionLimits(3840,2160,1,false,'ultra',{...d,maxWidth:2048}).start,2048/3840);
 assert.equal(resolutionLimits(1956,1021,1,false,'auto',i).start,.88);
 assert.ok(resolutionLimits(1280,720,2,false,'auto',i).ceiling>1);
 assert.deepEqual(resolutionLimits(390,820,2.37,true,'ultra',d),resolutionLimits(390,820,2.37,true,'high',d));
 assert.deepEqual(resolutionLimits(1920,1080,1,false,'benchmark',d),{floor:.75,start:.75,ceiling:.75});
});
test('masked/known integrated/known discrete and GL dimensions are conservative',()=>{
 assert.equal(rendererClass('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)'),'integrated');
 assert.equal(rendererClass('ANGLE (AMD, AMD Radeon 780M Graphics)'),'integrated');
 assert.equal(rendererClass('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU)'),'discrete');
 assert.equal(rendererClass('ANGLE (AMD, Radeon RX 7900 XTX)'),'discrete');
 assert.equal(rendererClass('llvmpipe LLVM 19'),'software');assert.equal(rendererClass('WebKit WebGL'),'unknown');
 const gl={MAX_TEXTURE_SIZE:1,MAX_RENDERBUFFER_SIZE:2,MAX_VIEWPORT_DIMS:3,getExtension:()=>({UNMASKED_RENDERER_WEBGL:4}),getParameter:i=>({1:8192,2:4096,3:[8192,2048],4:'Intel Iris Xe'})[i]};
 assert.deepEqual(readRenderCapabilities({getContext:()=>gl}),{gpu:'integrated',maxWidth:4096,maxHeight:2048});
});
function clockGL(){let ready=false,disjoint=false,lost=false,n=0,resultReads=0,end=0,deleted=0,elapsed=12500000;
 const q={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2,QUERY_COUNTER_BITS_EXT:3};
 const gl={QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,getExtension:()=>q,isContextLost:()=>lost,getQuery:()=>64,
 createQuery:()=>++n,beginQuery(){},endQuery(){end++;},deleteQuery(){deleted++;},getParameter:()=>disjoint,
 getQueryParameter:(id,what)=>{if(what===4)return ready;assert(ready,'blocking result read attempted');resultReads++;return elapsed;}};
 return {gl,set ready(v){ready=v},set disjoint(v){disjoint=v},set lost(v){lost=v},set elapsed(v){elapsed=v},get reads(){return resultReads},get deletes(){return deleted},get ends(){return end;}};
}
test('timer queries poll only available results, reject nesting and bound pending',()=>{
 const f=clockGL(),q=new GpuTimerQueries({maxPending:2});
 q.attach(f.gl);assert(q.supported);assert(q.begin('frame',0));assert.equal(q.begin('nested',0),false);q.end();q.begin('scene',16);q.end();assert.equal(q.begin('frame',17),false);
 q.poll(f.gl,32);assert.equal(f.reads,0);f.ready=true;q.poll(f.gl,48);assert.equal(f.reads,2);assert.equal(q.recent('frame',48).p90,12.5);assert.equal(q.recent('scene',48).p50,12.5);assert.equal(f.deletes,2);
 q.invalidate();assert.equal(q.recent('frame',49).count,0);
});
test('disjoint/loss/stale results/timeout never enter governor stats',()=>{
 const f=clockGL(),q=new GpuTimerQueries({maxAgeMs:100});q.attach(f.gl);q.begin('frame',0);q.end();f.disjoint=true;q.poll(f.gl,20);assert.equal(f.reads,0);assert.equal(q.recent('frame',20).count,0);assert.equal(q.disjoints,1);
 f.disjoint=false;q.begin('frame',21);q.end();q.poll(f.gl,200);assert.equal(q.supported,false);assert.equal(q.pending.length,0);
 q.attach(f.gl,true);q.begin('frame',210);q.end();f.lost=true;q.poll(f.gl,224);assert.equal(q.supported,false);
 f.lost=false;q.attach(f.gl,true);f.ready=true;q.begin('frame',230);q.end();q.poll(f.gl,260);assert.equal(q.recent('frame',260).p90,12.5);assert.equal(q.recent('frame',3000).count,0);
 f.elapsed=4385531821006;q.begin('frame',3100);q.end();q.poll(f.gl,3120);assert.equal(q.recent('frame',3120).count,0);q.attach({},true);assert.equal(q.supported,false);
});
test('Auto DRS sustained GPU pressure only, trial and rollback, genuine CPU bound holds',()=>{
 const limits={floor:.72,start:.88,ceiling:1};
 const p=new AdaptiveResolution();p.reset(0);
 let ratio=.88,actions=[];for(let t=250;t<10000;t+=250){const r=p.observe({t,ratio,limits,frameMs:40,gpu:{count:6,p90:9}});if(r.action)actions.push(r);ratio=r.ratio;}assert.equal(actions.length,0);assert.equal(ratio,.88);
 p.reset(0);ratio=.88;let down=false,rollback=false;
 for(let t=250;t<18000;t+=250){const r=p.observe({t,ratio,limits,frameMs:38,gpu:{count:6,p90:29}});if(r.action==='resize'){if(r.ratio<ratio)down=true;else rollback=true;}ratio=r.ratio;if(rollback)break;}
 assert(down&&rollback);assert.equal(ratio,.88);
 p.reset(0);ratio=.88;let accepted=false;
 for(let t=250;t<15000;t+=250){const relief=ratio<.87;const r=p.observe({t,ratio,limits,frameMs:relief?16.7:29,gpu:{count:6,p90:relief?12.8:22}});ratio=r.ratio;if(r.reason==='trial accepted'){accepted=true;break;}}
 assert(accepted&&ratio<.88);
});
test('No-timer fallback trials verify savings; not active does not degrade',()=>{
 const p=new AdaptiveResolution(),limits={floor:.72,start:.88,ceiling:1};p.reset(0);let ratio=.88,rollback=false;
 for(let t=250;t<18000;t+=250){const r=p.observe({t,ratio,limits,frameMs:35,gpu:null});if(r.reason==='trial rollback')rollback=true;ratio=r.ratio;if(rollback)break;}
 assert(rollback);assert.equal(ratio,.88);
 for(let t=20000;t<25000;t+=250)assert.equal(p.observe({t,ratio,limits,frameMs:100,active:false}).action,null);
});
test('Headroom restores quality, floor relief does not sacrifice bloom before samples',()=>{
 const p=new AdaptiveResolution(),limits={floor:.72,start:.88,ceiling:1};p.reset(0);let ratio=.72,action=null;
 for(let t=250;t<10000;t+=250){const r=p.observe({t,ratio,limits,frameMs:40,gpu:{count:6,p90:30},samples:4,bloom:true});if(r.action){action=r.action;break;}}assert.equal(action,'aa2');
 p.reset(0);ratio=.8;for(let t=250;t<12000;t+=250){const r=p.observe({t,ratio,limits,frameMs:16.7,gpu:{count:6,p90:8}});if(r.action==='resize'){assert(r.ratio>ratio);return;}}assert.fail('no headroom restore');
});

test('failed downscale is not retried endlessly under identical CPU/wall load',()=>{
 const p=new AdaptiveResolution(),limits={floor:.72,start:.88,ceiling:1};p.reset(0);let ratio=.88,moves=0;
 for(let t=250;t<60000;t+=250){const r=p.observe({t,ratio,limits,frameMs:36,gpu:null});if(r.action==='resize')moves++;ratio=r.ratio;}
 assert.equal(moves,2);assert.equal(ratio,.88);
});
