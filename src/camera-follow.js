// Interpolate fixed-step presentation without altering the race simulation.
// Camera framing follows the rendered player's interpolated position, with
// an optional physically bounded, route-relative look-ahead offset.
import {clamp,wrap,lerp,MAX_DRIVE_SPEED} from './physics.js';
import {routePose,rampElevation,inJumpGap,RAMP,JUMP_LANDING} from './race-engine.js';
export const CAMERA_TARGET_HEIGHT=.76;
const poseKeys=['x','y','z','vx','vz','grade','bank','pitch','roll','heave','steer'];
export function capturePose(car,previous={}){
 for(const k of poseKeys)previous[k]=Number.isFinite(car[k])?car[k]:0;
 previous.yaw=car.yaw;previous.roadYaw=Number.isFinite(car.roadYaw)?car.roadYaw:car.yaw;previous.surfaceGrade=Number.isFinite(car.surfaceGrade)?car.surfaceGrade:car.grade||0;
 return previous;
}
export function interpolatePose(car,previous,alpha,out={}){
 // Recovery/teleports are intentional cuts, not a flight through scenery.
 if(!previous||Math.hypot(car.x-previous.x,car.y-previous.y,car.z-previous.z)>2.5)alpha=1;
 alpha=clamp(alpha,0,1);
 for(const k of poseKeys){const value=Number.isFinite(car[k])?car[k]:0;out[k]=alpha===1?value:lerp(previous[k],value,alpha);}
 out.yaw=alpha===1?car.yaw:previous.yaw+wrap(car.yaw-previous.yaw)*alpha;
 const ry=Number.isFinite(car.roadYaw)?car.roadYaw:car.yaw,sg=Number.isFinite(car.surfaceGrade)?car.surfaceGrade:car.grade||0;out.roadYaw=alpha===1?ry:previous.roadYaw+wrap(ry-previous.roadYaw)*alpha;out.surfaceGrade=alpha===1?sg:lerp(previous.surfaceGrade,sg,alpha);out.air=Boolean(car.air);out.id=car.id;out.progress=car.progress;out.lateral=car.lateral;out.respawns=car.respawns;out.paintWear=car.paintWear||0;
 return out;
}
export class PresentationPoses{
 constructor(){this.previous=new Map();this.present=new Map();this.list=[];}
 reset(){this.previous.clear();this.present.clear();this.list.length=0;}
 capture(cars){for(const c of cars){let p=this.previous.get(c);if(!p)this.previous.set(c,p={});capturePose(c,p);}}
 sample(cars,alpha=1){this.list.length=0;for(const c of cars){let p=this.present.get(c);if(!p)this.present.set(c,p={});this.list.push(interpolatePose(c,this.previous.get(c),alpha,p));}return this.list;}
}
// Frame-rate-independent damping of the *relative* orbit, never of the
// absolute camera position. Angular wrapping prevents a 360-degree whip;
// logarithmic zoom gives equal perceived motion at near and far distances.
export class SmoothOrbit{
 constructor(){this.ready=false;this.yaw=0;this.elevation=0;this.distance=1;this.mode=null;}
 reset(yaw,elevation,distance,mode='follow'){this.yaw=wrap(yaw);this.elevation=elevation;this.distance=distance;this.mode=mode;this.ready=true;return this;}
 update(yaw,elevation,distance,dt,mode='follow',instant=false){
  if(!this.ready||this.mode!==mode||instant)return this.reset(yaw,elevation,distance,mode);
  const a=1-Math.exp(-Math.max(0,dt)*11),z=1-Math.exp(-Math.max(0,dt)*9);
  this.yaw=wrap(this.yaw+wrap(yaw-this.yaw)*a);
  this.elevation=lerp(this.elevation,elevation,a);
  this.distance=Math.exp(lerp(Math.log(this.distance),Math.log(distance),z));
  return this;
 }
 position(center,baseDistance,out={}){
  const d=baseDistance*this.distance,h=Math.cos(this.elevation)*d;
  out.x=center.x+h*Math.sin(this.yaw);out.y=center.y+Math.sin(this.elevation)*d;out.z=center.z+h*Math.cos(this.yaw);
  return out;
 }
}

