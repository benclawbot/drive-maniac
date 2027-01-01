// Driver records are presentation only: fixed-step, actual completed solo runs.
// Three distance gates per lap use the same unwrapped counter as race timing.
// A ghost never joins race.cars, participates in physics, or awards progress.
const SECTORS=3,HZ=15,MAX_SECONDS=1800,TAU=Math.PI*2;
export const GHOST_FIELDS=Object.freeze(['time','x','y','z','yaw','roadYaw','grade','surfaceGrade','bank','pitch','roll','heave','steer','spin','air','respawns','respawnFlickerUntil']);
const STRIDE=GHOST_FIELDS.length,IDX=Object.fromEntries(GHOST_FIELDS.map((k,i)=>[k,i]));
const ALLOWED_WEATHER=new Set(['sun','rain','snow','night']);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),wrap=x=>((x+Math.PI)%TAU+TAU)%TAU-Math.PI;
const mix=(a,b,u)=>a+(b-a)*u;
const angles=new Set(['yaw','roadYaw']),discrete=new Set(['air','respawns','respawnFlickerUntil']);
const finite=(v,alt=0)=>Number.isFinite(v)?v:alt;
/** Includes the real road geometry (also Cascade), ramp configuration and
 * contact sectors/hazards; weather and lap count are independent keys. */
export function ghostKey(track,weather,laps=5){
 let h=2166136261>>>0;
 const number=v=>{h=Math.imul(h^(Math.round(finite(v)*1000)|0),16777619)>>>0;};
 const str=v=>{for(const c of String(v||''))number(c.charCodeAt(0));number(-1)};
 str(track?.id);number(track?.n);number(track?.width);number(track?.length);number(track?.gravel?1:0);number(track?.stuntGap?1:0);
 for(const p of track?.samples||[]){number(p.x);number(p.y);number(p.z);number(p.bank);number(p.nx);number(p.nz);}
 for(const field of ['surfaceSectors','stunts','crossings','hazards'])for(const z of track?.[field]||[]){
  str(field);for(const name of Object.keys(z).sort()){str(name);if(typeof z[name]==='number')number(z[name]);else if(typeof z[name]==='string')str(z[name]);}
 }
 return 'dm-ghost-v1:'+String(track?.id||'track')+':'+h.toString(16)+':'+(ALLOWED_WEATHER.has(weather)?weather:'sun')+':'+laps;
}
export function validGhost(record,key,laps){
 if(!record||record.version!==1||record.key!==key||record.laps!==laps||!Number.isFinite(record.bestTime)||record.bestTime<=0||record.bestTime>MAX_SECONDS)return false;
 const a=record.data;if(!(a instanceof Float32Array)||a.length<STRIDE*2||a.length%STRIDE||a.length>STRIDE*(MAX_SECONDS*HZ+3600))return false;
 if(!Array.isArray(record.splits)||record.splits.length!==laps*SECTORS)return false;
 let old=0;for(const t of record.splits){if(!Number.isFinite(t)||t<old||t>record.bestTime+.001)return false;old=t;}
 if(Math.abs(old-record.bestTime)>.001||Math.abs(a[0])>.001||Math.abs(a[a.length-STRIDE]-record.bestTime)>.001)return false;
 let last=-1;
 for(let i=0;i<a.length;i+=STRIDE){if(a[i]<=last||a[i]>record.bestTime+.001)return false;last=a[i];for(let j=1;j<STRIDE;j++)if(!Number.isFinite(a[i+j]))return false;}
 return true;
}
/** IndexedDB stores binary samples without the 5MB localStorage limit. No
 * public or server record; only this browser. When unavailable, retain best
 * in session and try localStorage, never delete any of the player's scores. */
