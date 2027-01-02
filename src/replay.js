// Drive Maniac Race Theatre. A bounded, packed recording of actual fixed-step
// poses and events, not a second simulation. Presentation can freely seek,
// slow down, orbit and revisit a race without changing any live race fields.
import {routePose} from './race-engine.js';
import {clamp,wrap} from './physics.js';

export const REPLAY_SAMPLE_HZ=20,REPLAY_MAX_SECONDS=20*60;
export const REPLAY_SPEEDS=Object.freeze([.25,.5,1,2]);
export const REPLAY_MODES=Object.freeze({cinematic:'Cinematic trackside',chase:'Chase camera',tilt:'Overhead / tilt-shift'});
const CHUNK=224,TAU=Math.PI*2;
const WEATHER=['sun','rain','snow','night'];
const KEYS=['x','y','z','vx','vz','yaw','roadYaw','grade','surfaceGrade','bank','pitch','roll','heave','steer','progress','lateral','slip','curbContact','air','finished','lap','rank','respawns','respawnFlickerUntil','spin','distance','boostTime','slowTime','paintWear'];
const INDEX=Object.freeze(Object.fromEntries(KEYS.map((k,i)=>[k,i])));
const DISCRETE=new Set(['curbContact','air','finished','lap','rank','respawns','respawnFlickerUntil','paintWear']);
const ANGLES=new Set(['yaw','roadYaw','spin']);
const BOOL=new Set(['curbContact','air','finished']);
const EVENT_TYPES=new Set(['jump','landing','jump-miss','impact','recovery','start','lap','finish','boost','hit','pickup','shot','fire']);
const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const mod=(a,n)=>((a%n)+n)%n;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>clamp(x,0,1)**2*(3-2*clamp(x,0,1));
const copyEvent=(e,time)=>Object.freeze({kind:e.kind,time,...Object.fromEntries(['id','a','b','speed','verticalSpeed','lap','failedAt','landing','x','y','z','tx','ty','tz','owner','target','slot'].filter(k=>Number.isFinite(e[k])).map(k=>[k,e[k]])),...(e.weapon?{weapon:e.weapon}:{}),...(typeof e.reason==='string'?{reason:e.reason}:{})});
const carSpeed=c=>Math.hypot(c.vx||0,c.vz||0);

