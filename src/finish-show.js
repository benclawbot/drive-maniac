// A presentation copy carries the grid past the flag. Race timing,
// championship scores, and the last replay frame stay at the finish line.
import {routePose,rampElevation} from './race-engine.js';
import {clamp,wrap} from './physics.js';

export const FINISH_SECONDS=5.4;
const smooth=u=>u*u*(3-2*u);

export function createFinishShow(race,reduceMotion=false){
 const {track,playerIndex}=race,hero=race.cars[playerIndex];
 const cars=race.cars.map(c=>({...c,boostTime:0,slowTime:0}));
 const frame={track,playerIndex,cars,time:race.time,battle:null,effects:[],celebration:0};
 const initial=cars.map(c=>{
  const headStart=c.finished?Math.max(0,hero.finishTime-c.finishTime):0;
  const v=clamp(Math.hypot(c.vx,c.vz),7,23);
  return {v,lead:Math.min(headStart*7,55),slip:wrap(c.yaw-c.roadYaw)};
 });
 function update(dt){
  const t=frame.celebration=Math.min(FINISH_SECONDS,frame.celebration+dt);
  frame.time=race.time+t;
  for(const c of cars){
   const start=race.cars[c.id],base=initial[c.id],k=1-Math.exp(-t*2.2);
   // Smoothly ease into a slow rolling lap. Preserve the line through
   // banked corners and damp the last drift rather than snapping the nose.
   const pace=6.4,fall=Math.exp(-t*1.5),v=pace+(base.v-pace)*fall;
   const travel=base.lead+pace*t+(base.v-pace)*(1-fall)/1.5;
   const p=(start.progress+travel*track.n/track.length)%track.n;
   const lateral=start.lateral*(1-k*.42);
   const q=routePose(track,p,lateral);
   Object.assign(c,q,{lateral,progress:p,y:q.y+rampElevation(p,track),yaw:q.yaw+base.slip*(1-k),
     vx:v*Math.sin(q.yaw),vz:v*Math.cos(q.yaw),air:false,steer:start.steer*(1-k),
     pitch:start.pitch*(1-k),roll:start.roll*(1-k),heave:start.heave*(1-k)});
  }
  return t>=FINISH_SECONDS;
 }
 function shot(aspect){
  const c=cars[playerIndex],phase=reduceMotion?.42:smooth(frame.celebration/FINISH_SECONDS);
  const lens=clamp(1/Math.sqrt(aspect),1,1.62),angle=c.roadYaw+2.74-phase*2.68;
  const radius=(11.8-phase*4.1)*lens;
  return {x:c.x+Math.sin(angle)*radius,y:c.y+(9.4-4*phase)*lens,z:c.z+Math.cos(angle)*radius,fov:47};
 }
 return {frame,update,shot,rank:hero.rank};
}
export function finishTitle(race){
 const p=race.cars[race.playerIndex];
 if(race.cars.length===1)return 'Trial complete';
 if(p.rank===1)return 'Victory!';
 if(p.rank===2)return '2nd place';
 if(p.rank===3)return '3rd place';
 return p.rank+'th place';
}

// Scale the camera kick in screen space, with a shorter pulse on a scrape.
// No accumulated changes to the player's orbit or preferences.
export function hitShake(race,reduceMotion=false){
 if(reduceMotion)return null;
 const c=race.cars[race.playerIndex];
 let strength=0;
 for(const e of race.effects){
  const age=race.time-e.time;
  if(age<0||age>.48)continue;
  let amount=0;
  if(e.kind==='hit'){
   const d=Math.hypot(e.x-c.x,e.y-c.y,e.z-c.z);
   amount=(e.weapon==='missile'?1:e.weapon==='oil'?.63:.78)*(c.id===e.id?1:Math.max(c.id===e.owner?.28:0,.55*clamp(1-d/35,0,1)));
  }else if(e.kind==='impact'&&(e.a===c.id||e.b===c.id)&&e.speed>5)amount=Math.min(.48,e.speed*.035);
  strength=Math.max(strength,amount*(1-age/.48)**2);
 }
 if(strength<=0)return null;
 const t=race.time;
 return {x:strength*(.013*Math.cos(t*89)+.006*Math.sin(t*129)),
  y:strength*.015*Math.sin(t*104),roll:strength*.021*Math.cos(t*74)};
}