export function createGhostStore({indexedDB,storage,readTimeoutMs=1200}={}){
 const memory=new Map();let dbPromise=null;
 function database(){
  if(!indexedDB)return Promise.resolve(null);
  if(dbPromise)return dbPromise;
  return dbPromise=new Promise(resolve=>{
   let req,settled=false,timer;const done=db=>{if(settled){db?.close();return;}settled=true;clearTimeout(timer);resolve(db);};
   try{req=indexedDB.open('drive-maniac-time-trials',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('ghosts'))req.result.createObjectStore('ghosts',{keyPath:'key'});};
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();done(db);};req.onerror=req.onblocked=()=>done(null);timer=setTimeout(()=>done(null),1200);
   }catch{done(null);}
  });
 }
 function localRead(key){try{const r=JSON.parse(storage?.getItem(key)||'null');return r?{...r,data:new Float32Array(r.data)}:null;}catch{return null;}}
 function localWrite(r){try{if(!storage)return false;storage.setItem(r.key,JSON.stringify({...r,data:Array.from(r.data)}));return true;}catch{return false;}}
 async function read(key,laps){
  const db=await database();let r;
  if(db)try{r=await new Promise((resolve,reject)=>{
   // A suspended storage engine must not hold a grid in neutral/loading.
   // Only read requests time out: scores are never removed or overwritten.
   const tx=db.transaction('ghosts','readonly'),req=tx.objectStore('ghosts').get(key);
   let done=false;const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);fn(value);};
   const timer=setTimeout(()=>{finish(resolve,null);try{tx.abort();}catch{}},readTimeoutMs);
   req.onsuccess=()=>finish(resolve,req.result);req.onerror=()=>finish(reject,req.error);tx.onabort=tx.onerror=()=>finish(reject,tx.error);
  });}catch{}
  const choices=[r,memory.get(key),localRead(key)].filter(x=>validGhost(x,key,laps));
  return choices.sort((a,b)=>a.bestTime-b.bestTime)[0]||null;
 }
 async function saveIfFaster(record){
  const {key,laps}=record;if(!validGhost(record,key,laps))return {saved:false,persistent:false,record:null};
  const existing=await read(key,laps);if(existing&&existing.bestTime<=record.bestTime+1e-6)return {saved:false,persistent:true,record:existing};
  const db=await database();
  if(db)try{
   const result=await new Promise((resolve,reject)=>{
    const tx=db.transaction('ghosts','readwrite'),store=tx.objectStore('ghosts'),req=store.get(key);let winner=record,saved=true;
    req.onsuccess=()=>{const current=req.result;if(validGhost(current,key,laps)&&current.bestTime<=record.bestTime+1e-6){winner=current;saved=false;}else store.put(record);};
    tx.oncomplete=()=>resolve({saved,persistent:true,record:winner});tx.onabort=tx.onerror=()=>reject(tx.error);
   });memory.set(key,result.record);return result;
  }catch{}
  memory.set(key,record);return {saved:true,persistent:localWrite(record),record};
 }
 return {read,saveIfFaster};
}
export class SectorTimer{
 constructor(race,reference=null){this.n=race.track.n;this.laps=race.lapGoal;this.reference=reference;this.splits=[];this.last=null;this.previous={time:race.time,distance:race.cars[race.playerIndex].distance,respawns:race.cars[race.playerIndex].respawns};}
 record(time,car){
  if(!Number.isFinite(time+car.distance)||time<this.previous.time)return;
  const prev=this.previous;let i=this.splits.length;
  // Never re-award gates crossed in reverse; teleport/recovery is charged
  // to the current fixed step rather than inventing an interpolation.
  while(i<this.laps*SECTORS&&car.distance>=(i+1)*this.n/SECTORS){
   const gate=(i+1)*this.n/SECTORS;
   const crossing=car.finished&&i===this.laps*SECTORS-1?time:car.respawns!==prev.respawns?time:mix(prev.time,time,clamp((gate-prev.distance)/Math.max(.000001,car.distance-prev.distance),0,1));
   const from=this.splits[i-1]||0,t=Math.max(from,crossing),duration=t-from;
   this.splits.push(t);
   const previousLap=i>=SECTORS?this.splits[i-SECTORS]-(this.splits[i-SECTORS-1]||0):null;
   const delta=this.lapMode?(this.lapReference&&Number.isFinite(this.lapStart)?t-this.lapStart-this.lapReference[i%SECTORS]:null):this.reference?t-this.reference[i]:previousLap===null||i===3?null:duration-previousLap;
   this.last={lap:Math.floor(i/SECTORS)+1,sector:i%SECTORS+1,time:duration,delta,comparison:this.lapMode?'Best lap':this.reference?'PB':'Prev lap'};
   i++;
  }
  this.previous={time,distance:car.distance,respawns:car.respawns};
 }
 snapshot(time){const i=Math.min(this.splits.length,this.laps*SECTORS-1);return {lap:Math.floor(i/SECTORS)+1,sector:i%SECTORS+1,elapsed:Math.max(0,time-(this.splits.at(-1)||0)),last:this.last,finished:this.splits.length===this.laps*SECTORS};}
}
/** Sample the original driving pose, including airborne profile and reset
 * flicker. Interpolate the shortest yaw and spin arcs; never draw a ghost
 * skating through an intervening bridge when a jump was missed. */
