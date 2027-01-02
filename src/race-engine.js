import {exposedCircuitEdge,roadCoversPoint} from './circuit-edge.js';
import {DT,clamp,wrap,MAX_DRIVE_SPEED,carState,stepCar,suspensionLanding,resetSuspension,normalizeSteeringSensitivity} from './physics.js';
import {powerState,powerInput,makeBattle,beginBattleStep,endBattleStep,limitHitSpeed,nextBox} from './battle.js';
import {projectHeroRoute} from './hero-route.js';
import {resolveCarCollision} from './vehicle-collision.js';
import {opponentRacecraft} from './opponent-racecraft.js';
import {hazardGrip} from './circuit-hazards.js';
import {dirtAt,mixedDirtGrip,planCircuitSurfaces} from './circuit-surfaces.js';
// Cosmetic paint contact ledger, four packed nibbles (left/right/front/rear).
// The source is the existing resolved contact normal, not a synthetic hit.
export function stampPaintScuff(car,nx,nz,impact){
 if(!Number.isFinite(impact)||impact<=2.6||!Number.isFinite(nx)||!Number.isFinite(nz)||Math.hypot(nx,nz)<.5)return false;
 const yaw=car.yaw||0,side=nx*Math.cos(yaw)-nz*Math.sin(yaw),forward=nx*Math.sin(yaw)+nz*Math.cos(yaw);
 const face=Math.abs(side)>Math.abs(forward)?(side<0?0:1):(forward>0?2:3),shift=face*4;
 const previous=(car.paintWear||0)&65535,level=(previous>>>shift)&15,add=Math.min(6,Math.max(1,Math.round((impact-2.6)*.70)));
 const updated=Math.min(15,level+add);
 car.paintWear=(previous&~(15<<shift))|(updated<<shift);
 return updated!==level;
}
const mod=(x,n)=>((x%n)+n)%n;
const signedDelta=(a,b,n)=>mod(a-b+n/2,n)-n/2;
const sample=(r,i)=>r.samples[mod(Math.floor(i),r.n)];
// Full-width gap jump across the actual grade-separated road at station 997.
// An eased entry prevents an instantaneous suspension kick; the final part is
// a clean, steep straight launch face. A nonzero derivative remains at the lip.
export const START_LINE=130;
export const RAMP=Object.freeze({start:960,end:994,rise:2.1,ease:.23});
export const JUMP_LANDING=Object.freeze({start:13,end:79,safe:30,rise:1.55});
export const inJumpGap=(p,track)=>{if(track?.stuntGap===false)return false;p=mod(p,1000);return p>RAMP.end||p<JUMP_LANDING.start;};
export const RESPAWN_FLICKER_SECONDS=.5;
// Simulation clock, not wall clock: pausing the race also pauses flicker.
// Eight visible/hidden cycles per second; at exactly 0.5s the car is solid.
export function respawnVisible(c,time){const remaining=(c?.respawnFlickerUntil||0)-time;if(remaining<=1e-9)return true;return Math.floor(Math.max(0,RESPAWN_FLICKER_SECONDS-remaining)*16+1e-8)%2===1;}
function flashRespawn(c,race){c.respawnFlickerUntil=race.time+RESPAWN_FLICKER_SECONDS;}

const rampU=p=>(mod(p,1000)-RAMP.start)/(RAMP.end-RAMP.start);
export function rampElevation(p,track){if(track?.stuntGap===false)return 0;const t=rampU(p),e=RAMP.ease;if(t<0||t>1){const q=mod(p,1000),u=(q-JUMP_LANDING.start)/(JUMP_LANDING.end-JUMP_LANDING.start);return u>=0&&u<=1?JUMP_LANDING.rise*(1-u)*(1-u):0;}const k=RAMP.rise/(1-e*.5);return k*(t<e?t*t/(2*e):t-e*.5);}
export function rampSlope(track,p){if(track?.stuntGap===false)return 0;const t=rampU(p);if(t<0||t>1){const q=mod(p,1000),u=(q-JUMP_LANDING.start)/(JUMP_LANDING.end-JUMP_LANDING.start);return u>=0&&u<=1?-2*JUMP_LANDING.rise*(1-u)/((JUMP_LANDING.end-JUMP_LANDING.start)*track.length/track.n):0;}return RAMP.rise*Math.min(1,t/RAMP.ease)/((1-RAMP.ease*.5)*(RAMP.end-RAMP.start)*track.length/track.n);}


