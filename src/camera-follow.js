// Interpolate fixed-step presentation without altering the race simulation.
// The camera uses the very same interpolated pose as the rendered player,
// so speed, braking, drifting and impacts cannot pull it away from center.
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
 const ry=Number.isFinite(car.roadYaw)?car.roadYaw:car.yaw,sg=Number.isFinite(car.surfaceGrade)?car.surfaceGrade:car.grade||0;out.roadYaw=alpha===1?ry:previous.roadYaw+wrap(ry-previous.roadYaw)*alpha;out.surfaceGrade=alpha===1?sg:lerp(previous.surfaceGrade,sg,alpha);out.air=Boolean(car.air);out.id=car.id;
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

// Expand only the centered perspective frustum, never the follow point or
// orbit. This preserves the player's original framing at rest and gives a
// moving driver more time to see the actual next bend and receiving deck.
export const CAMERA_FOV=47, CAMERA_PREVIEW_FOV=62;
const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v);};
const deg=180/Math.PI;
export function previewFov(track,car,orbit,worldDistance,aspect,defaultDistance){
 const speed= Math.hypot(car.vx||0,car.vz||0);
 if(speed<=2.5||!Number.isFinite(car.progress)||!track?.n||!(track.length>0&&track.width>0&&worldDistance>0&&aspect>0))return CAMERA_FOV;
 // A deliberate close zoom always wins. The base distance is unchanged,
 // and wide/manual orbits still receive only a small bounded lens assist.
 const userScale=clamp(worldDistance/Math.max(1,defaultDistance),0,2.2);
 const closePreference=smooth(.62,.96,userScale);
 const motion=smooth(2.5,12,speed);
 if(closePreference===0)return CAMERA_FOV;
 const sy=Math.sin(orbit.yaw),cy=Math.cos(orbit.yaw);
 const se=Math.sin(orbit.elevation),ce=Math.cos(orbit.elevation);
 const q=routePose(track,car.progress);
 const along=(car.vx||0)*Math.sin(q.yaw)+(car.vz||0)*Math.cos(q.yaw);
 // Reverse genuinely follows the preceding road. Heavy sideways drifts
 // keep the forward racing line instead of switching view at every skid.
 const direction=along<-.45*speed?-1:1;
 const step=track.n/track.length;
 const horizon=clamp(8+speed*.87,10,34);
 let tangent=Math.tan(CAMERA_FOV/(2*deg));
 const cx=car.x,cy0=car.y+CAMERA_TARGET_HEIGHT,cz=car.z;
 const stations=[];
 for(let i=1;i<=7;i++)stations.push(car.progress+direction*horizon*i/7*step);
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