export function sampleGhost(record,time,out={}){
 if(!record||time<0||time>record.bestTime+.0001)return null;
 const a=record.data,count=a.length/STRIDE;
 let lo=0,hi=count-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(a[mid*STRIDE]<=time+.00008)lo=mid;else hi=mid-1;}
 const i=lo*STRIDE,j=Math.min(count-1,lo+1)*STRIDE,u=i===j?0:clamp((time-a[i])/(a[j]-a[i]),0,1);
 const p=a[i+IDX.respawns]!==a[j+IDX.respawns]?0:u;
 for(let k=1;k<STRIDE;k++){
  const key=GHOST_FIELDS[k],x=a[i+k],y=a[j+k];
  out[key]=key==='air'?Boolean(x):discrete.has(key)?x:angles.has(key)?wrap(x+wrap(y-x)*p):mix(x,y,p);
 }
 out.time=time;return out;
}
// Separate flying-lap records from the historical five-lap race record.
// Old saves stay readable; use the best complete flying lap from a legacy
// five-lap recording when no faster lap record exists.
export const lapGhostKey=(track,weather)=>ghostKey(track,weather,1)+':flying-lap';
function lapFrame(car,time,spin){
 return Object.fromEntries(GHOST_FIELDS.map(field=>[field,field==='time'?time:field==='spin'?spin:field==='air'?Number(!!car.air):finite(car[field],field==='roadYaw'?car.yaw:field==='surfaceGrade'?car.grade:0)]));
}
function betweenFrames(a,b,time){
 if(time>=b.time-1e-9)return {...b,time};
 if(time<=a.time+1e-9)return {...a,time};
 const u=a.respawns===b.respawns?clamp((time-a.time)/Math.max(1e-9,b.time-a.time),0,1):0,out={time};
 for(const k of GHOST_FIELDS.slice(1))out[k]=discrete.has(k)?a[k]:angles.has(k)?wrap(a[k]+wrap(b[k]-a[k])*u):mix(a[k],b[k],u);
 return out;
}
function appendLapFrame(data,frame,start){
 const time=Math.max(0,frame.time-start);
 if(data.length&&time<=data.at(-STRIDE)+1e-6){if(time<data.at(-STRIDE)-1e-6)return;data.length-=STRIDE;}
 for(const k of GHOST_FIELDS)data.push(k==='time'?time:k==='respawnFlickerUntil'?Math.max(0,frame[k]-start):Number(frame[k]));
}
export function extractFlyingLap(legacy,key){
 if(!legacy||legacy.laps<2)return null;
 let best=null;
 for(let lap=1;lap<legacy.laps;lap++){
  const start=legacy.splits[lap*SECTORS-1],end=legacy.splits[(lap+1)*SECTORS-1],duration=end-start;
  if(!Number.isFinite(duration)||duration<=0||best&&duration>=best.bestTime)continue;
  const data=[],a=legacy.data;
  appendLapFrame(data,sampleGhost(legacy,start),start);
  for(let i=0;i<a.length;i+=STRIDE){if(a[i]<=start+1e-6||a[i]>=end-1e-6)continue;
   const pose=Object.fromEntries(GHOST_FIELDS.map((k,j)=>[k,a[i+j]]));appendLapFrame(data,pose,start);}
  appendLapFrame(data,sampleGhost(legacy,end),start);
  const record={version:1,key,laps:1,bestTime:duration,splits:legacy.splits.slice(lap*SECTORS,(lap+1)*SECTORS).map(t=>t-start),data:Float32Array.from(data)};
  if(validGhost(record,key,1))best=record;
 }
 return best;
}
async function readBestLap(store,track,weather,laps=5){
 const key=lapGhostKey(track,weather);let saved=null,legacy=null;
 try{[saved,legacy]=await Promise.all([store.read(key,1),store.read(ghostKey(track,weather,laps),laps)]);}catch{}
 const candidate=extractFlyingLap(legacy,key);
 return candidate&&(!saved||candidate.bestTime<saved.bestTime)?candidate:saved;
}
class FlyingLapTracker{
 constructor(race,key,best,store){
  const c=race.cars[race.playerIndex];Object.assign(this,{key,best,store,lap:0,start:c.distance>=0?race.time:null,data:[],lastSample:-Infinity,previous:lapFrame(c,race.time,0),previousDistance:c.distance,improved:false,persistent:!!best,pending:Promise.resolve()});
  if(this.start!==null)appendLapFrame(this.data,this.previous,this.start);
 }
 beginIfCrossed(frame,distance,timer){
  if(this.start===null&&distance>=0){
   const previous=this.previous,t=previous.respawns!==frame.respawns?frame.time:mix(previous.time,frame.time,clamp(-this.previousDistance/Math.max(.000001,distance-this.previousDistance),0,1));
   this.start=t;appendLapFrame(this.data,betweenFrames(previous,frame,t),t);this.lastSample=t;
  }
  timer.lapMode=true;timer.lapStart=this.start;timer.lapReference=this.best?.splits||null;
 }
 record(frame,distance,timer,special=false){
  const prev=this.previous;
  if(this.start!==null){
   while(this.lap<timer.laps&&timer.splits.length>=(this.lap+1)*SECTORS){
    const end=timer.splits[(this.lap+1)*SECTORS-1],pose=betweenFrames(prev,frame,end),duration=end-this.start;
    appendLapFrame(this.data,pose,this.start);
    const record={version:1,key:this.key,laps:1,bestTime:duration,splits:timer.splits.slice(this.lap*SECTORS,(this.lap+1)*SECTORS).map(t=>t-this.start),data:Float32Array.from(this.data)};
    if(validGhost(record,this.key,1)&&(!this.best||record.bestTime<this.best.bestTime-1e-6)){
     // The next lap immediately follows the new ghost, without waiting for
     // storage. All completed laps remain valid if the player exits early.
     this.best=record;this.improved=true;
     this.pending=this.pending.then(()=>this.store.saveIfFaster(record)).then(saved=>{
      if(saved.record&&saved.record.bestTime<=this.best.bestTime+1e-6){this.best=saved.record;this.persistent=saved.persistent;}
     }).catch(()=>{this.persistent=false;});
    }
    this.start=end;this.lap++;this.data=[];appendLapFrame(this.data,pose,end);this.lastSample=end;
   }
   if(this.lap<timer.laps&&(special||frame.time-this.lastSample>=1/HZ-1e-6)){appendLapFrame(this.data,frame,this.start);this.lastSample=frame.time;}
  }
  this.previous=frame;this.previousDistance=distance;
  timer.lapStart=this.start;timer.lapReference=this.best?.splits||null;
 }
 ghost(time,out){
  if(this.start===null||!this.best)return null;
  const pose=sampleGhost(this.best,time-this.start,out);
  if(pose&&pose.respawnFlickerUntil>0)pose.respawnFlickerUntil+=this.start;
  return pose;
 }
}
export class TimeTrialSession{
 constructor(store){this.store=store;this.generation=0;this.reset();}
 reset(){this.generation++;this.race=null;this.key=null;this.best=null;this.timer=null;this.data=[];this.lastSample=-Infinity;this.lastStep=null;this.spin=0;this.recordable=false;this.mixedWeather=false;this.ended=false;this.lapMode=false;this.flying=null;}
 async bestLapFor(track,weather,laps=5){return readBestLap(this.store,track,weather,laps);}
 async begin(race,weather,{allowGhost=true,lapGhost=false}={}){
  this.reset();const token=this.generation;
  this.race=race;this.weather=weather;this.key=ghostKey(race.track,weather,race.lapGoal);this.solo=race.cars.length===1&&!race.battle;
  this.recordable=allowGhost&&this.solo;this.lapMode=lapGhost&&this.solo;this.timer=new SectorTimer(race);
  if(this.recordable){let best=null;try{best=this.lapMode?await this.bestLapFor(race.track,weather,race.lapGoal):await this.store.read(this.key,race.lapGoal);}catch{}
   if(token!==this.generation)return false;this.best=best;
   if(this.lapMode){this.key=lapGhostKey(race.track,weather);this.flying=new FlyingLapTracker(race,this.key,best,this.store);this.timer.lapMode=true;this.timer.lapReference=best?.splits||null;}
   else this.timer.reference=best?.splits||null;
   this.record(race,weather,true);
  }
  return token===this.generation;
 }
 weatherChanged(weather){if(this.race&&weather!==this.weather){this.mixedWeather=true;this.best=null;this.recordable=false;this.data.length=0;if(this.timer){this.timer.reference=null;this.timer.lapReference=null;if(this.timer.last)this.timer.last={...this.timer.last,delta:null};}}}
 record(race,weather,force=false){
  if(this.race!==race||this.ended)return;
  this.weatherChanged(weather);const c=race.cars[race.playerIndex],t=race.time;
  if(!this.recordable){this.timer.record(t,c);return;}
  if(t>MAX_SECONDS||this.data.length/STRIDE>MAX_SECONDS*HZ+3598){this.timer.record(t,c);this.recordable=false;this.data.length=0;return;}
  const dt=this.lastStep===null?0:Math.max(0,t-this.lastStep);
  this.spin+=(finite(c.vx)*Math.sin(c.yaw)+finite(c.vz)*Math.cos(c.yaw))*dt/.30;
  this.lastStep=t;
  const special=race.events?.some(e=>e.id===c.id&&['jump','landing','jump-miss','recovery','finish'].includes(e.kind));
  if(this.flying){const frame=lapFrame(c,t,this.spin);this.flying.beginIfCrossed(frame,c.distance,this.timer);this.timer.record(t,c);this.flying.record(frame,c.distance,this.timer,special||force);this.best=this.flying.best;return;}
  this.timer.record(t,c);
  if(!force&&!special&&t-this.lastSample<1/HZ-1e-6)return;
  if(t-this.lastSample<1e-6&&this.data.length)this.data.length-=STRIDE;
  for(const field of GHOST_FIELDS)this.data.push(field==='time'?t:field==='spin'?this.spin:field==='air'?Number(!!c.air):finite(c[field],field==='roadYaw'?c.yaw:field==='surfaceGrade'?c.grade:0));
  this.lastSample=t;
 }
 ghost(time,out){if(!this.recordable||this.mixedWeather)return null;return this.flying?this.flying.ghost(time,out):this.best?sampleGhost(this.best,time,out):null;}
 async finish(race,weather){
  if(this.race!==race||this.ended)return null;
  this.record(race,weather,true);this.ended=true;
  const c=race.cars[race.playerIndex];if(!this.recordable||!c.finished||!Number.isFinite(c.finishTime)||!this.timer.snapshot(race.time).finished)return null;
  if(this.flying){const f=this.flying;await f.pending;return f.best?{saved:f.improved,persistent:f.persistent,record:f.best}:null;}
  const record={version:1,key:this.key,laps:race.lapGoal,bestTime:c.finishTime,splits:this.timer.splits.slice(),data:Float32Array.from(this.data)};
  if(!validGhost(record,this.key,race.lapGoal))return null;
  return await this.store.saveIfFaster(record);
 }
}
export function formatSplitTime(seconds){const hundredths=Math.round(Math.max(0,finite(seconds))*100);return Math.floor(hundredths/6000)+':'+String(Math.floor(hundredths/100)%60).padStart(2,'0')+'.'+String(hundredths%100).padStart(2,'0');}
export function formatSplitDelta(delta){return Number.isFinite(delta)?(delta<-.005?'−':'+')+Math.abs(delta).toFixed(2)+' s':'—';}
export function updateSectorHud(root,session,time,visible){
 if(!root)return;
 const timer=session.timer;if(!visible||!timer){root.hidden=true;return;}
 root.hidden=false;const state=timer.snapshot(time),last=state.last,s=session.best;
 const line=root.querySelector('[data-sector-line]'),split=root.querySelector('[data-sector-split]'),delta=root.querySelector('[data-sector-delta]'),caption=root.querySelector('[data-ghost-caption]');
 const write=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 write(line,'L'+state.lap+' · S'+state.sector+' / 3');
 write(split,last?'S'+last.sector+'  '+formatSplitTime(last.time):formatSplitTime(state.elapsed));
 write(delta,last&&Number.isFinite(last.delta)&&!session.mixedWeather?formatSplitDelta(last.delta):'—');
 delta.dataset.tone=last&&Number.isFinite(last.delta)&&!session.mixedWeather?last.delta<-.005?'faster':last.delta>.005?'slower':'even':'even';
 write(caption,session.mixedWeather?'Weather changed':session.solo?session.lapMode?s?'Best lap ghost '+formatSplitTime(s.bestTime):'Set your first lap':s?'Ghost PB '+formatSplitTime(s.bestTime):'First ghost run':last?.comparison||'Sector time');
}

export function renderSectorResults(root,session){
 if(!root||!session.timer?.splits.length){if(root)root.hidden=true;return;}
 root.hidden=false;root.open=false;
 const table=root.querySelector('tbody'),doc=root.ownerDocument;table.replaceChildren();
 const splits=session.timer.splits;
 for(let lap=0;lap<Math.ceil(splits.length/SECTORS);lap++){
  const row=doc.createElement('tr'),title=doc.createElement('th');title.scope='row';title.textContent=String(lap+1);row.append(title);
  for(let sector=0;sector<SECTORS;sector++){const i=lap*SECTORS+sector,cell=doc.createElement('td');cell.textContent=i<splits.length?formatSplitTime(splits[i]-(splits[i-1]||0)):'—';row.append(cell);}
  table.append(row);
 }
}
