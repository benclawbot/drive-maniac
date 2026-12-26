// Interpolate fixed-step presentation without altering the race simulation.
// The camera uses the very same interpolated pose as the rendered player,
// so speed, braking, drifting and impacts cannot pull it away from center.
import {clamp,wrap,lerp} from './physics.js';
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