// Look farther down the driving route without altering the requested orbit,
// distance, elevation, or the traditional centered/overview/replay modes.
export const CAMERA_FOV=47, CAMERA_PREVIEW_FOV=62;
const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v);};
const deg=180/Math.PI;
// Constrain the shift against the actual conservative GT3 footprint in the
// unchanged camera orbit. All projected constraints are linear in offset
// magnitude, so no projection allocations or iterative search are needed.
// The base lens is used: the smoothed preview lens can only widen from it.
function boundedOffset(car,orbit,d,aspect,ox,oz){
 if(!(d>2&&aspect>0)||!Number.isFinite(ox+oz))return 0;
 const sy=Math.sin(orbit.yaw),cy=Math.cos(orbit.yaw),se=Math.sin(orbit.elevation),ce=Math.cos(orbit.elevation);
 const tan=Math.tan(CAMERA_FOV/(2*deg)),tx=tan*aspect;
 const oxView=ox*cy-oz*sy,ozView=(ox*sy+oz*cy)*ce,oyView=-(ox*sy+oz*cy)*se;
 let scale=1;
 const check=(x,y,z,center=false)=>{
  const screenX=x*cy-z*sy,screenY=y*ce-(x*sy+z*cy)*se,depth=d-(x*sy*ce+y*se+z*cy*ce);
  if(depth<=.3)return false;
  // Very close manual zoom can already clip a car corner even with zero
  // lead. Never worsen that framing. At ordinary zoom leave ample edge room.
  const mx=center?.59:Math.max(.88,Math.abs(screenX)/(depth*tx)+.006);
  const my=center?.55:Math.max(.87,Math.abs(screenY)/(depth*tan)+.006);
  if(mx>.965||my>.965)return false;
  const inequalities=[
   [screenX-mx*tx*depth,-oxView-mx*tx*ozView],
   [-screenX-mx*tx*depth,oxView-mx*tx*ozView],
   [screenY-my*tan*depth,-oyView-my*tan*ozView],
   [-screenY-my*tan*depth,oyView-my*tan*ozView],
   [.3-depth,-ozView]
  ];
  for(const [a,b] of inequalities){if(a>1e-5)return false;if(b>1e-8)scale=Math.min(scale,-a/b);}
  return true;
 };
 if(!check(0,0,0,true))return 0;
 const fX=Math.sin(car.yaw||0),fZ=Math.cos(car.yaw||0),rX=fZ,rZ=-fX;
 // Model extents include suspension/body travel and enough margin for wings.
 for(const x of [-1.14,1.14])for(const z of [-2.25,2.25])for(const y of [-.92,.82]){
  if(!check(rX*x+fX*z,y,rZ*x+fZ*z))return 0;
 }
 return clamp(scale,0,1);
}
function routeDirection(track,car){
 const q=routePose(track,car.progress),speed=Math.hypot(car.vx||0,car.vz||0),along=(car.vx||0)*Math.sin(q.yaw)+(car.vz||0)*Math.cos(q.yaw);
 const candidate=speed>1.25&&Math.abs(along)>Math.max(.85,speed*.57)?Math.sign(along):0;
 return {q,speed,candidate};
}
export class RoadLookAhead{
 constructor(){this.offset={x:0,y:0,z:0,direction:1,metres:0};this.reset();}
 reset(){this.ready=false;this.direction=1;this.pending=0;this.reverseTime=0;this.last=null;Object.assign(this.offset,{x:0,y:0,z:0,direction:1,metres:0});return this;}
 update(track,car,orbit,worldDistance,aspect,defaultDistance,dt,{enabled=true}={}){
  const o=this.offset;
  if(!enabled||!track?.n||!Number.isFinite(car?.progress)||!(track.length>0&&worldDistance>2&&aspect>0))return this.reset().offset;
  dt=clamp(Number.isFinite(dt)?dt:0,0,.2);
  const {q,speed,candidate}=routeDirection(track,car);
  const moved=this.last?Math.hypot(car.x-this.last.x,car.y-this.last.y,car.z-this.last.z):0;
  const recovered=this.last&&(moved>Math.max(4,speed*dt*2+2)||car.respawns!==this.last.respawns);
  if(recovered){this.ready=false;this.pending=0;this.reverseTime=0;o.x=o.z=0;}
  if(!this.ready){this.direction=candidate||1;}
  // Sustained backward motion changes the route preview; side-slip or a
  // bounce never flips the camera just because the velocity fluctuates.
  if(candidate&&candidate!==this.direction){
   if(this.pending!==candidate){this.pending=candidate;this.reverseTime=0;}
   this.reverseTime+=dt;if(this.reverseTime>=.18){this.direction=candidate;this.pending=0;this.reverseTime=0;}
  }else{this.pending=0;this.reverseTime=0;}
  const direction=this.direction,step=track.n/track.length,reach=clamp(6.2+speed*.55,6.2,20),rad=clamp(worldDistance/22,.4,1.65);
  // At low speed retain a useful preview. Grow smoothly with velocity and
  // visible-world scale, but don't force camera zoom or yaw changes.
  const aimDistance=(2.7+speed*.205)*rad;
  let vx=0,vz=0;
  for(const [fraction,w] of [[.38,.42],[.68,.36],[1,.22]]){
   let station=car.progress+reach*fraction*step*direction;
   if(track.stuntGap&&inJumpGap(station,track)){
    // Anchor to the real landing/launch lip, never a fictitious missing road.
    station=direction>0?JUMP_LANDING.start:RAMP.end;
   }
   const next=routePose(track,station);
   vx+=(next.x-q.x)*w;vz+=(next.z-q.z)*w;
  }
  const fX=Math.sin(q.yaw)*direction,fZ=Math.cos(q.yaw)*direction;
  const chord=Math.hypot(vx,vz);
  if(chord<.2||vx*fX+vz*fZ<chord*.15){vx=fX;vz=fZ;}
  else{vx/=chord;vz/=chord;}
  // Small centering contribution helps a drifting car see the road rather
  // than the outside grass, without following sideways velocity.
  const lateral=clamp(Number(car.lateral)||0,-track.width*.5,track.width*.5);
  let targetX=vx*aimDistance-q.nx*lateral*.16,targetZ=vz*aimDistance-q.nz*lateral*.16;
  let k=boundedOffset(car,orbit,worldDistance,aspect,targetX,targetZ);targetX*=k;targetZ*=k;
  if(!this.ready&&!recovered){o.x=targetX;o.z=targetZ;}
  else{const a=1-Math.exp(-dt*7.8);o.x=lerp(o.x,targetX,a);o.z=lerp(o.z,targetZ,a);}
  // A changing manual orbit/zoom, or lag while traversing a hairpin, can
  // make yesterday's safe offset unsafe. Enforce the current frustum again.
  k=boundedOffset(car,orbit,worldDistance,aspect,o.x,o.z);o.x*=k;o.z*=k;
  o.direction=direction;o.metres=Math.hypot(o.x,o.z);this.ready=true;this.last={x:car.x,y:car.y,z:car.z,respawns:car.respawns};return o;
 }
}
export function previewFov(track,car,orbit,worldDistance,aspect,defaultDistance,targetOffset=null){
 const speed= Math.hypot(car.vx||0,car.vz||0),lead=Math.hypot(targetOffset?.x||0,targetOffset?.z||0),advanced=lead>.10;
 if((speed<=2.5&&!advanced)||!Number.isFinite(car.progress)||!track?.n||!(track.length>0&&track.width>0&&worldDistance>0&&aspect>0))return CAMERA_FOV;
 // A deliberate close zoom always wins. The base distance is unchanged,
 // and wide/manual orbits still receive only a small bounded lens assist.
 const userScale=clamp(worldDistance/Math.max(1,defaultDistance),0,2.2);
 const closePreference=smooth(.62,.96,userScale);
 const motion=Math.max(smooth(2.5,12,speed),advanced?.70*smooth(.3,4,lead):0);
 if(closePreference===0)return CAMERA_FOV;
 const sy=Math.sin(orbit.yaw),cy=Math.cos(orbit.yaw);
 const se=Math.sin(orbit.elevation),ce=Math.cos(orbit.elevation);
 const q=routePose(track,car.progress);
 const along=(car.vx||0)*Math.sin(q.yaw)+(car.vz||0)*Math.cos(q.yaw);
 // Reverse genuinely follows the preceding road. Heavy sideways drifts
 // keep the forward racing line instead of switching view at every skid.
 const direction=targetOffset?.direction===-1||targetOffset?.direction===1?targetOffset.direction:along<-.45*speed?-1:1;
 const step=track.n/track.length;
 const horizon=advanced?clamp(33+speed*.80,33,52):clamp(8+speed*.87,10,34);
 let tangent=Math.tan(CAMERA_FOV/(2*deg));
 const cx=car.x+(targetOffset?.x||0),cy0=car.y+CAMERA_TARGET_HEIGHT+(targetOffset?.y||0),cz=car.z+(targetOffset?.z||0);
 const stations=[];
 const samples=advanced?12:7;for(let i=1;i<=samples;i++)stations.push(car.progress+direction*horizon*i/samples*step);
 if(track.stuntGap){
  // Always include the exact edges if they're within the lookahead horizon.
  // The uniformly spaced samples alone could stride over a narrow gap.
  for(const edge of [RAMP.start,RAMP.end,JUMP_LANDING.start,JUMP_LANDING.end]){
   const forward=((direction*(edge-car.progress)%track.n)+track.n)%track.n;
   if(forward<=horizon*step)stations.push(edge);
  }
 }
 for(const progress of stations){
  // Gap has no surface. Actual far side and ramp crest are sampled rather
  // than projecting a false road straight through the missing deck.
  if(track.stuntGap&&inJumpGap(progress))continue;
  const p=routePose(track,progress),rise=track.stuntGap?rampElevation(progress):0;
  for(let lateral=-track.width*.5;lateral<=track.width*.5;lateral+=track.width*.5){
   const x=p.x+p.nx*lateral-cx,y=p.y+rise+p.bank*lateral-cy0,z=p.z+p.nz*lateral-cz;
   // Coordinates in the centered camera's orthonormal view basis. A
   // requested free orbit can leave points behind the eye; no lens can
   // recover them, so don't force an extreme field of view for those.
   const depth=worldDistance-(x*sy*ce+y*se+z*cy*ce);
   if(depth<=2)continue;
   const sx=x*cy-z*sy,up=y*ce-(x*sy+z*cy)*se;
   tangent=Math.max(tangent,Math.abs(sx)/(depth*Math.max(.25,aspect)*.88),Math.abs(up)/(depth*.88));
  }
 }
 const speedFov=CAMERA_FOV+8*smooth(3,MAX_DRIVE_SPEED,speed);
 const required=clamp(2*Math.atan(tangent)*deg,CAMERA_FOV,CAMERA_PREVIEW_FOV);
 return CAMERA_FOV+closePreference*motion*(Math.max(speedFov,required)-CAMERA_FOV);
}
export class RoadPreviewLens{
 constructor(){this.reset();}
 reset(){this.fov=CAMERA_FOV;return this.fov;}
 update(target,dt){
  target=clamp(Number.isFinite(target)?target:CAMERA_FOV,CAMERA_FOV,CAMERA_PREVIEW_FOV);
  // Widen promptly before a hazard; settle gradually after the turn so
  // small changes in speed or the sampled road don't create lens pumping.
  const gain=target>this.fov?5.5:2.1;
  this.fov=lerp(this.fov,target,1-Math.exp(-gain*Math.max(0,dt)));
  if(Math.abs(this.fov-target)<.015)this.fov=target;
  return this.fov;
 }
}
