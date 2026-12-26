import {DT,clamp,wrap,carState,stepCar,suspensionLanding,resetSuspension} from './physics.js';
import {projectHeroRoute} from './hero-route.js';
import {resolveCarCollision} from './vehicle-collision.js';
const mod=(x,n)=>((x%n)+n)%n;
const signedDelta=(a,b,n)=>mod(a-b+n/2,n)-n/2;
const sample=(r,i)=>r.samples[mod(Math.floor(i),r.n)];
export const RAMP={start:52,end:66,rise:.78};
export function rampElevation(p){p=mod(p,1000);return p>=RAMP.start&&p<=RAMP.end?RAMP.rise*(p-RAMP.start)/(RAMP.end-RAMP.start):0;}

export function routePose(track,progress,lateral=0){
 const i=Math.floor(progress),u=progress-i,a=sample(track,i),b=sample(track,i+1),dx=b.x-a.x,dz=b.z-a.z,ny=b.y-a.y;
 let nx=a.nx+(b.nx-a.nx)*u,nz=a.nz+(b.nz-a.nz)*u;const nl=Math.hypot(nx,nz)||1;nx/=nl;nz/=nl;
 const bank=a.bank+(b.bank-a.bank)*u;
 const yaw=Math.atan2(dx,dz),grade=Math.atan2(ny,Math.hypot(dx,dz)),rp=mod(progress,track.n);
 const rampSlope=rp>=RAMP.start&&rp<=RAMP.end?RAMP.rise/((RAMP.end-RAMP.start)*track.length/track.n):0;
 const surfaceGrade=Math.atan((ny+(b.bank-a.bank)*lateral)/Math.max(1e-6,Math.hypot(dx,dz))+rampSlope);
 return {x:a.x+dx*u+nx*lateral,z:a.z+dz*u+nz*lateral,y:a.y+ny*u+lateral*bank,yaw,grade,surfaceGrade,roadYaw:yaw,bank,nx,nz};
}
export const AI_DIFFICULTIES=Object.freeze({
 easy:{pace:1.13,top:23.2,look:.28,turn:2.55,heading:.58},
 normal:{pace:1.48,top:26.4,look:.31,turn:2.75,heading:.78},
 hard:{pace:1.66,top:26.4,look:.33,turn:2.9,heading:.90},
 expert:{pace:1.84,top:26.4,look:.35,turn:3.0,heading:1}
});
export const DEFAULT_OPPONENT_DIFFICULTY='hard';
export function setRaceDifficulty(race,level){
 if(!race||!Object.prototype.hasOwnProperty.call(AI_DIFFICULTIES,level))return false;
 if(race.difficulty!==level&&race.time>0&&race.cars.length>1)race.mixedDifficulty=true;
 race.difficulty=level;return true;
}
export function createRace(track,{count=5,laps=5,player=0,difficulty='normal'}={}){
 const cars=[];const spacing=track.n/track.length*4.6;
 for(let i=0;i<count;i++){
  const before=track.n/track.length*3+Math.floor(i/2)*spacing,p=track.n-before,side=i%2?1.65:-1.65,q=routePose(track,p,side);
  const c=carState(q.x,q.z,q.yaw,p);Object.assign(c,{id:i,progress:p,distance:-before,lap:0,y:q.y,grade:q.grade,surfaceGrade:q.surfaceGrade,roadYaw:q.roadYaw,bank:q.bank,lateral:side,lane:side*(.75+(i%3)*.08),finished:false,finishTime:null,rank:0,collisionCount:0,checkpointMask:0,maxForward:-before,respawns:0,stuckTime:0,verticalV:0,jumps:0,landings:0,aiSkill:.92+(i%5)*.025});
  cars.push(c);
 }
 return {track,cars,time:0,lapGoal:laps,playerIndex:player,difficulty:AI_DIFFICULTIES[difficulty]?difficulty:'normal',mixedDifficulty:false,done:false,grip:1,events:[]};
}
function curvature(r,p){
 const step=r.n/r.length, q=routePose(r,p),q1=routePose(r,p+step*4),q2=routePose(r,p+step*8),q3=routePose(r,p+step*12);
 return Math.max(Math.abs(wrap(q1.yaw-q.yaw))/4,Math.abs(wrap(q2.yaw-q1.yaw))/4,Math.abs(wrap(q3.yaw-q2.yaw))/4);
}
// Soft arcade braking preview for the one-finger interface; no automatic steering.
export function mobileCornerLimit(r,c,grip=1){return clamp(Math.sqrt(5.9*grip/Math.max(.010,curvature(r,c.progress)))*1.25,6.5,22*Math.sqrt(grip));}
export function raceAI(r,c,grip=1,others=[],difficulty='normal'){
 const tune=AI_DIFFICULTIES[difficulty]||AI_DIFFICULTIES.normal;
 const speed=Math.hypot(c.vx,c.vz),step=r.n/r.length;
 const bend=curvature(r,c.progress),look=clamp((3.7+speed*tune.look)*(1-.20*clamp(bend/.18,0,1)),4,13), future=c.progress+look*step;
 // Opponents have independent lanes and slow for a car occupying the same lane.
 let lane=c.lane,trafficLimit=Infinity;
 if(others.length>1){
  // Faster opponents anticipate traffic and choose a genuinely clear lane
  // rather than all swerving into the same occupied space.
  const rivals=others.filter(o=>o!==c&&!o.finished&&Math.abs(o.y-c.y)<1.4).map(o=>({o,gap:signedDelta(o.progress,c.progress,r.n)/step}));
  const options=[c.lane,-Math.sign(c.lane||1)*1.9,0];let best=Infinity;
  for(const candidate of options){let cost=Math.abs(candidate-c.lateral)*.40+Math.abs(candidate-c.lane)*.15;
   for(const {o,gap} of rivals)if(gap>-3.8&&gap<12&&Math.abs(o.lateral-candidate)<1.85)cost+=gap<3.8?13:(12-gap)*.65;
   if(cost<best){best=cost;lane=candidate;}
  }
  for(const {o,gap} of rivals)if(gap>0&&gap<12&&Math.abs(o.lateral-lane)<1.75){
   const lead=Math.hypot(o.vx,o.vz);trafficLimit=Math.min(trafficLimit,Math.max(2.5,lead+Math.max(0,gap-4.1)*.85));
  }
 }
 let q=routePose(r,future,lane),target=Math.atan2(q.x-c.x,q.z-c.z),err=wrap(target-c.yaw);
 const gripAccel=5.9*grip;
 let desired=clamp(Math.sqrt(gripAccel/Math.max(.010,bend))*c.aiSkill*tune.pace,6.1*tune.pace,tune.top);
 // Stronger brake anticipation, avoid driving straight into hairpins.
 desired*=1-.12*Math.min(1,Math.abs(err));desired=Math.min(desired,trafficLimit);
 return {steer:clamp(err*tune.turn,-1,1),throttle:clamp((desired-speed)*.43,0,1),brake:clamp((speed-desired)*.34,0,1),handbrake:Math.abs(err)>.77&&speed>8.5?.15:0,headingTarget:target,headingStrength:tune.heading};
}
// Arcade curb response: the track boundary remains solid, but a brush is a
// guided deflection instead of a repeated 14% speed penalty. Preserve road
// tangent momentum and ease outward-facing cars back towards the racing line.
export function resolveCurbContact(track,c,q,dt){
 const limit=track.width*.5-.93,sign=Math.sign(q.lateral),excess=Math.abs(q.lateral)-limit;
 if(excess<=0)return false;
 const pose=routePose(track,q.progress,sign*(limit-Math.min(.12,.035+excess*.22)));
 c.x=pose.x;c.z=pose.z;
 const nx=pose.nx*sign,nz=pose.nz*sign,tx=Math.sin(pose.yaw),tz=Math.cos(pose.yaw);
 const outward=c.vx*nx+c.vz*nz,tangent=c.vx*tx+c.vz*tz,speed=Math.hypot(c.vx,c.vz);
 if(outward>0&&speed>1e-5){
  const facing=Math.sin(c.yaw)*tx+Math.cos(c.yaw)*tz;
  const direction=Math.abs(tangent)>.40?Math.sign(tangent):(facing<-.18?-1:1);
  // Redirection uses existing kinetic energy, never accelerates a stationary
  // car or adds speed; a shallow brush keeps virtually all tangent speed.
  const inward=Math.min(1.25,speed*.30,.24+outward*.13+excess*3);
  const along=Math.min(Math.sqrt(tangent*tangent+outward*outward*.62),Math.sqrt(Math.max(0,speed*speed-inward*inward)));
  c.vx=tx*direction*along-nx*inward;c.vz=tz*direction*along-nz*inward;
  if(Math.sin(c.yaw)*nx+Math.cos(c.yaw)*nz>.08){
   const goal=Math.atan2(tx*direction-nx*.20,tz*direction-nz*.20);
   c.yaw=wrap(c.yaw+wrap(goal-c.yaw)*Math.min(.16,dt*4.5));
   c.w*=Math.max(0,1-dt*4);
  }
  // Strong impacts are still counted, but grazing a curb is not a crash.
  if(outward>5.5&&!c.curbContact)c.collisionCount++;
 }
 c.curbContact=true;
 return true;
}
function constrain(race,c,dt){
 const r=race.track;let q=projectHeroRoute(r,c.x,c.z,{previousIndex:c.progress,window:22});
 if(resolveCurbContact(r,c,q,dt))q=projectHeroRoute(r,c.x,c.z,{previousIndex:c.progress,window:22});
 else if(Math.abs(q.lateral)<r.width*.5-1.3)c.curbContact=false;
 let delta=signedDelta(q.progress,c.progress,r.n);
 const speed=Math.hypot(c.vx,c.vz);
 // Distance is unwrapped; backwards crossings subtract, not increment a lap.
 // A recovery or a discontinuous jump cannot award distance.
 const maxDelta=(speed*dt+1.0)*r.n/r.length*2;
 if(Math.abs(delta)<=maxDelta){
  const old=c.distance;c.distance+=delta;c.maxForward=Math.max(c.maxForward,c.distance);
  if(old<0&&c.distance>=0){race.events.push({kind:'start',id:c.id,time:race.time});}
  const oldLap=Math.max(0,Math.floor(old/r.n)),newLap=Math.max(0,Math.floor(c.distance/r.n));c.lap=Math.min(race.lapGoal,newLap);
  if(newLap>oldLap)race.events.push({kind:'lap',id:c.id,lap:newLap,time:race.time});
  if(c.distance>=race.lapGoal*r.n&&!c.finished){c.finished=true;c.finishTime=race.time;race.events.push({kind:'finish',id:c.id,time:race.time});}
 }
 const prev=c.progress,delta2=signedDelta(q.progress,prev,r.n);
 const base=q.height+rampElevation(q.progress),speed2=Math.hypot(c.vx,c.vz),surface=routePose(r,q.progress,q.lateral),grade=surface.grade;
 if(!c.air&&prev<RAMP.end&&q.progress>RAMP.end&&prev>=RAMP.start&&delta2>0&&speed2>8){
  c.air=true;c.verticalV=Math.max(1.2,(Math.tan(grade)+RAMP.rise/((RAMP.end-RAMP.start)*r.length/r.n))*speed2);c.y=q.height+RAMP.rise;c.jumps++;race.events.push({kind:'jump',id:c.id});
 }
 if(c.air){c.verticalV-=9.81*dt;c.y+=c.verticalV*dt;if(c.y<=base&&c.verticalV<0){race.events.push({kind:'landing',id:c.id,speed:Math.abs(c.verticalV)});suspensionLanding(c,c.verticalV);c.y=base;c.air=false;c.verticalV=0;c.landings++;}}
 else c.y=base;
 c.progress=q.progress;c.lateral=q.lateral;c.grade=c.air?Math.atan2(c.verticalV,Math.max(2,speed2)):grade;c.surfaceGrade=surface.surfaceGrade;c.roadYaw=surface.roadYaw;c.bank=q.bank;
}
export function stepRace(race,input={},dt=DT,{autopilot=false}={}){
 if(race.done)return race;
 race.time+=dt;race.events.length=0;
 for(const c of race.cars){
  if(c.finished){c.vx*=Math.max(0,1-dt*3);c.vz*=Math.max(0,1-dt*3);continue;}
  const isAI=autopilot||c.id!==race.playerIndex;const cmd=isAI?raceAI(race.track,c,race.grip,race.cars,race.difficulty):{...input,fastDrive:input.fastDrive??true,agileSteering:true};if(isAI){cmd.fastDrive=true;cmd.agileSteering=true;}
  stepCar(c,cmd,c.air?race.grip*.18:race.grip,dt);
  const gradeForce=-Math.sin(c.grade)*9.81*.38;const p=routePose(race.track,c.progress);
  c.vx+=Math.sin(p.yaw)*gradeForce*dt;c.vz+=Math.cos(p.yaw)*gradeForce*dt;
  constrain(race,c,dt);
  // A spun-out rival can recover at its *current* progress, no lap or distance credit.
  // Only trigger after being trapped at a wall or nearly stationary for two seconds.
  if(autopilot||c.id!==race.playerIndex){
   const speed=Math.hypot(c.vx,c.vz),err=Math.abs(wrap(routePose(race.track,c.progress).yaw-c.yaw));
   c.stuckTime=(speed<1.1&&race.time>2&&(err>.8||Math.abs(c.lateral)>race.track.width*.5-1.2))?c.stuckTime+dt:Math.max(0,c.stuckTime-dt*2);
   if(c.stuckTime>2.0){const p=routePose(race.track,c.progress,c.lane*.60);if(!race.cars.some(o=>o!==c&&!o.finished&&Math.abs(o.y-p.y)<1.65&&Math.hypot(o.x-p.x,o.z-p.z)<2.2)){Object.assign(c,{x:p.x,z:p.z,y:p.y,yaw:p.yaw,roadYaw:p.roadYaw,surfaceGrade:p.surfaceGrade,bank:p.bank,vx:0,vz:0,w:0,roll:0,pitch:0,stuckTime:0,lateral:c.lane*.60});resetSuspension(c);c.respawns++;race.events.push({kind:'recovery',id:c.id});}}
  }
 }
 // Orient the collider to the actual GT3 heading. Several passes handle
 // side-by-side packs; only same-height vehicles can contact.
 const impacts=new Map(),touched=new Set();
 for(let pass=0;pass<14;pass++){
  let any=false;
  for(let i=0;i<race.cars.length;i++)for(let j=i+1;j<race.cars.length;j++){
   const a=race.cars[i],b=race.cars[j];if(a.finished||b.finished)continue;
   const result=resolveCarCollision(a,b);if(!result)continue;
   any=true;touched.add(a);touched.add(b);
   if(result.impact>2.6){const key=i+':'+j,old=impacts.get(key);if(!old||result.impact>old.impact)impacts.set(key,{a,b,impact:result.impact});}
  }
  if(!any)break;
  // A side impact may push a car into the road edge. Resolve that boundary
  // immediately, but do not award progress or lap distance from separation.
  for(const c of touched){let q=projectHeroRoute(race.track,c.x,c.z,{previousIndex:c.progress,window:22});if(resolveCurbContact(race.track,c,q,dt))q=projectHeroRoute(race.track,c.x,c.z,{previousIndex:c.progress,window:22});if(!c.air){c.y=q.height+rampElevation(q.progress);const surface=routePose(race.track,q.progress,q.lateral);c.grade=surface.grade;c.surfaceGrade=surface.surfaceGrade;c.roadYaw=surface.roadYaw;c.bank=q.bank;}c.lateral=q.lateral;}
 }
 // Count one appreciable impact per pair per tick; prevent continuous scraping
 // from repeatedly restarting the collision sound.
 race.contactCooldowns??=new Map();
 for(const [key,v] of impacts){if((race.contactCooldowns.get(key)||-99)>race.time)continue;race.contactCooldowns.set(key,race.time+.25);v.a.collisionCount++;v.b.collisionCount++;race.events.push({kind:'impact',a:v.a.id,b:v.b.id,speed:v.impact});}
 // Rank by crossing time, then true cumulative race distance.
 const rank=[...race.cars].sort((a,b)=>a.finished!==b.finished?(a.finished?-1:1):a.finished?(a.finishTime-b.finishTime):(b.distance-a.distance));
 rank.forEach((c,i)=>c.rank=i+1);race.done=race.cars.every(c=>c.finished);
 return race;
}
export function recoverCar(race,c){
 const p=routePose(race.track,c.progress,0);Object.assign(c,{x:p.x,z:p.z,y:p.y,yaw:p.yaw,roadYaw:p.roadYaw,surfaceGrade:p.surfaceGrade,bank:p.bank,vx:0,vz:0,w:0,roll:0,pitch:0,lateral:0,air:false,verticalV:0});resetSuspension(c);c.respawns++;
}
