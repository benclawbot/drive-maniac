// Opponent racecraft generates the same throttle, steering and braking inputs
// a player uses. No velocity assignment, teleport, lap shortcut or catch-up
// boost. Track station is wrapped explicitly at the finish line.
import {clamp,wrap,MAX_DRIVE_SPEED} from './physics.js';
import {getRivalProfile,rivalPaceFactor,rivalRaceTraits} from './rival-personality.js';
import {contactDirtBlend,dirtAt} from './circuit-surfaces.js';
const mod=(x,n)=>((x%n)+n)%n;
const signed=(a,b,n)=>mod(a-b+n/2,n)-n/2;
const speedOf=c=>Math.hypot(c.vx,c.vz);
const raceTraits=Object.freeze({
 easy:{aggression:.60,headway:.63,passDelay:1.15,mistakeRate:.16,mistakeLoss:.16},
 normal:{aggression:.81,headway:.50,passDelay:.90,mistakeRate:.08,mistakeLoss:.10},
 hard:{aggression:.95,headway:.43,passDelay:.76,mistakeRate:.025,mistakeLoss:.055},
 expert:{aggression:1,headway:.39,passDelay:.68,mistakeRate:.005,mistakeLoss:.03}
});
// A pure integer hash of station-zone, lap and car ID. One mistake opportunity
// per sector, stable across frame rates, pauses, and identical race replays.
const hash=(a,b,c)=>{let x=Math.imul(a+31,0x9e3779b1)^Math.imul(b+71,0x85ebca6b)^Math.imul(c+139,0xc2b2ae35);x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;return (x>>>0)/4294967296;};
export function racecraftMistake(c,track,traits,eligible=true){
 const sectorSize=Math.max(1,Math.round(track.n/12)),zone=Math.floor(mod(c.progress,track.n)/sectorSize),phase=mod(c.progress,sectorSize)/sectorSize,lap=Math.max(0,Math.floor((c.distance??0)/track.n));
 if(!eligible||phase<.27||phase>.79||hash(c.id??0,lap,zone)>=traits.mistakeRate)return {loss:0,offset:0};
 const wave=Math.sin(Math.PI*(phase-.27)/.52);
 return {loss:wave*traits.mistakeLoss,offset:wave*(hash(c.id??0,lap+73,zone)>.5?1:-1)*.52};
}
function rivalsAlong(r,c,others,step){
 const result=[];for(const o of others){if(o===c||o.finished||Math.abs((o.y||0)-(c.y||0))>1.45||o.air!==c.air&&Math.abs((o.y||0)-(c.y||0))>.8)continue;
  const gap=signed(o.progress,c.progress,r.n)/step;if(gap< -22||gap>36)continue;
  result.push({o,gap,speed:speedOf(o)});
 }return result;
}
const laneIsOpen=(lane,rivals,speed,aggression)=>{
 for(const v of rivals){const separation=Math.abs(v.o.lateral-lane),closing=speed-v.speed;
  // Check current side-by-side and predictive envelopes, not only the lead car.
  if(separation<2.02){if(v.gap>-4.3&&v.gap<5.1)return false;const predicted=v.gap-closing*(.48+.20*(1-aggression));if(predicted> -4.0&&predicted<4.8)return false;}
 }return true;
};
function laneTransitionOpen(lane,current,rivals,speed,aggression){
 if(!laneIsOpen(lane,rivals,speed,aggression))return false;
 if(Math.abs(lane-current)<.55)return true;
 const lo=Math.min(lane,current)-1.75,hi=Math.max(lane,current)+1.75;
 return !rivals.some(v=>v.gap> -4.3&&v.gap<4.9&&v.o.lateral>lo&&v.o.lateral<hi);
}
function laneCost(lane,rivals,c,speed,preferred,traits){
 let cost=Math.abs(lane-c.lateral)*.38+Math.abs(lane-preferred)*.16;
 for(const v of rivals){const d=Math.abs(v.o.lateral-lane);if(d>2.1)continue;
  const ahead=v.gap,closing=speed-v.speed,predicted=ahead-closing*.63;
  if(ahead> -4.3&&ahead<4.6)cost+=18;
  if(predicted> -4.0&&predicted<5.0)cost+=9;
  if(ahead>4.6&&ahead<19&&closing>-.15)cost+=(19-ahead)*(.27+traits.aggression*.20);
 }
 return cost;
}
// Predict a continuous ramp's ballistic catch corridor before driving it.
// This only picks an ordinary throttle/braking target; it never alters the
// launch or landing physics, and the result is cached for the actual route.
const crestPlans=new WeakMap();
export function crestSafeSpeed(track,stunt,routePose){
 let plans=crestPlans.get(track);if(!plans){plans=new Map();crestPlans.set(track,plans);}
 if(plans.has(stunt))return plans.get(stunt);
 const origin=routePose(track,stunt.lip,0),step=track.n/track.length,tx=Math.sin(origin.yaw),tz=Math.cos(origin.yaw);
 let chosen=12;
 for(let speed=MAX_DRIVE_SPEED;speed>=12;speed-=.5){
  let maxSide=0,landed=false;
  // Ballistic travel is along the lip tangent, not the road spline.
  for(let t=.07;t<=2.0;t+=.07){
   const travel=speed*t,road=routePose(track,stunt.lip+travel*step,0);
   const dx=origin.x+tx*travel-road.x,dz=origin.z+tz*travel-road.z,side=(dx*road.nx+dz*road.nz);
   // Keep an extra margin for lane choice and imperfect yaw at take-off.
   maxSide=Math.max(maxSide,Math.abs(side)+travel*.045);
   if(origin.y+stunt.launchGrade*speed*t-4.905*t*t<=road.y+side*road.bank){
    landed=true;break;
   }
  }
  if(landed&&maxSide<=Math.max(.7,track.width*.5-2.35)){chosen=speed;break;}
 }
 plans.set(stunt,chosen);return chosen;
}
export function opponentRacecraft(r,c,grip=1,others=[],difficulty='normal',geometry,dt=1/60){
 const {routePose,curvature,AI_DIFFICULTIES,RAMP,JUMP_LANDING}=geometry,tune=AI_DIFFICULTIES[difficulty]||AI_DIFFICULTIES.normal,baseTraits=raceTraits[difficulty]||raceTraits.normal;
 const profile=getRivalProfile(c.id),dirtBlend=c.air?(r.gravel?1:0):contactDirtBlend(r,c),traits=rivalRaceTraits(profile,baseTraits,grip,r,dirtBlend);
 const speed=speedOf(c),step=r.n/r.length,p=mod(c.progress,r.n),bend=curvature(r,p),rivals=rivalsAlong(r,c,others,step);
 // Clamp lane to the actual same-level road envelope; jumps narrow to centre.
 const lineLimit=Math.max(.5,r.width*.5-1.62),baseLane=clamp(c.lane||0,-lineLimit,lineLimit),gapApproach=r.stuntGap!==false&&(p>RAMP.start-60||p<JUMP_LANDING.end);
 // Continuous crests also reward a clean, settled trajectory. Leave distinct
 // launch lanes available; the original physical gap remains centre-seeking.
 const crest=others.length>1&&r.stuntGap===false?r.stunts?.find(st=>p>=st.start-26*step&&p<=st.end+4*step):null,crestApproach=Boolean(crest),neutralJump=gapApproach||crestApproach;
 const state=c._racecraft??={lane:baseLane,cooldown:0,decision:'line'};state.cooldown=Math.max(0,state.cooldown-dt);
 const wantsBox=Number.isFinite(c.pickupLane)&&!neutralJump&&bend<.085;
 const preferred=wantsBox?clamp(c.pickupLane,-lineLimit,lineLimit):gapApproach?baseLane*.15:crestApproach?baseLane*.38:clamp(baseLane+profile.lineBias,-lineLimit,lineLimit);
 let lane=clamp(state.lane,-lineLimit,lineLimit),decision='line';
 if(neutralJump){
  // Don't cut across an occupied adjacent jump lane. When already airborne
  // keep the committed line; the kerb constraint and landing rules apply to
  // all cars, so the AI must not gain a free sideways correction.
  lane=crestApproach&&(c.air||!laneTransitionOpen(preferred,c.lateral,rivals,speed,traits.aggression))?clamp(c.lateral,-lineLimit,lineLimit):preferred;
  state.cooldown=0;decision='jump';
 }
 else if(!c.air&&state.cooldown>0&&Math.abs(lane-c.lateral)>.55&&!laneTransitionOpen(lane,c.lateral,rivals,speed,traits.aggression)){
  // A rival may enter the committed lane mid-pass. Yield at our current
  // position rather than steering suddenly across another occupied lane.
  lane=clamp(c.lateral,-lineLimit,lineLimit);state.cooldown=.12;decision='yield';
 }else if(!c.air&&state.cooldown<=0){
  const ahead=rivals.filter(v=>v.gap>2.8&&v.gap<20&&Math.abs(v.o.lateral-c.lateral)<2.0&&v.speed<speed+1.1).sort((a,b)=>a.gap-b.gap)[0];
  const trailing=rivals.filter(v=>v.gap< -6.1&&v.gap> -17&&v.speed>speed+1.2).sort((a,b)=>b.gap-a.gap)[0];
  const options=[lane,preferred,-Math.sign(preferred||1)*Math.min(2.1,lineLimit),0,Math.min(2.5,lineLimit),-Math.min(2.5,lineLimit)];
  let best=Infinity,chosen=lane;
  for(const candidate of options){const moving=Math.abs(candidate-c.lateral)>.48;
   if(moving&&!laneTransitionOpen(candidate,c.lateral,rivals,speed,traits.aggression))continue;
   // No reactive swerving toward a trailing car. Defense is a committed
   // choice of the existing racing line; leave room if a rival is alongside.
   let cost=laneCost(candidate,rivals,c,speed,preferred,traits);
   if(wantsBox)cost+=Math.abs(candidate-preferred)*2.5;
   if(ahead&&Math.abs(candidate-ahead.o.lateral)>2.02)cost-=Math.min(4.0,traits.aggression*3.2);
   if(trailing&&!ahead&&bend<.10&&Math.abs(candidate-preferred)<.8)cost-=.75*traits.aggression;
   if(cost<best){best=cost;chosen=candidate;}
  }
  // An attempted overtake stays committed for long enough to finish moving
  // across the lane. If the destination becomes occupied, still brake; never ram.
  if(Math.abs(chosen-lane)>.12){lane=chosen;state.cooldown=traits.passDelay;decision=ahead?'pass':trailing?'defend':'line';}
 }else decision=state.decision;
 state.lane=lane;state.decision=decision;
 // Deterministic minor hesitations, never intentionally fail the jump or
 // create a crash at intersections. Offset is bounded to the valid road.
 const mistake=racecraftMistake(c,r,traits,!neutralJump&&!c.air&&bend<.095&&rivals.every(v=>Math.abs(v.gap)>6));
 lane=clamp(lane+mistake.offset,-lineLimit,lineLimit);
 if(wantsBox&&laneTransitionOpen(preferred,c.lateral,rivals,speed,traits.aggression))lane=preferred;
 const gapTune=gapApproach&&tune.pace<AI_DIFFICULTIES.hard.pace?AI_DIFFICULTIES.hard:tune;
 const look=clamp((3.7+speed*gapTune.look*(neutralJump?1:profile.look))*(1-.20*clamp(bend/.18,0,1)),4,neutralJump?8.5:13);
 let q=routePose(r,p+look*step,lane);
 // In the last few metres, aim along the physical launch tangent rather
 // than turning early toward a curve beyond the descending catch surface.
 if(crest&&p<=crest.lip&&p>crest.lip-6*step){const lip=routePose(r,crest.lip,lane),ahead=4;q={x:lip.x+Math.sin(lip.yaw)*ahead,z:lip.z+Math.cos(lip.yaw)*ahead};}
 const target=Math.atan2(q.x-c.x,q.z-c.z),err=wrap(target-c.yaw);
 const skill=c.aiSkill??1,top=Math.min(MAX_DRIVE_SPEED,tune.top);
 // Spend the existing lap charge on an open acceleration window, not on the
 // first arbitrary throttle tick. Predict both the next curve and any ramp;
 // the same 2-second boost and same normal drivetrain apply to every driver.
 const boostRoom=!neutralJump&&!c.air&&(!wantsBox||Math.abs(preferred-c.lateral)<.8)&&Math.abs(err)<.24&&
  !rivals.some(v=>v.gap>0&&v.gap<26&&Math.abs(v.o.lateral-lane)<2.1);
 const boostBend=boostRoom?Math.max(bend,curvature(r,p+14*step),curvature(r,p+28*step)):Infinity;
 const lapFraction=mod(c.distance??0,r.n)/r.n;
 const broadWindow=lapFraction>.40&&(bend<.065&&curvature(r,p+7*step)<.08&&curvature(r,p+16*step)<.095);
 const lastWindow=lapFraction>.69&&bend<.095&&curvature(r,p+9*step)<.11;
 const boostSafe=boostRoom&&(boostBend<.037||broadWindow||lastWindow)&&!(r.stunts||[]).some(st=>st.start>=p&&st.start<p+34*step)&&
  !(r.stuntGap!==false&&p<RAMP.start&&p+42*step>RAMP.start);
 const useBoost=Boolean(boostSafe&&speed>7.5&&c.distance>=0&&c.lap>(c.boostLap??-1)&&!(c.boostTime>0)&&!(c.slowTime>0));
 const boostDrive=boostRoom&&(c.boostTime>0||useBoost)&&bend<.065;
 const ceiling=boostDrive?34:top;
 // Current force grip already includes the measured dirt contact. Remove
 // only the known soil fraction to predict the upcoming surface, keeping
 // any live adverse hazard/weather penalty conservative.
 const previewGrip=dirt=>grip*(1-.18*dirt)/(1-.18*dirtBlend);
 const paceAt=(k,dirt=dirtBlend)=>{
  const g=previewGrip(dirt),style=neutralJump?1:rivalPaceFactor(profile,k,g,r,dirt);
  const corner=Math.sqrt(5.9*g/Math.max(.010,k))*skill*gapTune.pace*style;
  return clamp(corner,6.1*gapTune.pace,boostDrive&&k<.045?ceiling:top);
 };
 let desired=paceAt(bend);
 if(wantsBox&&Math.abs(preferred-c.lateral)>1.3)desired=Math.min(desired,15.5);
 if(crest&&p<=crest.lip){
  const landingReserve=difficulty==='expert'?1.13:difficulty==='hard'?1.045:1;
  const margin=Math.max(12,Math.min(crestSafeSpeed(r,crest,routePose),(14.2+2.8*grip)*landingReserve)),metres=Math.max(0,(crest.start-p)/step-1.0);
  // Arrive at the *start* settled, not at the lip already sliding. The
  // normal throttle applies on the ascent; airborne momentum is unchanged.
  const lateralSafe=Math.max(10.5,Math.sqrt(6.6*grip/Math.max(.010,bend))*1.1*landingReserve);
  desired=Math.min(desired,Math.sqrt(margin*margin+2*5.5*grip*metres),lateralSafe);
 }
 // Brake before a bend rather than braking after the steering error appears.
 // Local curve speed + reachable braking distance; same vehicle grip limit.
 // Short horizon preserves the established fast GT3 race pace.
 if(!gapApproach||p<RAMP.start){for(const metres of [11,20]){
  const future=p+metres*step,dirt=dirtAt(r,future),upcoming=paceAt(curvature(r,future),dirt),reachable=Math.sqrt(upcoming*upcoming+2*8.0*Math.min(grip,previewGrip(dirt))*metres);
  desired=Math.min(desired,reachable);
 }}
 desired*=1-.09*Math.min(1,Math.abs(err));desired*=1-mistake.loss;
 for(const v of rivals){if(v.gap<=0||v.gap>24)continue;
  const intoLane=Math.abs(v.o.lateral-lane)<1.86,currentlyInLane=Math.abs(v.o.lateral-c.lateral)<1.82;
  if(!intoLane&&!currentlyInLane)continue;
  // Follow the car in the actual lane until we have cleared it laterally.
  // Target closing rate is derived from headway, rather than a speed boost.
  const gapMin=4.35+traits.headway*Math.max(0,speed-v.speed);
  const safe=Math.max(0,v.gap-gapMin),closingBudget=safe*.88;
  const limit=v.speed+closingBudget;
  if(v.gap<5.0&&currentlyInLane)desired=Math.min(desired,Math.max(0,v.speed-(5-v.gap)*1.35));
  else desired=Math.min(desired,Math.max(0,limit));
 }
 // Never command reverse, including on a blocked start grid. The regular
 // physics resolves any unavoidable contact and all launch/landing geometry.
 // The old proportional-only throttle backed off several m/s below its
 // target, even on an empty straight. Compensate for ordinary drivetrain
 // drag using legal throttle, with a ramp/turn and traffic safety taper.
 const error=desired-speed,rolloff=clamp((speed-(MAX_DRIVE_SPEED-4))/4,0,1);
 const governor=1-rolloff*rolloff*(3-2*rolloff)*(1-(MAX_DRIVE_SPEED/26.4)**2);
 const hold=clamp((speed/26.4)**2/Math.max(.6,governor),0,1);
 const clearRoad=!neutralJump&&Math.abs(err)<.25&&bend<.085&&!rivals.some(v=>v.gap>0&&v.gap<18&&Math.abs(v.o.lateral-c.lateral)<2.0);
 const feed=clearRoad?tune.drive*hold*clamp((error+.15)/.45,0,1):0;
 return {steer:clamp(err*gapTune.turn,-1,1),throttle:error>0?clamp(error*.58+feed,0,1):0,brake:clamp(-error*.34,0,1),handbrake:Math.abs(err)>.77&&speed>8.5?.15:0,headingTarget:target,headingStrength:gapApproach?1:tune.heading,steeringSensitivity:gapTune.steering,boost:useBoost&&error>(lastWindow?.75:1.8)&&desired>(lastWindow?10:16),noReverse:true};
}
