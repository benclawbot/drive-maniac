// Frame readiness is a presentation barrier, not a physics step. GPU work is
// sent under the loading cover and polled without synchronous gl.finish().
export function warmupKey({profile,weather,tilt,viewport,ratio,racers,startPose}){
 return JSON.stringify([profile,weather,tilt?.enabled&&tilt.blur>0?tilt.type:'off',viewport?.width,viewport?.height,ratio,racers,startPose]);
}
export const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function bounded(task,ms,delay=null){
 // Late rejection is observed even after timeout. Never leave a rejected
 // asynchronous driver promise unhandled; cancel the normal timer when done.
 let timer;
 const timeout=delay?delay(ms):new Promise(resolve=>{timer=setTimeout(resolve,ms);});
 try{return await Promise.race([Promise.resolve().then(task).then(()=> 'ready',()=> 'failed'),timeout.then(()=> 'timeout')]);}
 finally{if(timer!==undefined)clearTimeout(timer);}
}
export async function waitForGpu(gl,{timeoutMs=6000,pollMs=16,now=()=>performance.now(),delay=sleep}={}){
 if(!gl||gl.isContextLost?.())return gl?.isContextLost?.()?'lost':'unsupported';
 if(!gl.fenceSync||!gl.clientWaitSync||!gl.deleteSync){gl.flush?.();return 'unsupported';}
 let fence;
 try{
  fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)return gl.isContextLost?.()?'lost':'failed';
  gl.flush?.();const deadline=now()+timeoutMs;
  do{
   if(gl.isContextLost?.())return 'lost';
   const status=gl.clientWaitSync(fence,0,0);
   if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)return 'ready';
   if(status===gl.WAIT_FAILED)return 'failed';
   if(now()>=deadline)return 'timeout';
   await delay(pollMs);
  }while(true);
 }catch{return gl.isContextLost?.()?'lost':'failed';}
 finally{if(fence)try{gl.deleteSync(fence);}catch{}}
}
// Three.compileAsync() calls compile() synchronously over the entire passed
// hierarchy before its promise yields. Slice that exact traversal by real
// material draw variants without moving, hiding or reparenting scene objects.
// The original scene remains the target, so lights, fog, PMREM and clipping
// are identical to gameplay. Geometry identity is not part of a shader key;
// attribute layout, instancing, skinning/morph flags and material are.
export function collectWarmObjects(scene){
 if(!scene?.traverse)return [];
 const result=[],seen=new Map();
 scene.traverse(object=>{
  if(!(object.isMesh||object.isPoints||object.isLine||object.isSprite)||!object.material)return;
  const geometry=object.geometry,attrs=geometry?.attributes||{};
  const layout=[object.isInstancedMesh,object.isBatchedMesh,object.isSkinnedMesh,object.isPoints,object.isLine,object.isSprite,object.instanceColor!=null,object.morphTexture!=null,geometry?.isInstancedBufferGeometry,
   Object.keys(attrs).sort().map(k=>k+':'+attrs[k]?.itemSize).join(','),Object.entries(geometry?.morphAttributes||{}).map(([k,v])=>k+':'+v.length).join(',')].join('|');
  const materials=Array.isArray(object.material)?object.material:[object.material];
  let needed=false;
  for(const m of materials){if(!m)continue;let layouts=seen.get(m);if(!layouts){layouts=new Set();seen.set(m,layouts);}if(!layouts.has(layout)){needed=true;layouts.add(layout);}}
  if(needed)result.push(object);
 });
 return result;
}
async function compileBatch(renderer,proxy,camera,scene,timeoutMs,gl){
 // Three r188 uses this same currentProgram.isReady() polling internally.
 // Own the poll when available, so a timed-out batch does not leave an
 // immortal setTimeout loop on a lost or disposed context.
 if(!renderer.compile||!renderer.properties?.get)return bounded(()=>renderer.compileAsync(proxy,camera,scene),timeoutMs);
 try{
  const pending=renderer.compile(proxy,camera,scene),deadline=performance.now()+timeoutMs;
  do{
   if(gl?.isContextLost?.())return 'lost';
   for(const m of pending){const p=renderer.properties.get(m)?.currentProgram;if(!p||p.isReady())pending.delete(m);}
   if(!pending.size)return 'ready';if(performance.now()>=deadline)return 'timeout';
   await sleep(10);
  }while(true);
 }catch{return gl?.isContextLost?.()?'lost':'failed';}
}
export async function compileWarmScene(renderer,scene,camera,{paint=()=>sleep(16),onProgress=()=>{},timeoutMs=30000,batchSize=12}={}){
 const objects=collectWarmObjects(scene);
 // Plain fixtures/renderer fallbacks preserve the original whole-scene
 // contract; live Three scenes get strictly bounded batches.
 if(!objects.length)return bounded(()=>renderer.compileAsync(scene,camera),timeoutMs);
 const start=performance.now(),count=Math.ceil(objects.length/batchSize),gl=renderer.getContext?.();
 for(let i=0;i<count;i++){
  if(gl?.isContextLost?.())return 'lost';
  const objectsInBatch=objects.slice(i*batchSize,(i+1)*batchSize);
  const proxy={traverse(fn){for(const o of objectsInBatch)fn(o);},traverseVisible(fn){for(const o of objectsInBatch)if(o.visible!==false)fn(o);}};
  const remaining=timeoutMs-(performance.now()-start);if(remaining<=0)return 'timeout';
  onProgress(i+1,count);await paint();
  const status=await compileBatch(renderer,proxy,camera,scene,Math.max(1,remaining),gl);
  if(status!=='ready')return status;
 }
 return 'ready';
}
// Proactively upload and generate mips for the textures referenced by live
// material variants in small batches. Skip render-target/empty placeholders:
// their allocation is owned by the renderer/composer. Material uniforms
// installed by onBeforeCompile include packed terrain and road PBR data.
export function collectWarmTextures(renderer,scene){
 const set=new Set(),materials=new Set();
 const add=t=>{if(t?.isTexture&&!t.isRenderTargetTexture&&t.image)set.add(t);};
 scene?.traverse?.(o=>{if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m);});
 for(const m of materials){
  for(const value of Object.values(m))add(value);
  for(const u of Object.values(m.uniforms||{}))add(u?.value);
  const uniforms=renderer.properties?.get?.(m)?.uniforms;
  if(uniforms)for(const u of Object.values(uniforms))add(u?.value);
 }
 return [...set];
}
export async function uploadWarmTextures(renderer,scene,{paint=()=>sleep(16),onProgress=()=>{},batchSize=3,now=()=>performance.now(),budgetMs=8,timeoutMs=20000}={}){
 if(!renderer.initTexture)return 0;
 const textures=collectWarmTextures(renderer,scene),start=now(),gl=renderer.getContext?.();
 for(let i=0;i<textures.length;){
  if(gl?.isContextLost?.())throw Error('Graphics context lost while uploading textures');
  if(now()-start>timeoutMs)throw Error('Graphics texture preparation timed out');
  const began=now();let n=0;
  do{renderer.initTexture(textures[i++]);n++;}while(i<textures.length&&n<batchSize&&now()-began<budgetMs);
  onProgress(i,textures.length);
  if(i<textures.length)await paint();
 }
 return textures.length;
}
// Each view prepares the exact camera, visibility and LOD state used by the
// real frame. The first view compiles into the same scene target as gameplay,
// and draw() executes the actual effects/composer path, not a cheap placeholder.
export async function warmRenderer({renderer,scene,camera,views,compile=true,prepare,draw,target=()=>null,paint=()=>sleep(16),onProgress=()=>{},compileTimeout=30000,gpuTimeout=6000,batchCompile=false,uploadTextures=false}){
 const timings={views:[],compile:'skipped',gpu:'unsupported'},gl=renderer.getContext?.();
 for(let i=0;i<views.length;i++){
  const mode=views[i];onProgress(i===0&&compile?'Preparing graphics shaders':mode==='overview'?'Preparing track overview':'Preparing race camera',i,views.length);
  await paint();prepare(mode);
  if(i===0&&compile&&renderer.compileAsync){
   const old=renderer.getRenderTarget?.()??null;
   try{
    renderer.setRenderTarget(target());
    timings.compile=batchCompile?await compileWarmScene(renderer,scene,camera,{paint,timeoutMs:compileTimeout,onProgress:(j,n)=>onProgress('Preparing graphics shaders ('+j+'/'+n+')',j/n,views.length)}):await bounded(()=>renderer.compileAsync(scene,camera),compileTimeout);
   }catch{timings.compile='failed';}
   finally{renderer.setRenderTarget(old);}
  }
  if(gl?.isContextLost?.()||timings.compile==='lost')throw Error('Graphics context lost while preparing circuit');
  // Never issue a synchronous gameplay draw against a compiler that has
  // exceeded its deadline; the driver may wait on that exact program.
  if(timings.compile==='timeout')throw Error('Graphics shader preparation timed out');
  if(i===0&&uploadTextures){
   onProgress('Uploading detailed textures',i,views.length);await paint();
   timings.textures=await uploadWarmTextures(renderer,scene,{paint,onProgress:(j,n)=>onProgress('Uploading detailed textures ('+j+'/'+n+')',.40+.45*j/n,views.length)});
  }
  onProgress(mode==='overview'?'Rendering track overview':'Rendering starting grid',i,views.length);
  await paint();draw(mode);timings.views.push(mode);
 }
 onProgress('Finishing GPU preparation',views.length,views.length);
 timings.gpu=await waitForGpu(gl,{timeoutMs:gpuTimeout});
 if(timings.gpu==='timeout'||timings.gpu==='failed'){
  // A real fence was submitted, but commands may still be queued. Retry
  // once, still covered. A second failure enters the compatibility path.
  onProgress('Waiting for the graphics driver',views.length,views.length);
  timings.gpu=await waitForGpu(gl,{timeoutMs:gpuTimeout});
  if(timings.gpu!=='ready')throw Error('Graphics driver did not complete the starting frame ('+timings.gpu+')');
 }
 if(timings.gpu==='lost')throw Error('Graphics context lost while preparing circuit');
 // Even without fences, wait for a browser paint before exposing canvas.
 await paint();return timings;
}
