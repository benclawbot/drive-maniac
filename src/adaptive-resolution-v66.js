// Auto-only DRS policy. Distinguish genuine GPU pressure from CPU/vsync/IO
// stalls; if the timer extension is absent, require real frame improvement.
// A failed scale trial is rolled back and cannot immediately repeat.
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const near=(a,b)=>Math.abs(a-b)<.007;
export class AdaptiveResolution{
 constructor(){this.reset();}
 reset(t=performance.now()){this.t=t;this.warmUntil=t+2500;this.cooldown=t;this.slow=0;this.fast=0;this.trial=null;this.reason='warmup';this.rollbacks=0;this.changes=0;this.rejectedDown=null;this.rejectedUp=null;this.aaRestoreAttempted=false;this.bloomRestoreAttempted=false;}
 observe({t,active=true,ratio,limits,frameMs,gpu=null,samples=4,bloom=true,maxSamples=4}){
  const dt=Math.min(.5,Math.max(0,(t-this.t)/1000));this.t=t;
  const idle=(reason='hold')=>{this.reason=reason;return {ratio,action:null,reason};};
  if(!active){this.slow=this.fast=0;this.trial=null;this.warmUntil=t+2500;return idle('inactive');}
  if(t<this.warmUntil||!Number.isFinite(frameMs))return idle('warmup');
  const gpuValid=gpu?.count>=3&&Number.isFinite(gpu.p90)&&gpu.p90>0;
  const metric=gpuValid?gpu.p90:frameMs;
  const cpuBound=gpuValid&&gpu.p90<=13.5&&frameMs>23;
  if(this.trial){
   const tr=this.trial;
   if(!near(ratio,tr.target)){if(t-tr.created>2000){this.trial=null;this.cooldown=t+4000;}return idle('waiting for resize');}
   if(tr.started===null){tr.started=t;return idle('settling allocation');}
   if(t-tr.started<900)return idle('settling allocation');
   // Never compare a wall-clock interval to a GPU query duration.
   tr.fallbackFrames.push(frameMs);if(!tr.gpu||gpuValid)tr.samples.push({metric:tr.gpu?gpu.p90:frameMs,frame:frameMs});
   if(tr.samples.length<4&&t-tr.started<3000)return idle('measuring trial');
   if(!tr.samples.length){const present=tr.fallbackFrames.reduce((a,x)=>a+x,0)/Math.max(1,tr.fallbackFrames.length);this.trial=null;this.slow=this.fast=0;this.cooldown=t+8000;
    if(tr.target<tr.before&&present<=tr.frame*.94)return idle('trial accepted by presentation');
    this.rollbacks++;this[tr.target<tr.before?'rejectedDown':'rejectedUp']={ratio:tr.before,metric:tr.metric,frame:tr.frame,gpu:tr.gpu};this.reason='trial rollback: timer unavailable';return {ratio:clamp(tr.before,limits.floor,limits.ceiling),action:'resize',reason:this.reason};}
   const m=tr.samples.reduce((a,x)=>a+x.metric,0)/tr.samples.length,present=tr.samples.reduce((a,x)=>a+x.frame,0)/tr.samples.length;
   const down=tr.target<tr.before;
   const useful=down?(m<=tr.metric*.94||present<=tr.frame*.94):(m<=Math.max(tr.metric*1.15,tr.gpu?15:19)&&present<=Math.max(tr.frame*1.12,19));
   this.trial=null;this.slow=this.fast=0;
   if(!useful){this.rollbacks++;this[down?'rejectedDown':'rejectedUp']={ratio:tr.before,metric:tr.metric,frame:tr.frame,gpu:tr.gpu};this.cooldown=t+8000;this.reason='trial rollback';return {ratio:clamp(tr.before,limits.floor,limits.ceiling),action:'resize',reason:this.reason};}
   this.cooldown=t+1250;return idle('trial accepted');
  }
  if(cpuBound){this.slow=this.fast=0;return idle('CPU/presentation limited');}
  if(t<this.cooldown)return idle('cooldown');
  const slow=gpuValid?gpu.p90>16.5&&(frameMs>18.3||gpu.p90>19):frameMs>23;
  const fast=gpuValid?gpu.p90<11.5&&frameMs<=18.3:frameMs<=18.3;
  this.slow=slow?this.slow+dt:0;this.fast=fast?this.fast+dt:0;
  let next=ratio;
  if(this.slow>=1.20)next=clamp(ratio*.90,limits.floor,limits.ceiling);
  else if(this.fast>=3.5)next=clamp(ratio*1.07,limits.floor,limits.ceiling);
  if(!near(next,ratio)){
   const down=next<ratio,prior=this[down?'rejectedDown':'rejectedUp'];
   if(prior&&near(prior.ratio,ratio)&&prior.gpu===gpuValid){
    const changed=down?(metric>prior.metric*1.20||frameMs>prior.frame*1.20):(metric<prior.metric*.85);
    if(!changed){this.slow=this.fast=0;return idle('rejected scale until workload changes');}
   }
   this[down?'rejectedDown':'rejectedUp']=null;
   this.trial={before:ratio,target:next,metric,frame:frameMs,gpu:gpuValid,created:t,started:null,samples:[],fallbackFrames:[]};this.changes++;this.slow=this.fast=0;
   this.reason=next<ratio?'GPU/load trial down':'headroom trial up';return {ratio:next,action:'resize',reason:this.reason};
  }
  // Preserve HDR/bloom while pixel cost can still be reduced. At the
  // minimum only relieve 4x MSAA, then bloom, for sustained severe load.
  if(this.slow>=2&&near(ratio,limits.floor)&&(gpuValid?gpu.p90>23:frameMs>33)){
   this.slow=this.fast=0;this.cooldown=t+3000;
   if(samples>2){this.reason='AA floor relief';return {ratio,action:'aa2',reason:this.reason};}
   if(bloom){this.reason='bloom floor relief';return {ratio,action:'bloomOff',reason:this.reason};}
  }
  if(this.fast>=6&&near(ratio,limits.ceiling)){
   this.slow=this.fast=0;this.cooldown=t+4000;
   if(samples<maxSamples&&!this.aaRestoreAttempted){this.aaRestoreAttempted=true;this.reason='AA restore';return {ratio,action:'aaRestore',reason:this.reason};}
   if(!bloom&&!this.bloomRestoreAttempted){this.bloomRestoreAttempted=true;this.reason='bloom restore';return {ratio,action:'bloomOn',reason:this.reason};}
  }
  return idle(slow?'sustained pressure':fast?'sustained headroom':'hold');
 }
 get status(){return {reason:this.reason,trial:!!this.trial,rollbacks:this.rollbacks,changes:this.changes};}
}
