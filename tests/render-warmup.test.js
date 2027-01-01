import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {warmRenderer,waitForGpu,warmupKey,bounded} from '../src/render-warmup.js';
function glFixture(statuses=[],lost=()=>false){
 const logs=[],gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,WAIT_FAILED:4,TIMEOUT_EXPIRED:5,isContextLost:lost,
  fenceSync:(type,flags)=>(logs.push(['fence',type,flags]),{}),flush:()=>logs.push('flush'),clientWaitSync:(f,flags,ms)=>(logs.push(['wait',flags,ms]),statuses.shift()??5),deleteSync:()=>logs.push('delete')};
 return {gl,logs};
}
test('GPU readiness polls without blocking, flushes submitted draw and always deletes fence',async()=>{
 const {gl,logs}=glFixture([5,5,3]);let time=0;
 assert.equal(await waitForGpu(gl,{now:()=>time,delay:async ms=>{time+=ms;}}),'ready');
 assert.deepEqual(logs,[['fence',1,0],'flush',['wait',0,0],['wait',0,0],['wait',0,0],'delete']);
});
test('GPU timeout, unsupported fence, wait failure and context loss finish safely',async()=>{
 let time=0;const {gl,logs}=glFixture();assert.equal(await waitForGpu(gl,{timeoutMs:20,pollMs:10,now:()=>time,delay:async ms=>{time+=ms;}}),'timeout');assert.equal(logs.at(-1),'delete');
 const noFence={flush(){this.flushed=true;}};assert.equal(await waitForGpu(noFence),'unsupported');assert.ok(noFence.flushed);
 const failure=glFixture([4]);assert.equal(await waitForGpu(failure.gl),'failed');assert.equal(failure.logs.at(-1),'delete');
 const lost=glFixture([],()=>true);assert.equal(await waitForGpu(lost.gl),'lost');
});
test('prepare exact chase, compile same HDR target, restore target, draw chase then overview then GPU fence, with paint before exposing',async()=>{
 const {gl,logs}=glFixture([2]),scene={},camera={},hdr={},events=[];
 let current=null;const renderer={getContext:()=>gl,getRenderTarget:()=>current,setRenderTarget:t=>{current=t;events.push(t===hdr?'HDR':'restore')},compileAsync:async(s,c)=>{assert.equal(s,scene);assert.equal(c,camera);assert.equal(current,hdr);events.push('compile');}};
 const diag=await warmRenderer({renderer,scene,camera,views:['chase','overview'],prepare:m=>events.push('prepare '+m),draw:m=>{assert.equal(current,null);events.push('draw '+m)},target:()=>hdr,paint:async()=>events.push('paint'),onProgress:label=>events.push(label)});
 assert.deepEqual(diag,{views:['chase','overview'],compile:'ready',gpu:'ready'});assert.ok(events.indexOf('prepare chase')<events.indexOf('compile'));assert.ok(events.indexOf('compile')<events.indexOf('draw chase'));assert.ok(events.indexOf('draw chase')<events.indexOf('draw overview'));assert.equal(events.at(-1),'paint');assert.equal(logs.at(-1),'delete');
});
test('a failed or missing parallel compiler still uses actual draw; context loss fails explicitly',async()=>{
 const {gl}=glFixture([2,2]);let draws=0,sets=0;
 const renderer={getContext:()=>gl,getRenderTarget:()=>null,setRenderTarget:()=>{sets++},compileAsync:()=>Promise.reject(new Error('driver compiler unavailable'))};
 const opts={renderer,scene:{},camera:{},views:['chase'],prepare:()=>{},draw:()=>draws++,paint:async()=>{}};
 assert.equal((await warmRenderer({...opts})).compile,'failed');assert.equal(draws,1);assert.equal(sets,2);
 assert.equal((await warmRenderer({...opts,compile:false})).compile,'skipped');assert.equal(draws,2);
 assert.equal(await bounded(()=>new Promise(()=>{}),1),'timeout');
 await assert.rejects(()=>warmRenderer({...opts,renderer:{...renderer,getContext:()=>({isContextLost:()=>true})}}),/context lost/);
});
test('warm key changes with resolution, weather, quality, active tilt and racer count but not cosmetic tilt slider',()=>{
 const base={profile:'auto',weather:'sun',tilt:{enabled:true,blur:2,type:'optical'},viewport:{width:960,height:540},ratio:.75,racers:5};
 const k=warmupKey(base);for(const d of [{profile:'low'},{weather:'rain'},{viewport:{width:540,height:960}},{ratio:.6},{racers:2},{tilt:{enabled:false}}])assert.notEqual(warmupKey({...base,...d}),k);
 assert.equal(warmupKey({...base,tilt:{...base.tilt,blur:4}}),k);
});
test('production integration keeps selected quality before graphics warmup and the countdown after readiness',()=>{
 const s=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 const boot=s.slice(s.indexOf('async function build3D'),s.indexOf('let ctx2'));
 assert.match(boot,/configureGraphics\(profile\);configureWeather\(weather\)/);assert.match(boot,/await warmRaceViews/);assert.doesNotMatch(boot,/renderer\.render\(scene,camera\)/);
 const start=s.slice(s.indexOf('async function start('),s.indexOf('function pause()'));
 assert.ok(start.indexOf('await warmRaceViews')<start.indexOf('countdown=freshRace?3:0'));assert.ok(start.indexOf('audio.start')<start.indexOf('loadPanel.hidden=true'));assert.doesNotMatch(start,/fullscreen\(/);assert.match(s,/function frame\(t\)\{\s*if\(warmInProgress\|\|startPending\|\|runtimeFault\)/);
 const init=s.slice(s.indexOf('async function init()'));assert.ok(init.indexOf('profile=qa?')<init.indexOf('await build3D'));assert.match(init,/await start\(true\)/);
});

test('uncleared real GPU work retries under cover and then enters compatibility if still incomplete',async()=>{
 const fixture=glFixture([4,2]),events=[];const renderer={getContext:()=>fixture.gl};const options={renderer,scene:{},camera:{},views:['chase'],compile:false,prepare:()=>{},draw:()=>{},paint:async()=>{},onProgress:x=>events.push(x),gpuTimeout:1};
 assert.equal((await warmRenderer(options)).gpu,'ready');assert.ok(events.includes('Waiting for the graphics driver'));assert.equal(fixture.logs.filter(x=>x==='delete').length,2);
 const stalled=glFixture([4,4]);await assert.rejects(()=>warmRenderer({...options,renderer:{getContext:()=>stalled.gl}}),/did not complete/);assert.equal(stalled.logs.filter(x=>x==='delete').length,2);
});
