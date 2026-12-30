// All durations use the 60 Hz race clock. The renderer and replay only read them.
import {clamp,wrap} from './physics.js';

export const BOOST_SECONDS=2, HIT_SECONDS=3;
export const WEAPONS=Object.freeze({oil:'Oil spill',missile:'Heat seeker',minigun:'Minigun'});
const weaponIds=Object.keys(WEAPONS);
const mod=(x,n)=>(x%n+n)%n;
const separation=(track,a,b)=>(mod(a-b+track.n/2,track.n)-track.n/2)*track.length/track.n;
const speed=c=>Math.hypot(c.vx,c.vz);
const rim=1e-8;
export function powerState(){
 return {boostLap:-1,boostTime:0,slowTime:0,hitBy:null,items:[],fireAfter:0,hits:0,boxesWon:0};
}
export const boostReady=c=>!c.finished&&c.lap>c.boostLap&&c.boostTime<=0&&c.slowTime<=0;
export const boostLevel=c=>c.boostTime>0?c.boostTime/BOOST_SECONDS:Number(c.lap>c.boostLap&&!c.finished);
export function raceEvent(race,kind,c,data={}){
 const e={kind,id:c.id,time:race.time,x:c.x,y:c.y,z:c.z,...data};
 race.events.push(e);
 if(kind!=='boost'&&kind!=='fire')race.effects.push(e);
}
// A reverse crossing or a recovery never grants an extra charge. The lap
// counter can decrease, while the last lap spent can only increase.
export function powerInput(race,c,cmd,dt,ai){
 if(c.boostTime>0)c.boostTime=c.boostTime<=dt+rim?0:c.boostTime-dt;
 if(c.slowTime>0)c.slowTime=c.slowTime<=dt+rim?0:c.slowTime-dt;
 if(c.slowTime===0)c.hitBy=null;
 if(boostReady(c)){
  const wants=ai?c.distance>race.track.n*(c.lap+.02+.021*(c.id%7))&&!c.air&&
   c._racecraft?.decision!=='jump'&&Math.abs(cmd.steer)<.31&&cmd.brake<.05&&
   cmd.throttle>.8&&speed(c)>6:cmd.boost;
  if(wants){
   c.boostLap=c.lap;c.boostTime=BOOST_SECONDS;
   raceEvent(race,'boost',c);
  }
 }
 // No free thrust when the wheels leave the road, or against the brake.
 if(c.boostTime>0&&!c.air&&!(cmd.brake>.05||cmd.handbrake>.05)){
  cmd.thrust=1;
  if(!ai)cmd.throttle=1;
 }
 if(c.slowTime>0)cmd.throttle=(cmd.throttle||0)*.42;
}
export function limitHitSpeed(c){
 const v=speed(c);
 if(v>8){c.vx*=8/v;c.vz*=8/v;}
}
function hit(race,c,owner,weapon){
 if(!c||c.id===owner||c.finished)return;
 c.boostTime=0;c.slowTime=HIT_SECONDS;c.hitBy=weapon;
 const oil=weapon==='oil',force=oil?2.6:weapon==='missile'?1.25:.75;
 const side=(c.lateral>0?-1:1)*force;
 c.vx=c.vx*.46+Math.cos(c.yaw)*side;
 c.vz=c.vz*.46-Math.sin(c.yaw)*side;
 c.w-=side*(oil?1.17:.68);
 limitHitSpeed(c);
 race.cars[owner].hits++;
 raceEvent(race,'hit',c,{owner,weapon});
}
function roadPoint(track,p,lateral,geo){
 const progress=mod(p,track.n),q=geo.routePose(track,progress,lateral);
 return {...q,progress,lateral,y:q.y+geo.rampElevation(progress,track)};
}
function ground(track,p,geo){
 p=mod(p,track.n);
 if(track.stuntGap!==false)return p>geo.JUMP_LANDING.end&&p<geo.RAMP.start;
 return !track.stunts?.some(s=>p>=s.start-3&&p<=s.end+8);
}
// Pick a gentle stretch in each sector. Keep the cubes off takeoffs and
// catches, including the disconnected Cascade ramp and user-made crests.
export function makeBattle(track,laps,geo,random=Math.random){
 const {n,length,width}=track,perMetre=n/length;
 const stations=[Math.min(.10,26/length),.39,.71].map((fraction,i)=>{
  let best=-Infinity,result;
  for(let j=-50;j<=50;j++){
   const p=geo.START_LINE+fraction*n+j*n/1000;
   if((p-geo.START_LINE)/perMetre<16||!ground(track,p,geo))continue;
   const a=geo.routePose(track,p-6*perMetre),b=geo.routePose(track,p+6*perMetre);
   const runIn=geo.routePose(track,p-30*perMetre);
   const score=-Math.abs(j)*(i?.002:.009)-Math.abs(wrap(a.yaw-b.yaw))-Math.abs(wrap(a.yaw-runIn.yaw))*.8;
   if(score>best){best=score;result=p;}
  }
  return result??geo.START_LINE+fraction*n;
 });
 const boxes=Array.from({length:laps},(_,lap)=>stations.map((p,i)=>{
  const lane=[-1.4,2.1,-.18][(i+lap)%3];
  return {...roadPoint(track,p,clamp(lane,1-width/2,width/2-1),geo),
   slot:i,lap,weapon:weaponIds[Math.floor(random()*weaponIds.length)],takenBy:null};
 }));
 return {boxes,slicks:[],missiles:[],volleys:[]};
}
export function nextBox(race,c){
 // After a successful grab, keep the racing line. A rival can still
 // break another box on contact, but won't chase every box in the lap.
 if(c.items.length||c.lastPickupLap===c.lap)return null;
 return race.battle.boxes[c.lap]?.find(b=>{
  const d=separation(race.track,b.progress,c.progress);
  return b.takenBy===null&&d>0&&d<55;
 });
}
function rememberPosition(c){
 c.oldX=c.x;c.oldZ=c.z;c.oldRespawns=c.respawns;
}
// Swept contact gives simultaneous contenders the same chance regardless
// of array order. Reject cars flying overhead or on another bridge branch.
function arrival(track,c,point,radius){
 if(c.air||c.finished||c.respawns!==c.oldRespawns||Math.abs(c.y-point.y)>1.35||
    Math.abs(separation(track,c.progress,point.progress))>5)return Infinity;
 const x=c.oldX-point.x,z=c.oldZ-point.z,dx=c.x-c.oldX,dz=c.z-c.oldZ;
 const d=x*x+z*z-radius*radius,dot=x*dx+z*dz,len=dx*dx+dz*dz;
 if(d<=0)return 0;
 if(dot>=0||dot*dot<len*d)return Infinity;
 const t=(-dot-Math.sqrt(dot*dot-len*d))/len;
 return t<=1?t:Infinity;
}
function firstContact(race,p,radius){
 let best=Infinity,first;
 for(const c of race.cars){
  if(c.id===p.owner||p.lap!==undefined&&p.lap!==c.lap)continue;
  const t=arrival(race.track,c,p,radius);
  if(t<best){best=t;first=c;}
 }
 return first;
}
function collect(race){
 const seen=new Set();
 for(const car of race.cars){
  if(car.finished||seen.has(car.lap))continue;
  seen.add(car.lap);
  for(const b of race.battle.boxes[car.lap]||[]){
   if(b.takenBy!==null)continue;
   const c=firstContact(race,b,2.32);
   if(!c)continue;
   b.takenBy=c.id;c.items.push(b.weapon);c.boxesWon++;c.lastPickupLap=c.lap;
   c.fireAfter=Math.max(c.fireAfter,race.time+(race.playerIndex===c.id?0:.42));
   raceEvent(race,'pickup',c,{x:b.x,y:b.y+1.25,z:b.z,weapon:b.weapon,slot:b.slot});
  }
 }
}
// A seeker follows the actual course to the nearest car in front. The
// leader may lock a pursuing rival. The signed route distance handles seams.
export function missileTarget(race,c){
 let best=Infinity,target;
 for(const o of race.cars){
  if(o===c||o.finished)continue;
  const gap=separation(race.track,o.progress,c.progress),score=Math.abs(gap)+(gap<0?25:0);
  if(score<best){best=score;target=o;}
 }
 return target;
}
export function gunTarget(race,c){
 const fx=Math.sin(c.yaw),fz=Math.cos(c.yaw);
 let nearest=Infinity,target;
 for(const o of race.cars){
  if(o===c||o.finished)continue;
  const x=o.x-c.x,z=o.z-c.z,along=x*fx+z*fz,d=Math.hypot(x,z);
  // The turret swivels to a pursuer if the road ahead is empty.
  const score=d+(along<0?36:0);
  if(d>36||score>=nearest)continue;
  // A straight tracer can't cut through a switchback or a flyover.
  if(Math.abs(o.y-c.y)>1.55+.13*d||Math.abs(separation(race.track,o.progress,c.progress))>d*1.13+3)continue;
  nearest=score;target=o;
 }
 return target;
}
export function canDropOil(race,c,geo){
 return !c.air&&!geo.inJumpGap(c.progress-3.4*race.track.n/race.track.length,race.track);
}
function fire(race,c,ai,geo){
 const {battle,track,time}=race,weapon=c.items[0],step=track.n/track.length;
 if(!weapon||c.fireAfter>time)return;
 if(weapon==='oil'){
  if(!canDropOil(race,c,geo))return;
  if(ai&&!race.cars.some(o=>o!==c&&!o.finished&&separation(track,c.progress,o.progress)>0&&
   separation(track,c.progress,o.progress)<45)&&time<c.fireAfter+2)return;
  battle.slicks.push({...roadPoint(track,c.progress-3.4*step,c.lateral,geo),owner:c.id,until:time+14});
 }else if(weapon==='missile'){
  const o=missileTarget(race,c);
  if(!o)return;
  battle.missiles.push({owner:c.id,target:o.id,progress:c.progress,lateral:c.lateral,x:c.x,y:c.y+1.1,z:c.z,
    yaw:c.yaw,launched:time,until:time+Math.max(8,track.length/38)});
 }else{
  if(ai&&!gunTarget(race,c)&&time<c.fireAfter+6)return;
  battle.volleys.push({owner:c.id,next:time,left:12,hit:new Set()});
 }
 c.items.shift();c.fireAfter=time+(weapon==='minigun'?1.05:.55);
 raceEvent(race,'fire',c,{weapon});
}
function volley(race,v){
 const c=race.cars[v.owner];
 if(c.finished)return false;
 if(race.time+rim<v.next)return true;
 const target=gunTarget(race,c),fx=Math.sin(c.yaw),fz=Math.cos(c.yaw),side=v.left%2?.63:-.63;
 const aim=target?Math.atan2(target.x-c.x,target.z-c.z):c.yaw;
 const x=c.x+Math.sin(aim)*.88+fz*side*.33,y=c.y+1.26,z=c.z+Math.cos(aim)*.88-fx*side*.33;
 raceEvent(race,'shot',c,{x,y,z,tx:target?.x??x+fx*34,ty:target?target.y+.6:y+34*Math.tan(c.grade),tz:target?.z??z+fz*34,target:target?.id});
 if(target&&!v.hit.has(target.id)){
  v.hit.add(target.id);hit(race,target,c.id,'minigun');
 }
 v.next+=.083;
 return --v.left>0;
}
function chase(race,m,dt,geo){
 const {track,time}=race,o=race.cars[m.target];
 if(time>=m.until||o.finished)return false;
 const gap=separation(track,o.progress,m.progress),age=time-m.launched;
 const delta=clamp(gap,-48*dt,48*dt);
 const lateral=m.lateral+clamp(o.lateral-m.lateral,-18*dt,18*dt);
 const p=roadPoint(track,m.progress+delta*track.n/track.length,lateral,geo);
 const lock=clamp(1-Math.abs(gap)/10,0,1);
 const y=p.y+1.25+Math.sin(Math.min(1,age*2)*Math.PI)*1.45;
 m.yaw=Math.atan2(p.x-m.x,p.z-m.z);
 Object.assign(m,{progress:p.progress,lateral,x:p.x,y:y+(o.y+.75-y)*lock,z:p.z});
 if(age>=.27&&Math.abs(gap)<3&&Math.hypot(m.x-o.x,m.y-o.y-.65,m.z-o.z)<2.1){
  hit(race,o,m.owner,'missile');return false;
 }
 return true;
}
export function beginBattleStep(race,input,autopilot,geo){
 for(const c of race.cars){
  rememberPosition(c);
  if(c.finished||!c.items.length)continue;
  const ai=autopilot||c.id!==race.playerIndex;
  if(ai||input.fire)fire(race,c,ai,geo);
 }
}
export function endBattleStep(race,dt,geo){
 const b=race.battle;
 collect(race);
 b.slicks=b.slicks.filter(s=>{
  if(race.time>=s.until)return false;
  const victim=firstContact(race,s,2.72);
  if(victim)hit(race,victim,s.owner,'oil');
  return !victim;
 });
 b.missiles=b.missiles.filter(m=>chase(race,m,dt,geo));
 b.volleys=b.volleys.filter(v=>volley(race,v));
}