export function routePose(track,progress,lateral=0){
 const i=Math.floor(progress),u=progress-i,a=sample(track,i),b=sample(track,i+1),dx=b.x-a.x,dz=b.z-a.z,ny=b.y-a.y;
 let nx=a.nx+(b.nx-a.nx)*u,nz=a.nz+(b.nz-a.nz)*u;const nl=Math.hypot(nx,nz)||1;nx/=nl;nz/=nl;
 const bank=a.bank+(b.bank-a.bank)*u;
 const yaw=Math.atan2(dx,dz),grade=Math.atan2(ny,Math.hypot(dx,dz)),rp=mod(progress,track.n);
 const surfaceGrade=Math.atan((ny+(b.bank-a.bank)*lateral)/Math.max(1e-6,Math.hypot(dx,dz))+rampSlope(track,rp));
 return {x:a.x+dx*u+nx*lateral,z:a.z+dz*u+nz*lateral,y:a.y+ny*u+lateral*bank,yaw,grade,surfaceGrade,roadYaw:yaw,bank,nx,nz};
}
export const AI_DIFFICULTIES=Object.freeze({
 easy:{pace:1.70,top:MAX_DRIVE_SPEED,look:.28,turn:2.85,heading:.85,drive:.86,steering:1.18},
 normal:{pace:2.01,top:MAX_DRIVE_SPEED,look:.29,turn:3.05,heading:.97,drive:.98,steering:1.28},
 hard:{pace:2.40,top:MAX_DRIVE_SPEED,look:.30,turn:3.23,heading:1,drive:1,steering:1.42},
 expert:{pace:2.75,top:MAX_DRIVE_SPEED,look:.29,turn:3.35,heading:1,drive:1,steering:1.50}
});
export const DEFAULT_OPPONENT_DIFFICULTY='hard';
export function setRaceDifficulty(race,level){
 if(!race||!Object.prototype.hasOwnProperty.call(AI_DIFFICULTIES,level))return false;
 if(race.difficulty!==level&&race.time>0&&race.cars.length>1)race.mixedDifficulty=true;
 race.difficulty=level;return true;
}
const geometry={routePose,rampElevation,inJumpGap,START_LINE,RAMP,JUMP_LANDING};
export function createRace(track,{count=5,laps=5,player=0,difficulty='normal',battle=false,random=Math.random}={}){
 // Main normally plans once at load; headless/custom races use the same
 // station field. Cache by the actual track, not weather or current driver.
 if(track.surfaceSectors===undefined&&Object.isExtensible(track))track.surfaceSectors=planCircuitSurfaces(track);
 const cars=[];const spacing=track.n/track.length*4.6;
 for(let i=0;i<count;i++){
  const before=track.n/track.length*3+Math.floor(i/2)*spacing,p=mod(START_LINE-before,track.n),side=i%2?1.65:-1.65,q=routePose(track,p,side);
  const c=carState(q.x,q.z,q.yaw,p);Object.assign(c,powerState(),{id:i,progress:p,distance:-before,lap:0,y:q.y+rampElevation(p,track),grade:q.grade,surfaceGrade:q.surfaceGrade,roadYaw:q.roadYaw,bank:q.bank,lateral:side,lane:side*(.75+(i%3)*.08),finished:false,finishTime:null,rank:0,collisionCount:0,paintWear:0,checkpointMask:0,maxForward:-before,respawns:0,stuckTime:0,verticalV:0,jumps:0,landings:0,missedLandings:0,jumpActive:false,respawnFlickerUntil:0,aiSkill:.92+(i%5)*.025});
  cars.push(c);
 }
 return {track,cars,time:0,lapGoal:laps,playerIndex:player,difficulty:AI_DIFFICULTIES[difficulty]?difficulty:'normal',mixedDifficulty:false,done:false,grip:1,events:[],effects:[],
  battle:battle?makeBattle(track,laps,geometry,random):null};
}
function curvature(r,p){
 const step=r.n/r.length, q=routePose(r,p),q1=routePose(r,p+step*4),q2=routePose(r,p+step*8),q3=routePose(r,p+step*12);
 return Math.max(Math.abs(wrap(q1.yaw-q.yaw))/4,Math.abs(wrap(q2.yaw-q1.yaw))/4,Math.abs(wrap(q3.yaw-q2.yaw))/4);
}
// Soft arcade braking preview for the one-finger interface; no automatic steering.
export function mobileCornerLimit(r,c,grip=1){
 // Match the physical mixed surface and preview contact grip up to the
 // same 12m horizon as curvature; no double application on full gravel.
 const step=r.n/r.length,contactGrip=mixedDirtGrip(r,c),previewGrip=r.gravel?1:1-.18*Math.max(dirtAt(r,c.progress+6*step),dirtAt(r,c.progress+12*step)),effective=grip*Math.min(contactGrip,previewGrip);
 return clamp(Math.sqrt(5.9*effective/Math.max(.010,curvature(r,c.progress)))*1.25,6.5,22*Math.sqrt(effective));
}
export function raceAI(r,c,grip=1,others=[],difficulty='normal'){
 return opponentRacecraft(r,c,grip,others,difficulty,{routePose,curvature,AI_DIFFICULTIES,RAMP,JUMP_LANDING});
}
// Arcade curb response: the track boundary remains solid, but a brush is a
// guided deflection instead of a repeated 14% speed penalty. Preserve road
// tangent momentum and ease outward-facing cars back towards the racing line.
export function resolveCurbContact(track,c,q,dt){
 const limit=track.width*.5-.93,sign=Math.sign(q.lateral),excess=Math.abs(q.lateral)-limit;
 if(excess<=0)return false;
 // A hidden internal offset at a tight bend is not a physical curb. Only
 // allow this small local same-level cut, never another bridge or a remote
 // branch; progress/checkpoint continuity still controls lap distance.
 if(!exposedCircuitEdge(track,q.progress,sign)&&roadCoversPoint(track,c.x,q.height,c.z,q.progress,{maxArc:24})){c.curbContact=false;return false;}
 const pose=routePose(track,q.progress,sign*(limit-Math.min(.12,.035+excess*.22)));
 c.x=pose.x;c.z=pose.z;
 const nx=pose.nx*sign,nz=pose.nz*sign,tx=Math.sin(pose.yaw),tz=Math.cos(pose.yaw);
 const outward=c.vx*nx+c.vz*nz,tangent=c.vx*tx+c.vz*tz,speed=Math.hypot(c.vx,c.vz);
 if(outward>0&&speed>1e-5){
  const facing=Math.sin(c.yaw)*tx+Math.cos(c.yaw)*tz;
  const direction=Math.abs(tangent)>.40?Math.sign(tangent):(facing<-.18?-1:1);
  // Redirection uses existing kinetic energy, never accelerates a stationary
  // car or adds speed; a shallow brush keeps virtually all tangent speed.
  const inward=Math.min(1.35,speed*.30,.16+outward*.15+excess*2.6);
  const along=Math.min(Math.sqrt(tangent*tangent+outward*outward*.62),Math.sqrt(Math.max(0,speed*speed-inward*inward)));
  c.vx=tx*direction*along-nx*inward;c.vz=tz*direction*along-nz*inward;
  if(Math.sin(c.yaw)*nx+Math.cos(c.yaw)*nz>.12&&outward>.6){
   const goal=Math.atan2(tx*direction-nx*.20,tz*direction-nz*.20);
   c.yaw=wrap(c.yaw+wrap(goal-c.yaw)*Math.min(.14,dt*(2.8+Math.min(2,outward*.18))));
   c.w*=Math.max(0,1-dt*4);
  }
  // Strong impacts are still counted, but grazing a curb is not a crash.
  if(outward>5.5&&!c.curbContact)c.collisionCount++;
 }
 c.curbContact=true;
 return true;
}
// Landing near the beginning of the marked catch zone, in the clearest lane.
// Preserve this lap's physical distance alignment: the small penalty is a
// zero-speed restart, not credit for traversing a finish/checkpoint.
function resetMissedJump(race,c,q,reason){
 const r=race.track,lapBase=c.distance-mod(c.distance,r.n);let pick=null,scoreBest=-Infinity;
 for(const p of [JUMP_LANDING.safe,JUMP_LANDING.safe+6,JUMP_LANDING.safe+12,JUMP_LANDING.safe+18]){
  for(const lateral of [0,-1.8,1.8,-3.05,3.05]){
   const pose=routePose(r,p,lateral);
   let separation=100;for(const o of race.cars)if(o!==c&&!o.finished&&Math.abs(o.y-pose.y-rampElevation(p,r))<1.7)separation=Math.min(separation,Math.hypot(o.x-pose.x,o.z-pose.z));
   const score=Math.min(separation,5)-Math.abs(p-JUMP_LANDING.safe)*.018-Math.abs(lateral)*.04;
   if(score>scoreBest){scoreBest=score;pick={p,lateral,pose};}
  }
 }
 const {p,lateral,pose}=pick;
 // At this point the jump always lies safely between the same lap's start
 // and finish. Re-align the unwrapped counter in precisely the current lap.
 const distance=lapBase+mod(p-START_LINE,r.n);
 Object.assign(c,pose,{y:pose.y+rampElevation(p,r),progress:p,lateral,distance,maxForward:Math.max(c.maxForward,distance),vx:0,vz:0,w:0,verticalV:0,air:false,jumpActive:false,steer:0,slip:0,curbContact:false,stuckTime:0});
 resetSuspension(c);c.respawns++;c.missedLandings++;flashRespawn(c,race);
 race.events.push({kind:'jump-miss',id:c.id,reason,failedAt:q.progress,landing:p});
}
// New circuits use continuous launch/catch surfaces. Only the original
// Cascade jump spans a physical gap. At a marked lip, vertical velocity
// follows the measured road tangent; slow cars roll over the crest safely.
function resetCrestMiss(race,c,q){
 const track=race.track,stunt=c.stuntAir,p=stunt.end+2,pose=routePose(track,p,0);
 const distance=c.distance+signedDelta(p,q.progress,track.n);
 Object.assign(c,pose,{progress:p,y:pose.y,lateral:0,distance,maxForward:Math.max(c.maxForward,distance),vx:0,vz:0,w:0,verticalV:0,air:false,jumpActive:false,stuntAir:null,steer:0,slip:0,curbContact:false,stuckTime:0});
 resetSuspension(c);c.respawns++;c.missedLandings++;flashRespawn(c,race);
 race.events.push({kind:'jump-miss',id:c.id,reason:'outside-road',failedAt:q.progress,landing:p});
}
// Auto-generated custom bridges can be only a few dozen stations apart.
// Combine local progress continuity with measured ride height for grounded
// cars, so a crossing cannot snap a car onto the other level.
function projectCarRoute(track,c){
 const altitude=String(track.id||'').startsWith('custom-')&&track.crossings?.length&&!c.air?c.y:null;
 return projectHeroRoute(track,c.x,c.z,{previousIndex:c.progress,window:22,altitude});
}
function constrain(race,c,dt){
 const r=race.track;let q=projectCarRoute(r,c);
 // The reception lip is a physical ledge; reversing cannot drop through it.
 if(!c.air&&!inJumpGap(c.progress,r)&&inJumpGap(q.progress,r)&&signedDelta(q.progress,c.progress,r.n)<0){
  const edge=routePose(r,JUMP_LANDING.start+.04,q.lateral),along=c.vx*Math.sin(edge.yaw)+c.vz*Math.cos(edge.yaw);
  c.x=edge.x;c.z=edge.z;if(along<0){c.vx-=along*Math.sin(edge.yaw);c.vz-=along*Math.cos(edge.yaw);}
  q=projectCarRoute(r,c);
 }
 // A car in ballistic flight cannot gain an extra sideways impulse by
 // brushing a curb several metres beneath it. Misses are detected against
 // the valid catch zone instead; outside its footprint means zero-speed reset.
 if(c.air&&c.jumpActive&&Math.abs(q.lateral)>r.width*.5-.93+.025){resetMissedJump(race,c,q,'outside-road');return;}
 if(!c.air&&resolveCurbContact(r,c,q,dt))q=projectCarRoute(r,c);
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
 const base=q.height+rampElevation(q.progress,r),speed2=Math.hypot(c.vx,c.vz),surface=routePose(r,q.progress,q.lateral),grade=surface.grade;
 let flightDt=dt;
 if(!c.air&&r.stuntGap===false&&delta2>0&&r.stunts?.length){
  const stunt=r.stunts.find(st=>prev<=st.lip&&q.progress>st.lip);
  if(stunt){
   const lip=routePose(r,stunt.lip,q.lateral),longitudinal=c.vx*Math.sin(lip.yaw)+c.vz*Math.cos(lip.yaw);
   if(longitudinal>=9&&Math.abs(q.lateral)<r.width*.5-1.0){
    c.air=true;c.jumpActive=false;c.stuntAir=stunt;c.verticalV=Math.max(.25,stunt.launchGrade*longitudinal+lip.bank*(c.vx*lip.nx+c.vz*lip.nz));
    c.y=lip.y;flightDt=dt*clamp((q.progress-stunt.lip)/Math.max(1e-6,delta2),0,1);
    c.jumps++;race.events.push({kind:'jump',id:c.id,speed:longitudinal,verticalSpeed:c.verticalV});
   }
  }
 }
 if(!c.air&&prev<=RAMP.end&&prev>=RAMP.start&&inJumpGap(q.progress,r)&&delta2>0){
  const lip=routePose(r,RAMP.end,q.lateral);
  const longitudinal=Math.max(0,c.vx*Math.sin(lip.yaw)+c.vz*Math.cos(lip.yaw));
  const transverse=c.vx*lip.nx+c.vz*lip.nz;
  // Vertical launch velocity is the derivative of the actual wheel surface;
  // slower cars simply roll off and fall instead of teleporting to the road.
  c.air=true;c.jumpActive=true;c.verticalV=Math.max(0,Math.tan(lip.surfaceGrade)*longitudinal+lip.bank*transverse);
  c.y=lip.y+RAMP.rise;flightDt=dt*clamp((q.progress-RAMP.end)/Math.max(1e-6,delta2),0,1);
  c.jumps++;race.events.push({kind:'jump',id:c.id,speed:longitudinal,verticalSpeed:c.verticalV});
 }
 if(c.air){
  const roadVerticalV=Math.tan(surface.surfaceGrade)*(c.vx*Math.sin(surface.yaw)+c.vz*Math.cos(surface.yaw))+surface.bank*(c.vx*surface.nx+c.vz*surface.nz);
  c.y+=c.verticalV*flightDt-4.905*flightDt*flightDt;c.verticalV-=9.81*flightDt;
  if(c.stuntAir&&Math.abs(q.lateral)>r.width*.5-.90){resetCrestMiss(race,c,q);return;}
  if(inJumpGap(q.progress,r)&&c.jumpActive&&c.y<q.height-.35){resetMissedJump(race,c,q,'short');return;}
  if(!inJumpGap(q.progress,r)&&c.y<=base&&c.verticalV<=roadVerticalV){
   if(c.jumpActive&&inJumpGap(prev,r)&&c.y<base-.65){resetMissedJump(race,c,q,'short');return;}
   if(c.jumpActive&&(q.progress<JUMP_LANDING.start||q.progress>JUMP_LANDING.end||Math.abs(q.lateral)>r.width*.5-.93)){resetMissedJump(race,c,q,q.progress<JUMP_LANDING.start||q.progress>RAMP.end?'short':q.progress>JUMP_LANDING.end?'long':'outside-road');return;}
   const impact=Math.max(0,roadVerticalV-c.verticalV);race.events.push({kind:'landing',id:c.id,speed:impact});suspensionLanding(c,impact);c.y=base;c.air=false;c.jumpActive=false;c.stuntAir=null;c.verticalV=0;c.landings++;
  }
 }
 else c.y=base;
 c.progress=q.progress;c.lateral=q.lateral;c.grade=c.air?Math.atan2(c.verticalV,Math.max(2,speed2)):grade;c.surfaceGrade=surface.surfaceGrade;c.roadYaw=surface.roadYaw;c.bank=q.bank;
}
export function stepRace(race,input={},dt=DT,{autopilot=false}={}){
 if(race.done)return race;
 race.time+=dt;race.events.length=0;
 while(race.effects.length&&race.time-race.effects[0].time>1.2)race.effects.shift();
 if(race.battle)beginBattleStep(race,input,autopilot,geometry);
 for(const c of race.cars){
  if(c.finished){c.vx*=Math.max(0,1-dt*3);c.vz*=Math.max(0,1-dt*3);continue;}
  const surfaceGrip=race.grip*hazardGrip(race.track,c,race.time)*mixedDirtGrip(race.track,c);const isAI=autopilot||c.id!==race.playerIndex;
  if(race.battle&&isAI)c.pickupLane=nextBox(race,c)?.lateral;
  const cmd=isAI?raceAI(race.track,c,surfaceGrip,race.cars,race.difficulty):{...input,fastDrive:input.fastDrive??true,agileSteering:true,steeringSensitivity:normalizeSteeringSensitivity(input.steeringSensitivity)};if(isAI){cmd.fastDrive=true;cmd.agileSteering=true;}
  powerInput(race,c,cmd,dt,isAI);
  const slide=c.hitBy==='oil'&&c.slowTime>1.85;
  stepCar(c,cmd,c.air?surfaceGrip*.18:slide?surfaceGrip*.26:surfaceGrip,dt);
  const gradeForce=c.air?0:-Math.sin(c.surfaceGrade??c.grade)*9.81*.38;const p=routePose(race.track,c.progress);
  c.vx+=Math.sin(p.yaw)*gradeForce*dt;c.vz+=Math.cos(p.yaw)*gradeForce*dt;
  if(c.slowTime>0)limitHitSpeed(c);
  constrain(race,c,dt);
  // A spun-out rival can recover at its *current* progress, no lap or distance credit.
  // Only trigger after being trapped at a wall or nearly stationary for two seconds.
  if(autopilot||c.id!==race.playerIndex){
   const speed=Math.hypot(c.vx,c.vz),err=Math.abs(wrap(routePose(race.track,c.progress).yaw-c.yaw));
   c.stuckTime=(speed<1.1&&race.time>2&&(err>.8||Math.abs(c.lateral)>race.track.width*.5-1.2))?c.stuckTime+dt:Math.max(0,c.stuckTime-dt*2);
   if(c.stuckTime>2.0&&!c.air&&!inJumpGap(c.progress,race.track)){const p=routePose(race.track,c.progress,c.lane*.60);if(!race.cars.some(o=>o!==c&&!o.finished&&Math.abs(o.y-p.y)<1.65&&Math.hypot(o.x-p.x,o.z-p.z)<2.2)){Object.assign(c,{x:p.x,z:p.z,y:p.y+rampElevation(c.progress,race.track),yaw:p.yaw,roadYaw:p.roadYaw,surfaceGrade:p.surfaceGrade,bank:p.bank,vx:0,vz:0,w:0,roll:0,pitch:0,stuckTime:0,lateral:c.lane*.60});resetSuspension(c);c.respawns++;flashRespawn(c,race);race.events.push({kind:'recovery',id:c.id});}}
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
   if(result.impact>2.6){const key=i+':'+j,old=impacts.get(key);if(!old||result.impact>old.impact)impacts.set(key,{a,b,impact:result.impact,normal:result.normal});}
  }
  if(!any)break;
  // A side impact may push a car into the road edge. Resolve that boundary
  // immediately, but do not award progress or lap distance from separation.
  for(const c of touched){let q=projectCarRoute(race.track,c);if(!c.air&&resolveCurbContact(race.track,c,q,dt))q=projectCarRoute(race.track,c);if(!c.air){c.y=q.height+rampElevation(q.progress,race.track);const surface=routePose(race.track,q.progress,q.lateral);c.grade=surface.grade;c.surfaceGrade=surface.surfaceGrade;c.roadYaw=surface.roadYaw;c.bank=q.bank;}c.lateral=q.lateral;}
 }
 // Count one appreciable impact per pair per tick; prevent continuous scraping
 // from repeatedly restarting the collision sound.
 race.contactCooldowns??=new Map();
 for(const [key,v] of impacts){if((race.contactCooldowns.get(key)||-99)>race.time)continue;race.contactCooldowns.set(key,race.time+.25);v.a.collisionCount++;v.b.collisionCount++;const scuffA=stampPaintScuff(v.a,v.normal.x,v.normal.z,v.impact),scuffB=stampPaintScuff(v.b,-v.normal.x,-v.normal.z,v.impact);const e={kind:'impact',a:v.a.id,b:v.b.id,speed:v.impact,time:race.time,paintScuff:scuffA||scuffB};
  race.events.push(e);if(v.impact>5)race.effects.push(e);}
 if(race.battle){
  endBattleStep(race,dt,geometry);
  for(const c of race.cars)if(c.slowTime>0)limitHitSpeed(c);
 }
 // Rank by crossing time, then true cumulative race distance.
 const rank=[...race.cars].sort((a,b)=>a.finished!==b.finished?(a.finished?-1:1):a.finished?(a.finishTime-b.finishTime):(b.distance-a.distance));
 rank.forEach((c,i)=>c.rank=i+1);race.done=race.cars.every(c=>c.finished);
 return race;
}
export function recoverCar(race,c){
 if(inJumpGap(c.progress,race.track)){resetMissedJump(race,c,{progress:c.progress},'recovery');return;}
 const p=routePose(race.track,c.progress,0);Object.assign(c,{x:p.x,z:p.z,y:p.y+rampElevation(c.progress,race.track),yaw:p.yaw,roadYaw:p.roadYaw,surfaceGrade:p.surfaceGrade,bank:p.bank,vx:0,vz:0,w:0,roll:0,pitch:0,lateral:0,air:false,jumpActive:false,stuntAir:null,verticalV:0});resetSuspension(c);c.respawns++;flashRespawn(c,race);
}