export class ReplayRecorder{
 #chunks=new Map();#first=0;#count=0;#race=null;#spins=[];#lastStep=null;#lastSample=-Infinity;
 #world=null;
 #events=[];#clips=[];#drift=null;#jump=null;#carCount=0;#playerIndex=0;#trackN=1000;
 constructor({sampleRate=REPLAY_SAMPLE_HZ,maxSeconds=REPLAY_MAX_SECONDS}={}){
  this.sampleRate=clamp(finite(sampleRate,REPLAY_SAMPLE_HZ),1,60);
  this.capacity=Math.max(2,Math.ceil(clamp(finite(maxSeconds,REPLAY_MAX_SECONDS),.1,REPLAY_MAX_SECONDS)*this.sampleRate)+1);
 }
 reset(){
  this.#world=null;
  this.#chunks.clear();this.#first=this.#count=0;this.#race=null;this.#spins.length=0;
  this.#lastStep=null;this.#lastSample=-Infinity;this.#events=[];this.#clips=[];this.#drift=this.#jump=null;this.#carCount=0;
 }
 get frameCount(){return this.#count;}
 get available(){return this.#count>1&&this.endTime-this.startTime>.05;}
 get startTime(){return this.#count?this.#timeAt(0):0;}
 get endTime(){return this.#count?this.#timeAt(this.#count-1):0;}
 get allocatedBytes(){let n=0;for(const c of this.#chunks.values())n+=c.data.byteLength+c.time.byteLength+c.weather.byteLength+c.throttle.byteLength+(c.carWeather?.byteLength||0);return n;}
 #getSlot(i,write=false){
  const id=mod(this.#first+i,this.capacity),block=Math.floor(id/CHUNK),offset=id%CHUNK;
  let c=this.#chunks.get(block);
  if(!c&&write){
   const size=Math.min(CHUNK,this.capacity-block*CHUNK);
   c={data:new Float32Array(size*this.#carCount*KEYS.length),time:new Float64Array(size),weather:new Uint8Array(size),throttle:new Float32Array(size)};
   this.#chunks.set(block,c);
  }
  return [c,offset];
 }
 #timeAt(i){const [c,o]=this.#getSlot(i);return c.time[o];}
 #addClip(kind,t0,t1,score,peak){
  if(!(t1>t0)||!Number.isFinite(score))return;
  this.#clips.push({kind,start:t0,end:t1,score,peak});
  // Bounded selection even in an hour-long session. Prefer strong clips.
  if(this.#clips.length>64){this.#clips.sort((a,b)=>b.score-a.score||b.end-a.end);this.#clips.length=64;}
 }
 #endDrift(time){
  const d=this.#drift;this.#drift=null;
  if(!d||d.duration<.36||d.integral<.35)return;
  this.#addClip('drift',Math.max(0,d.start-.65),time+.75,d.integral+d.peak*.4,d.peakTime);
 }
 #inspect(race,time,dt){
  const c=race.cars[this.#playerIndex],speed=carSpeed(c),slip=Math.abs(c.slip||0);
  if(!c.air&&!c.finished&&speed>=7&&slip>=.19){
   const d=this.#drift??(this.#drift={start:Math.max(0,time-dt),duration:0,integral:0,peak:0,peakTime:time});
   const strength=speed*slip;d.duration+=dt;d.integral+=strength*dt;
   if(strength>d.peak){d.peak=strength;d.peakTime=time;}
  }else if(this.#drift){this.#endDrift(time);}
  for(const raw of race.events||[]){
   if(!EVENT_TYPES.has(raw.kind))continue;
   const e=copyEvent(raw,time);this.#events.push(e);
   if(e.id!==this.#playerIndex)continue;
   if(e.kind==='jump')this.#jump={time,speed:finite(e.speed,speed),verticalSpeed:finite(e.verticalSpeed)};
   else if(e.kind==='landing'||e.kind==='jump-miss'){
    const j=this.#jump;this.#jump=null;
    if(j)this.#addClip(e.kind==='landing'?'jump':'missed jump',Math.max(0,j.time-1.1),time+1.35,5+(time-j.time)*4+j.verticalSpeed*2+(e.kind==='landing'?2:0),(j.time+time)/2);
   }else if(e.kind==='recovery')this.#jump=null;
  }
  // Never keep an unbounded event history, independent of record duration.
  if(this.#events.length>4096)this.#events.splice(0,this.#events.length-4096);
 }
 record(race,{weather='sun',throttle=0,force=false,carWeather=null}={}){
  if(!race||!Array.isArray(race.cars)||!race.cars.length||!Number.isFinite(race.time)||race.time<0)return false;
  if(this.#race!==race||this.#carCount!==race.cars.length||race.time<(this.#lastStep??0)){
   this.reset();this.#race=race;this.#carCount=Math.min(race.cars.length,10);
   this.#playerIndex=clamp(race.playerIndex??0,0,this.#carCount-1);this.#trackN=Math.max(1,race.track?.n||1000);this.#spins=Array(this.#carCount).fill(0);
  }
  const time=race.time,dt=this.#lastStep===null?0:Math.max(0,time-this.#lastStep);
  if(this.#lastStep===null||dt>1e-8){
   for(let i=0;i<this.#carCount;i++){const c=race.cars[i],yaw=finite(c.yaw);this.#spins[i]=mod(this.#spins[i]+(finite(c.vx)*Math.sin(yaw)+finite(c.vz)*Math.cos(yaw))*dt/.30,TAU);}
   this.#inspect(race,time,dt);this.#lastStep=time;
  }
  // Every actual jump/landing/recovery/finish is written at its real step,
  // regardless of the normal rate, so discontinuities never fly through walls.
  const event=race.events?.some(e=>['jump','landing','jump-miss','recovery','finish','hit','pickup','fire','boost'].includes(e.kind)||(e.kind==='impact'&&e.paintScuff));
  if(!force&&!event&&this.#count&&time-this.#lastSample<1/this.sampleRate-1e-7)return false;
  const same=this.#count&&Math.abs(time-this.#lastSample)<1e-8;
  if(!same&&this.#count===this.capacity){this.#first=(this.#first+1)%this.capacity;this.#count--;}
  const i=same?this.#count-1:this.#count++, [c,o]=this.#getSlot(i,true),stride=this.#carCount*KEYS.length;
  c.time[o]=time;c.weather[o]=Math.max(0,WEATHER.indexOf(weather));c.throttle[o]=clamp(finite(throttle),0,1);
  for(let car=0;car<this.#carCount;car++){
   const source=race.cars[car],base=o*stride+car*KEYS.length;
   for(let k=0;k<KEYS.length;k++){
    const key=KEYS[k];let value=key==='spin'?this.#spins[car]:BOOL.has(key)?Number(Boolean(source[key])):finite(source[key],key==='roadYaw'?finite(source.yaw):key==='surfaceGrade'?finite(source.grade):0);
    c.data[base+k]=value;
   }
  }
  // Optional packed retained surface state; 8 bytes/car/sample. Unlike
  // reconstructing from replay speed, this survives arbitrary seek exactly
  // (within 1/255 state precision), without touching the live race.
  if(carWeather){
   c.carWeather??=new Uint8Array(c.time.length*this.#carCount*8);
   for(let car=0;car<this.#carCount;car++)for(let k=0;k<8;k++){
    const x=carWeather[car*8+k]||0,u=k===4||k===5?(x+1)*.5:k===6?x/TAU:x;
    c.carWeather[(o*this.#carCount+car)*8+k]=Math.round(clamp(u,0,1)*255);
   }
  }
  // Record the visible lap only. Sufficient for forward playback and seeking.
  if(race.battle){
   const {boxes,slicks,missiles}=race.battle,lap=race.cars[this.#playerIndex].lap;
   c.world??=[];
   // Static crates and spills usually stay unchanged for many seconds.
   // Share that snapshot across samples, copying moving seekers only.
   const prev=this.#world,available=(boxes[lap]||[]).filter(b=>b.takenBy===null);
   const sameBoxes=prev?.lap===lap&&prev.boxes.length===available.length;
   const sameOil=prev?.slicks.length===slicks.length&&slicks.every((s,i)=>s.until===prev.slicks[i].until&&s.owner===prev.slicks[i].owner);
   if(!sameBoxes||!sameOil||prev?.missiles.length||missiles.length){
    this.#world={lap,boxes:sameBoxes?prev.boxes:available.map(b=>({...b})),
     slicks:sameOil?prev.slicks:slicks.map(s=>({...s})),missiles:missiles.map(m=>({...m}))};
   }
   c.world[o]=this.#world;
  }
  this.#lastSample=time;
  // Retain only real events and clips overlapping the available window.
  if(this.#first){const start=this.startTime;while(this.#events.length&&this.#events[0].time<start)this.#events.shift();this.#clips=this.#clips.filter(q=>q.end>=start);}
  return true;
 }
 sample(time,out={}){
  if(!this.#count)return null;
  time=clamp(finite(time,this.startTime),this.startTime,this.endTime);
  let lo=0,hi=this.#count-1;
  while(lo<hi){let mid=(lo+hi+1)>>1;if(this.#timeAt(mid)<=time+1e-9)lo=mid;else hi=mid-1;}
  const ahead=Math.min(lo+1,this.#count-1),aTime=this.#timeAt(lo),bTime=this.#timeAt(ahead),u=ahead===lo?0:clamp((time-aTime)/(bTime-aTime),0,1);
  const [a,ao]=this.#getSlot(lo),[b,bo]=this.#getSlot(ahead),stride=this.#carCount*KEYS.length;
  out.cars??=[];out.cars.length=this.#carCount;out.time=time;out.playerIndex=this.#playerIndex;out.weather=WEATHER[a.weather[ao]];out.throttle=mix(a.throttle[ao],b.throttle[bo],u);
  for(let car=0;car<this.#carCount;car++){
   const v=out.cars[car]??(out.cars[car]={}),i=ao*stride+car*KEYS.length,j=bo*stride+car*KEYS.length;
   const teleported=a.data[i+INDEX.respawns]!==b.data[j+INDEX.respawns]||Math.hypot(a.data[i+INDEX.x]-b.data[j+INDEX.x],a.data[i+INDEX.y]-b.data[j+INDEX.y],a.data[i+INDEX.z]-b.data[j+INDEX.z])>3.5;
   const p=teleported?0:u;v.id=car;
   for(let k=0;k<KEYS.length;k++){
    const key=KEYS[k],x=a.data[i+k],y=b.data[j+k];
    let z=DISCRETE.has(key)?x:ANGLES.has(key)?wrap(x+wrap(y-x)*p):key==='progress'?mod(x+(mod(y-x+this.#trackN/2,this.#trackN)-this.#trackN/2)*p,this.#trackN):mix(x,y,p);
    v[key]=BOOL.has(key)?Boolean(z):z;
   }
  }
  if(a.carWeather||b.carWeather){
   if(!out.carWeather||out.carWeather.length!==this.#carCount*8)out.carWeather=new Float32Array(this.#carCount*8);
   for(let car=0;car<this.#carCount;car++)for(let k=0;k<8;k++){
    const neutral=k===4||k===5?128:0,i=(ao*this.#carCount+car)*8+k,j=(bo*this.#carCount+car)*8+k;
    const x=(a.carWeather?.[i]??neutral)/255,y=(b.carWeather?.[j]??neutral)/255;
    out.carWeather[car*8+k]=k===6?mod(x+mod(y-x+.5,1)*u-.5*u,1)*TAU:k===4||k===5?mix(x,y,u)*2-1:mix(x,y,u);
   }
  }else out.carWeather=null;
  out.player=out.cars[out.playerIndex];
  const world=a.world?.[ao];
  out.battle=null;
  out.effects=this.eventsBetween(time-1.2,time).filter(e=>['hit','shot','pickup','impact'].includes(e.kind));
  if(world){
   const missiles=world.missiles.map(m=>{
    const n=b.world[bo].missiles.find(other=>other.owner===m.owner&&other.launched===m.launched);
    return n?{...m,x:mix(m.x,n.x,u),y:mix(m.y,n.y,u),z:mix(m.z,n.z,u)}:{...m};
   });
   out.battle={boxes:{[world.lap]:world.boxes.map(p=>({...p}))},slicks:world.slicks.map(p=>({...p})),missiles};
  }
  return out;
 }
 eventsBetween(from,to){
  if(!(to>from))return [];
  // Sorted events; split via binary search for normal playback or long seek.
  let lo=0,hi=this.#events.length;
  while(lo<hi){let mid=(lo+hi)>>1;if(this.#events[mid].time<=from+1e-8)lo=mid+1;else hi=mid;}
  const out=[];for(let i=lo;i<this.#events.length&&this.#events[i].time<=to+1e-8;i++)out.push({...this.#events[i]});
  return out;
 }
 highlights(limit=8){
  const clips=this.#clips.slice();
  const d=this.#drift;if(d&&d.duration>=.36&&d.integral>=.35)clips.push({kind:'drift',start:d.start-.65,end:this.endTime,score:d.integral+d.peak*.4,peak:d.peakTime});
  const j=this.#jump;if(j&&this.endTime-j.time>.25)clips.push({kind:'jump',start:j.time-1.1,end:this.endTime,score:5+j.verticalSpeed*2,peak:j.time});
  const result=[],ranked=clips.sort((a,b)=>b.score-a.score||a.start-b.start);
  const append=q=>{
   if(result.length>=limit)return false;
   const start=Math.max(this.startTime,q.start),end=Math.min(this.endTime,q.end);if(end-start<.25)return false;
   if(result.some(v=>v.kind===q.kind&&Math.min(v.end,end)-Math.max(v.start,start)>(end-start)*.60))return false;
   result.push({...q,start,end,peak:clamp(q.peak,start,end)});return true;
  };
  // Faster drivers can generate so much sustained drift that an unweighted
  // score list buries every successful jump. Reserve half the default reel
  // for actual clean landings when present, then rank all remaining action.
  if(limit>=2){
   let saved=0;for(const q of ranked)if(q.kind==='jump'&&append(q)&&++saved>=Math.floor(limit/2))break;
   for(const q of ranked)if(q.kind==='drift'&&append(q))break;
  }
  for(const q of ranked){if(result.length>=limit)break;append(q);}
  return result.sort((a,b)=>a.start-b.start);
 }
}

const pos=(x,y,z)=>({x,y,z});
function blendCamera(a,b,u){return{position:pos(mix(a.position.x,b.position.x,u),mix(a.position.y,b.position.y,u),mix(a.position.z,b.position.z,u)),target:pos(mix(a.target.x,b.target.x,u),mix(a.target.y,b.target.y,u),mix(a.target.z,b.target.z,u)),fov:mix(a.fov,b.fov,u),tilt:b.tilt};}
function orbitCamera(c,aspect,overhead=false){
 const road=finite(c.roadYaw,c.yaw),heading=road+wrap(c.yaw-road)*.30,wide=clamp((1.35-aspect)*8,0,10),az=overhead?.62:heading+Math.PI,elev=overhead?1.28:.60,d=(overhead?32:20)+wide;
 const target=pos(c.x,c.y+.76,c.z),horizontal=Math.cos(elev)*d;
 return {target,position:pos(target.x+Math.sin(az)*horizontal,target.y+Math.sin(elev)*d,target.z+Math.cos(az)*horizontal),fov:overhead?48:50,tilt:overhead};
}
const SHOT_SECONDS=3.4;
function tracksideCamera(recording,frame,track,aspect,index,scratch){
 const centerTime=recording.startTime+(index+.57)*SHOT_SECONDS,anchor=recording.sample(centerTime,scratch)?.player??frame.player;
 const road=track?.samples?.length?routePose(track,anchor.progress):{yaw:anchor.roadYaw};
 const side=index%2===0?1:-1,forward=index%3===0?8:index%3===1?-4:1,s=finite(road.yaw),portrait=clamp((1-aspect)*5,0,3);
 let px=anchor.x+Math.cos(s)*side*(11+portrait)+Math.sin(s)*forward,pz=anchor.z-Math.sin(s)*side*(11+portrait)+Math.cos(s)*forward;
 // Trackside elevated boom: stay above the subject even on an uphill approach.
 const py=Math.max(anchor.y+9+portrait,frame.player.y+5.0);
 const player=frame.player,target=pos(player.x+player.vx*.055,player.y+.85,player.z+player.vz*.055);
 return {position:pos(px,py,pz),target,fov:47,tilt:false};
}
export function replayCamera(recording,frame,track,aspect=16/9,mode='cinematic',scratchA={},scratchB={}){
 if(!frame?.player)return null;
 if(mode==='chase'||mode==='tilt')return orbitCamera(frame.player,aspect,mode==='tilt');
 const relative=Math.max(0,frame.time-recording.startTime),index=Math.floor(relative/SHOT_SECONDS),phase=relative/SHOT_SECONDS-index;
 let shot=tracksideCamera(recording,frame,track,aspect,index,scratchA);
 // Smoothly swing between anchored cameras instead of cutting or attaching
 // the camera to the player. A slow/fast scrub is always the same camera pose.
 if(phase>.76)shot=blendCamera(shot,tracksideCamera(recording,frame,track,aspect,index+1,scratchB),smooth((phase-.76)/.24));
 return shot;
}

export class ReplayPlayer{
 constructor(recording){this.recording=recording;this.active=false;this.playing=false;this.speed=1;this.mode='cinematic';this.time=0;this.frame={};this.clipEnd=null;this.oldMode=null;this.modeBlend=1;this.cameraA={};this.cameraB={};this.seekVersion=0;}
 get available(){return this.recording.available;}
 open(){
  if(!this.available)return false;
  this.active=true;this.mode='cinematic';this.oldMode=null;this.modeBlend=1;this.speed=1;this.clipEnd=null;
  this.seek(this.recording.startTime);this.playing=true;return true;
 }
 close(){this.active=false;this.playing=false;this.clipEnd=null;this.oldMode=null;}
 seek(time){
  if(!this.available)return null;
  this.time=clamp(finite(time,this.recording.startTime),this.recording.startTime,this.recording.endTime);this.clipEnd=null;this.seekVersion++;
  return this.frame=this.recording.sample(this.time,this.frame);
 }
 setSpeed(speed){if(REPLAY_SPEEDS.includes(Number(speed)))this.speed=Number(speed);}
 setMode(mode){if(!Object.hasOwn(REPLAY_MODES,mode)||mode===this.mode)return;this.oldMode=this.mode;this.mode=mode;this.modeBlend=0;}
 play(){if(!this.active)return;if(this.time>=this.recording.endTime-1e-5)this.seek(this.recording.startTime);this.playing=true;}
 pause(){this.playing=false;}
 toggle(){this.playing?this.pause():this.play();}
 selectHighlight(clip){if(!this.active||!clip||!Number.isFinite(clip.start)||!Number.isFinite(clip.end))return;this.seek(clip.start);this.clipEnd=clamp(clip.end,this.time,this.recording.endTime);this.setSpeed(.5);this.playing=true;}
 tick(dt){
  if(!this.active)return null;
  const before=this.time;
  if(this.playing){const end=this.clipEnd??this.recording.endTime;this.time=Math.min(end,this.time+clamp(finite(dt),0,.25)*this.speed);if(this.time>=end-1e-8){this.playing=false;this.clipEnd=null;}}
  this.frame=this.recording.sample(this.time,this.frame);
  return {frame:this.frame,delta:this.time-before,events:this.recording.eventsBetween(before,this.time)};
 }
 camera(track,aspect,dt=0){
  let shot=replayCamera(this.recording,this.frame,track,aspect,this.mode,this.cameraA,this.cameraB);
  if(this.oldMode&&this.modeBlend<1){
   const prior=replayCamera(this.recording,this.frame,track,aspect,this.oldMode,this.cameraA,this.cameraB);
   this.modeBlend=Math.min(1,this.modeBlend+Math.max(0,dt)/.55);shot=blendCamera(prior,shot,smooth(this.modeBlend));
   if(this.modeBlend>=1)this.oldMode=null;
  }
  return shot;
 }
}

const fmt=s=>Math.floor(Math.max(0,s)/60)+':'+(Math.max(0,s)%60).toFixed(1).padStart(4,'0');
export function mountReplayControls(document,player,{onOpen=()=>{},onClose=()=>{},onChange=()=>{},can3d=()=>true}={}){
 const makeEntry=(parent,id)=>{
  if(!parent)return null;const b=document.createElement('button');b.type='button';b.id=id;b.textContent='Watch replay';b.hidden=true;b.className='replay-entry';b.addEventListener('click',()=>{if(player.available)onOpen();});parent.append(b);return b;
 };
 const menu=makeEntry(document.querySelector('#menu .secondary'),'watchReplay'),result=makeEntry(document.querySelector('#result .result-actions')||document.querySelector('#result .result-card'),'watchFinishReplay');
 const style=document.createElement('style');style.textContent=`
 #replayHud{position:absolute;z-index:7;left:max(8px,env(safe-area-inset-left));right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));width:min(760px,calc(100% - 16px));max-width:calc(100% - env(safe-area-inset-left) - env(safe-area-inset-right) - 16px);margin:auto;padding:12px;border:1px solid #ffffff35;border-radius:12px;background:#071724ec;box-shadow:0 6px 26px #0006;color:#f1f9fb;font-size:14px;touch-action:pan-y}
 #replayHud[hidden]{display:none!important}
 #replayHud header{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
 #replayHud header strong{letter-spacing:.09em;color:#ffce42;font-size:14px}
 #replayHud button,#replayHud select{min-height:40px;border:1px solid #ffffff45;background:#163240;color:#fff;border-radius:7px;padding:6px 9px;font:700 14px system-ui,sans-serif;touch-action:manipulation;min-width:0}
 #replayHud .replay-play{background:#ffce42;color:#15212a;border-color:#ffce42}
 #replayHud .replay-row{display:grid;grid-template-columns:auto minmax(0,1.4fr) minmax(70px,.72fr) minmax(0,1.2fr);gap:7px;align-items:end}
 #replayHud label{display:flex;flex-direction:column;gap:3px;min-width:0;color:#c0dde4;font-size:12px;font-weight:750}
 #replayHud #replayTimeline{display:block;width:100%;min-height:24px;margin:3px 0 7px;accent-color:#ffce42;touch-action:none}
 #replayHud #replayClock{font-variant-numeric:tabular-nums;color:#dcecf1;font-size:12px}
 .replay-entry{min-height:41px;white-space:normal}
 #result .replay-entry{width:100%;margin-top:0}
 @media(max-width:520px){#replayHud{padding:8px}#replayHud .replay-row{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#replayHud .replay-play{grid-row:1}#replayHud button,#replayHud select{font-size:12px;min-height:36px}#replayHud #replayTimeline{margin:0 0 5px}}
 @media(orientation:landscape) and (max-height:450px){#replayHud{padding:6px 9px}#replayHud header{margin:0}#replayHud .replay-row{grid-template-columns:auto minmax(0,1.4fr) minmax(62px,.65fr) minmax(0,1.3fr)}#replayHud button,#replayHud select{min-height:34px}}
 `;document.head.append(style);
 const hud=document.createElement('section');hud.id='replayHud';hud.hidden=true;hud.setAttribute('aria-label','Race replay controls');
 hud.innerHTML='<header><strong>RACE THEATRE • REPLAY</strong><output id="replayClock">0:00.0</output><button type="button" id="closeReplay">Exit</button></header><input id="replayTimeline" aria-label="Replay time" type="range" min="0" max="0" step="0.01" value="0"><div class="replay-row"><button type="button" class="replay-play" id="replayPlay">Pause</button><label>Camera<select id="replayCamera" aria-label="Replay camera"></select></label><label>Speed<select id="replaySpeed" aria-label="Replay speed"><option value="0.25">¼×</option><option value="0.5">½×</option><option value="1">1×</option><option value="2">2×</option></select></label><label>Highlights<select id="replayHighlights" aria-label="Replay highlight"><option value="">Full race</option></select></label></div>';
 document.body.append(hud);
 const $=id=>hud.querySelector('#'+id),timeline=$('replayTimeline'),camera=$('replayCamera'),speed=$('replaySpeed'),highlights=$('replayHighlights'),play=$('replayPlay'),clock=$('replayClock');let clips=[],showing=false,lastClock='',lastTime=NaN,lastHighlight='';
 const updateEntries=()=>{for(const button of [menu,result])if(button)button.hidden=!player.available;};
 const sync=()=>{
  const active=player.active;hud.hidden=!active;updateEntries();
  if(!active){showing=false;return;}
  if(!showing){
   showing=true;timeline.min=String(player.recording.startTime);timeline.max=String(player.recording.endTime);
   camera.replaceChildren();for(const [value,text] of Object.entries(can3d()?REPLAY_MODES:{tilt:'Overhead (2D)'})){const option=document.createElement('option');option.value=value;option.textContent=text;camera.append(option);}
   if(!can3d())player.setMode('tilt');
   clips=player.recording.highlights();highlights.replaceChildren();
   const all=document.createElement('option');all.value='';all.textContent=clips.length?'Full race':'Full race · no highlights yet';highlights.append(all);
   clips.forEach((q,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=(q.kind[0].toUpperCase()+q.kind.slice(1))+' · '+fmt(q.peak);highlights.append(o);});highlights.value='';lastHighlight='';
  }
  if(camera.value!==player.mode)camera.value=player.mode;if(speed.value!==String(player.speed))speed.value=String(player.speed);
  const label=player.playing?'Pause':'Play';if(play.textContent!==label)play.textContent=label;
  if(Math.abs(player.time-lastTime)>.005||!Number.isFinite(lastTime)){timeline.value=String(player.time);lastTime=player.time;}
  const labelTime=fmt(player.time)+' / '+fmt(player.recording.endTime)+(player.recording.startTime>.05?' · recent':'');
  if(labelTime!==lastClock){clock.textContent=labelTime;lastClock=labelTime;}
 };
 $('closeReplay').addEventListener('click',()=>onClose());
 play.addEventListener('click',()=>{player.toggle();onChange('playback');sync();});
 timeline.addEventListener('input',()=>{player.seek(Number(timeline.value));highlights.value='';lastHighlight='';onChange('seek');sync();});
 camera.addEventListener('change',()=>{player.setMode(camera.value);onChange('camera');sync();});
 speed.addEventListener('change',()=>{player.setSpeed(Number(speed.value));onChange('speed');sync();});
 highlights.addEventListener('change',()=>{lastHighlight=highlights.value;if(lastHighlight===''){player.seek(player.recording.startTime);player.setSpeed(1);player.play();}else player.selectHighlight(clips[Number(lastHighlight)]);onChange('highlight');sync();});
 return {sync,updateEntries,focus(){play.focus?.({preventScroll:true});},get element(){return hud;}};
}
