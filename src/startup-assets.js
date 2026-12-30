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
// Invoke all independent factories in the same turn, including textures and
// water data. Promise.all observes all failures; assembly has one readiness gate.
export function startAssetJobs(factories,progress){
 return Promise.all(Object.entries(factories).map(async ([name,load])=>{
  const result=await load();progress?.set(name,1);return [name,result];
 })).then(entries=>Object.fromEntries(entries));
}
