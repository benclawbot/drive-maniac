// Frame readiness is a presentation barrier, not a physics step. GPU work is
// sent under the loading cover and polled without synchronous gl.finish().
export function warmupKey({profile,weather,tilt,viewport,ratio,racers}){
 return JSON.stringify([profile,weather,tilt?.enabled&&tilt.blur>0?tilt.type:'off',viewport?.width,viewport?.height,ratio,racers]);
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
// Each view prepares the exact camera, visibility and LOD state used by the
// real frame. The first view compiles into the same scene target as gameplay,
// and draw() executes the actual effects/composer path, not a cheap placeholder.
export async function warmRenderer({renderer,scene,camera,views,compile=true,prepare,draw,target=()=>null,paint=()=>sleep(16),onProgress=()=>{},compileTimeout=8000,gpuTimeout=6000}){
 const timings={views:[],compile:'skipped',gpu:'unsupported'},gl=renderer.getContext?.();
 for(let i=0;i<views.length;i++){
  const mode=views[i];onProgress(i===0&&compile?'Preparing graphics shaders':mode==='overview'?'Preparing track overview':'Preparing race camera',i,views.length);
  await paint();prepare(mode);
  if(i===0&&compile&&renderer.compileAsync){
   const old=renderer.getRenderTarget?.()??null;
   try{
    renderer.setRenderTarget(target());
    timings.compile=await bounded(()=>renderer.compileAsync(scene,camera),compileTimeout);
   }catch{timings.compile='failed';}
   finally{renderer.setRenderTarget(old);}
  }
  if(gl?.isContextLost?.())throw Error('Graphics context lost while preparing circuit');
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
