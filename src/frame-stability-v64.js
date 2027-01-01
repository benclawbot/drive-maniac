// Bounded simulation debt and GPU backpressure. No synchronous driver waits,
// no gameplay/physics changes at normal frame rates.
export class GpuFrameGate{
 constructor({maxPending=2,stallMs=1800}={}){
  this.maxPending=maxPending;this.stallMs=stallMs;this.pending=[];this.disabled=false;this.gl=null;this.skipped=0;this.submitted=0;this.stalls=0;
 }
 supported(gl){return gl&&typeof gl.fenceSync==='function'&&typeof gl.clientWaitSync==='function'&&typeof gl.deleteSync==='function';}
 reset(gl=this.gl){for(const p of this.pending)try{gl?.deleteSync(p.fence);}catch{}this.pending.length=0;this.gl=gl;this.disabled=false;}
 ready(gl,now){
  if(gl?.isContextLost?.())return 'lost';
  if(this.gl!==gl)this.reset(gl);
  if(!this.supported(gl)||this.disabled)return 'render';
  // Oldest fence first and timeout=0: do not wait for GPU work on JS thread.
  try{
   while(this.pending.length){
    const first=this.pending[0],s=gl.clientWaitSync(first.fence,0,0);
    if(s===gl.ALREADY_SIGNALED||s===gl.CONDITION_SATISFIED){gl.deleteSync(first.fence);this.pending.shift();continue;}
    if(s===gl.WAIT_FAILED){if(gl.isContextLost?.())return 'lost';this.reset(gl);this.disabled=true;return 'render';}
    if(now-first.time>this.stallMs){this.stalls++;return 'stalled';}
    break;
   }
  }catch{this.reset(gl);this.disabled=true;return gl?.isContextLost?.()?'lost':'render';}
  if(this.pending.length>=this.maxPending){this.skipped++;return 'skip';}
  return 'render';
 }
 submit(gl,now){
  if(!this.supported(gl)||this.disabled||gl.isContextLost?.())return;
  try{
   const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
   if(!fence){this.reset(gl);this.disabled=true;return;}
   this.pending.push({fence,time:now});this.submitted++;
   // Flush, never finish. The next RAF polls asynchronously.
   gl.flush?.();
  }catch{this.reset(gl);this.disabled=true;}
 }
 get status(){return {pending:this.pending.length,skipped:this.skipped,submitted:this.submitted,stalls:this.stalls,enabled:!this.disabled};}
}
export function consumeFixedSteps(acc,delta,step,run,{maxSteps=8,workBudgetMs=7,now=()=>performance.now(),minSteps=2,uncapped=false}={}){
 const positive=Math.max(0,Number(delta)||0),limit=uncapped?Infinity:step*maxSteps;
 let remainder=Math.max(0,Number(acc)||0)+positive,dropped=Math.max(0,remainder-limit);remainder=Math.min(remainder,limit);
 const started=now();let count=0,finished=false;
 while(remainder+1e-10>=step&&(uncapped||count<maxSteps)){
  if(!uncapped&&count>=minSteps&&now()-started>workBudgetMs)break;
  const done=run();remainder=Math.max(0,remainder-step);count++;
  if(done){finished=true;remainder=0;break;}
 }
 // When CPU work itself exceeds the budget don't accumulate an input-delay
 // spiral. Preserve at most one additional step for the following frame.
 if(!uncapped&&!finished&&remainder>=step*2){dropped+=remainder-step;remainder=step;}
 return {remainder,steps:count,dropped,finished};
}
export class FramePresentationClock{
 constructor(){this.reset();}
 reset(){this.last=null;this.ms=16.7;this.frames=0;this.hitches=0;}
 presented(t){if(this.last!==null){const delta=Math.max(1,t-this.last);if(delta>100)this.hitches++;this.ms+=.12*(Math.min(500,delta)-this.ms);}this.last=t;this.frames++;return this.ms;}
 estimate(t){return this.last===null?this.ms:Math.max(this.ms,Math.min(500,t-this.last));}
}
