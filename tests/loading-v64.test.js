import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createLoadProgress,startAssetJobs,assetDeadline} from '../src/startup-assets.js';
import {collectWarmObjects,compileWarmScene,collectWarmTextures,uploadWarmTextures,warmRenderer,warmupKey} from '../src/render-warmup.js';
import {createGhostStore} from '../src/time-trial.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('large mesh decode slots are bounded separately; textures start alongside; all assets must resolve',async()=>{
 const pending={},started=[],completed=[],progress=createLoadProgress(v=>completed.push(v));
 const names=['a.glb','b.glb','c.glb','d.glb','land','scan','water','other'];
 for(const n of names)progress.add(n,1);
 const factories=Object.fromEntries(names.map(n=>[n,()=>{started.push(n);return new Promise(r=>pending[n]=r)}]));
 let done=false;const jobs=startAssetJobs(factories,progress,{maxActive:4,maxMeshes:2,paint:tick}).then(v=>(done=true,v));
 assert.deepEqual(started,['a.glb','b.glb','land','scan']);pending['a.glb']('A');pending.land('L');await tick();await tick();
 assert.equal(done,false);assert.ok(started.includes('c.glb'));assert.ok(started.includes('water'));assert.ok(!started.includes('d.glb')); 
 for(const n of ['b.glb','c.glb','scan','water'])pending[n](n);
 await tick();await tick();assert.ok(started.includes('d.glb'));assert.ok(started.includes('other'));assert.equal(done,false);
 pending['d.glb']('D');pending.other('O');const values=await jobs;
 assert.equal(Object.keys(values).length,8);assert.equal(progress.value,1);assert.ok(completed.every((v,i)=>!i||v>=completed[i-1]));
});
test('timeout cancels readiness, queued factories do not start, late rejection is observed',async()=>{
 let fail=0,started=0,lateReject;
 const task=startAssetJobs({'first.glb':()=>new Promise((_,r)=>lateReject=r),'next.glb':()=>{started++;return 1;}},null,{maxActive:1,maxMeshes:1,timeoutMs:5,onFailure:()=>fail++});
 await assert.rejects(task,/timed out: first.glb/);assert.equal(fail,1);assert.equal(started,0);lateReject(Error('late'));await tick();
 const abort=[];await assert.rejects(assetDeadline(()=>new Promise(()=>{}),{name:'route',timeoutMs:2,onTimeout:()=>abort.push(true)}),/route/);assert.deepEqual(abort,[true]);
});
test('compile slices reuse live objects, preserve original scene as shader target, deduplicate identical geometry/material layout only',async()=>{
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(),mat=new T.MeshStandardMaterial(),box=new T.BoxGeometry();
 const a=new T.Mesh(box,mat),b=new T.Mesh(box,mat),inst=new T.InstancedMesh(box,mat,2),different=new T.Mesh(box,mat.clone());
 const light=new T.DirectionalLight();scene.add(a,b,inst,different,light);
 assert.deepEqual(collectWarmObjects(scene),[a,inst,different]);
 const events=[];const renderer={compileAsync:async(proxy,c,target)=>{assert.equal(c,cam);assert.equal(target,scene);let selected=[];proxy.traverse(o=>selected.push(o));assert.equal(selected.length,1);assert.equal(selected[0].parent,scene);events.push(selected[0]);}};
 assert.equal(await compileWarmScene(renderer,scene,cam,{batchSize:1,paint:async()=>events.push('paint')}),'ready');
 assert.deepEqual(events,['paint',a,'paint',inst,'paint',different]);assert.equal(scene.children.length,5);
});
test('staged texture upload covers real material and shader-uniform references once, skips render targets',async()=>{
 const scene=new T.Scene(),texture=new T.DataTexture(new Uint8Array(4),1,1),packed=new T.DataTexture(new Uint8Array(4),1,1),rt=new T.WebGLRenderTarget(8,8);
 const m=new T.MeshStandardMaterial({map:texture,normalMap:texture});scene.add(new T.Mesh(new T.BoxGeometry(),m));
 const calls=[];const renderer={properties:{get:()=>({uniforms:{surface:{value:packed},repeat:{value:texture},renderTarget:{value:rt.texture}}})},initTexture:t=>calls.push(t)};
 assert.deepEqual(collectWarmTextures(renderer,scene),[texture,packed]);
 assert.equal(await uploadWarmTextures(renderer,scene,{batchSize:1,paint:async()=>calls.push('paint')}),2);
 assert.deepEqual(calls,[texture,'paint',packed]);
 rt.dispose();texture.dispose();packed.dispose();
});
test('shader timeout never invokes a blocking render; readiness includes real draw and GPU fence',async()=>{
 const scene=new T.Scene();scene.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()));let drawn=0;
 const renderer={setRenderTarget(){},compileAsync:()=>new Promise(()=>{}),getContext:()=>({isContextLost:()=>false})};
 await assert.rejects(warmRenderer({renderer,scene,camera:{},views:['chase'],prepare:()=>{},draw:()=>drawn++,paint:async()=>{},batchCompile:true,compileTimeout:5}),/shader preparation timed out/);
 assert.equal(drawn,0);
 assert.notEqual(warmupKey({startPose:[1,.7,1]}),warmupKey({startPose:[1,.7,1.2]}));
});
test('blocked IndexedDB read cannot silently stall Time Trial startup',async()=>{
 let aborted=0;
 const tx={objectStore:()=>({get:()=>({})}),abort:()=>aborted++};
 const db={transaction:()=>tx,close(){}};
 const indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
 const store=createGhostStore({indexedDB,readTimeoutMs:8});
 assert.equal(await store.read('fixture',1),null);assert.equal(aborted,1);
});
test('real Three compile-style polling is bounded and never leaves its asynchronous driver helper running',async()=>{
 const scene=new T.Scene(),m=new T.MeshStandardMaterial();scene.add(new T.Mesh(new T.BoxGeometry(),m));
 let polls=0,asyncCalls=0;const renderer={compile:()=>new Set([m]),compileAsync:()=>{asyncCalls++;throw Error('should not spawn uncontrolled polling');},properties:{get:()=>({currentProgram:{isReady:()=>++polls>2}})}};
 assert.equal(await compileWarmScene(renderer,scene,{}, {paint:async()=>{},timeoutMs:100}),'ready');assert.equal(asyncCalls,0);assert.equal(polls,3);
 polls=0;renderer.properties.get=()=>({currentProgram:{isReady:()=>{polls++;return false;}}});
 assert.equal(await compileWarmScene(renderer,scene,{}, {paint:async()=>{},timeoutMs:5}),'timeout');
 const before=polls;await new Promise(r=>setTimeout(r,25));assert.equal(polls,before);
});
