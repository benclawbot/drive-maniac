// Loaded weights include every prerequisite, not only the large mesh downloads.
export function createLoadProgress(onChange){
 const jobs=new Map();let highest=0;
 return {
  add(name,weight){jobs.set(name,{weight,value:0});},
  set(name,value){
   const job=jobs.get(name);if(!job)return;
   job.value=Math.max(job.value,Math.min(1,Math.max(0,Number(value)||0)));
   let sum=0,total=0;for(const j of jobs.values()){total+=j.weight;sum+=j.weight*j.value;}
   highest=Math.max(highest,total?sum/total:0);onChange(highest);
  },
  get value(){return highest;}
 };
}
export const ASSET_TIMEOUT_MS=45000;
// Asset decoding can never own the readiness barrier forever. Observe late
// rejection after a timeout; the caller can abort in-flight requests and
// recover without abandoning an unhandled Promise.
export function assetDeadline(task,{name='asset',timeoutMs=ASSET_TIMEOUT_MS,onTimeout=()=>{}}={}){
 return new Promise((resolve,reject)=>{
  let settled=false,timer;
  const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);fn(value);};
  timer=setTimeout(()=>{if(settled)return;finish(reject,new Error('Asset preparation timed out: '+name));try{onTimeout();}catch{}},timeoutMs);
  try{Promise.resolve(task()).then(x=>finish(resolve,x),e=>finish(reject,e));}
  catch(e){finish(reject,e);}
 });
}
// Keep independent texture/metadata downloads running alongside at most two
// large GLB parse/decode jobs: the browser does not have to decode every
// vehicle, prop and tree in one main-thread burst. All results must still be
// ready before assembly; no art assets are optionalized or lowered.
export function startAssetJobs(factories,progress,{maxActive=6,maxMeshes=2,timeoutMs=ASSET_TIMEOUT_MS,paint=()=>Promise.resolve(),onFailure=()=>{}}={}){
 const pending=Object.entries(factories),result={};let active=0,meshes=0,stopped=false;
 const isMesh=name=>name.endsWith('.glb')||name==='scannedProps';
 return new Promise((resolve,reject)=>{
  function fail(error){if(stopped)return;stopped=true;try{onFailure(error);}catch{}reject(error);}
  function schedule(){
   if(stopped)return;
   if(!active&&!pending.length){stopped=true;resolve(result);return;}
   while(active<maxActive){
    const i=pending.findIndex(([name])=>!isMesh(name)||meshes<maxMeshes);if(i<0)break;
    const [name,load]=pending.splice(i,1)[0],mesh=isMesh(name);active++;if(mesh)meshes++;
    assetDeadline(load,{name,timeoutMs}).then(async value=>{
     if(stopped)return;result[name]=value;progress?.set(name,1);
     // A decoded model/texture may have queued browser image/GPU work. Let
     // the loading UI paint before making another heavy slot available.
     await paint();if(stopped)return;active--;if(mesh)meshes--;schedule();
    },fail).catch(fail);
   }
  }
  schedule();
 });
}
