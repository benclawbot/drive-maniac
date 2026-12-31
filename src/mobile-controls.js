/*
 * Floating touch controller adapted from mrdoob/Starter-Kit-Racing
 * js/Controls.js (MIT, Copyright 2023 Kenney, 2026 mrdoob).
 * See licenses/starter-kit-racing-MIT.txt. The source uses a floating origin,
 * pointer capture, normalized radial travel and a world-direction target.
 * Drive Maniac adds camera-relative rotation, analog speed/braking, cleanup
 * and two-finger camera gestures without replacing the existing race physics.
 */
import {clamp,wrap,MAX_DRIVE_SPEED} from './physics.js';
export const DEADZONE=.075, RANGE=100;
export const THROTTLE_EXPONENT=2.05, STEERING_EXPONENT=1.45;
// Progressive response maps the first half of physical travel to about one fifth of demand.
export function exponentialResponse(magnitude,exponent=THROTTLE_EXPONENT,deadZone=DEADZONE){
 return Math.pow(clamp((magnitude-deadZone)/(1-deadZone),0,1),exponent);
}
export function stickTravel(width,height){return clamp(Math.min(width,height)*.245,86,116);}
// Fitted from the supplied portrait capture (actual car screen bounds).
export const START_ELEVATION=37.5*Math.PI/180, CHASE_DISTANCE=22;
export function startDistance(aspect=16/9){return CHASE_DISTANCE+16*clamp((1-aspect)/.55,0,1);}
// The chase starts directly behind the actual vehicle heading; orbit is
// subsequently free and camera-relative touch input follows every adjustment.
export function startingCameraPose(car,aspect=16/9){
 const yaw=wrap(car.yaw+Math.PI),elevation=START_ELEVATION,d=startDistance(aspect),center={x:car.x,y:car.y+1,z:car.z};
 return {yaw,elevation,distance:d/CHASE_DISTANCE,center,position:{x:center.x+Math.cos(elevation)*Math.sin(yaw)*d,y:center.y+Math.sin(elevation)*d,z:center.z+Math.cos(elevation)*Math.cos(yaw)*d}};
}
export function radialVector(dx,dy,range=RANGE){
 let x=dx/range,y=dy/range;
 const m=Math.hypot(x,y);if(m>1){x/=m;y/=m;}
 return {x,y,mag:Math.min(1,m)};
}
// Screen orthogonal basis for the actual orbit camera. Screen-down is toward
// the camera; compensate foreshortening so diagonals also point where dragged.
export function worldHeading(x,y,azimuth,elevation=Math.PI/2){
 const dy=y/Math.max(.35,Math.sin(elevation));
 const wx=x*Math.cos(azimuth)+dy*Math.sin(azimuth);
 const wz=-x*Math.sin(azimuth)+dy*Math.cos(azimuth);
 return Math.atan2(wx,wz);
}
// Driver-relative right is -yaw in our +Z-forward, Y-up world.
export function conventionalSteer(stick,exponent=STEERING_EXPONENT){
 const x=clamp(stick||0,-1,1);return -Math.sign(x)*Math.pow(Math.abs(x),exponent);
}
// Driving input stays level-triggered (held gas), separate from the
// menu's edge-triggered A/Start actions. Some controllers report the
// trigger as a digital button and may return 0/undefined for its value.
export function driveButton(button,deadZone=.06){
 const raw=Number(button?.value);
 if(button?.pressed&&(!Number.isFinite(raw)||raw<=deadZone))return 1;
 return Number.isFinite(raw)&&raw>deadZone?clamp(raw,0,1):0;
}
export function selectDrivingGamepad(pads,preferred=null){
 const available=Array.from(pads||[]).filter(p=>p&&p.connected!==false);
 const current=available.find(p=>p===preferred||(Number.isInteger(preferred?.index)&&p.index===preferred.index))||null;
 const active=p=>driveButton(p?.buttons?.[7])>.12||driveButton(p?.buttons?.[6])>.12||Math.abs(Number(p?.axes?.[0])||0)>.2;
 // Do not let a connected but idle controller mask the pedal on the
 // controller the driver is actually holding. Maintain the current pad
 // when all are idle (or both are active), rather than flipping every frame.
 if(current&&active(current))return current;
 return available.find(active)||current||available.find(p=>p.mapping==='standard')||available[0]||null;
}
export function primaryDriveControls(pad,keys={},handbrake=0){
 const keySteer=(keys.ArrowRight||keys.KeyD?1:0)-(keys.ArrowLeft||keys.KeyA?1:0);
 return {stick:Number(pad?.axes?.[0])||0,keySteer,
  gas:Math.max(driveButton(pad?.buttons?.[7]),keys.ArrowUp||keys.KeyW?1:0),
  brake:Math.max(driveButton(pad?.buttons?.[6]),keys.ArrowDown||keys.KeyS?1:0),
  hb:Math.max(handbrake,keys.Space?1:0)};
}
// Retain an accelerator held before the countdown starts without treating
// Space-to-activate a menu button as a held handbrake. Do not steal typing
// or arrow navigation from editable menu controls.
export function prelaunchDriveKey(e){
 return !e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target?.isContentEditable&&
 !['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName)&&
 ['KeyW','ArrowUp','KeyS','ArrowDown','KeyA','ArrowLeft','KeyD','ArrowRight'].includes(e.code);
}
export function useDirectionalTouch({mobile,playing,direct,gas,brake,hb,autoThrottle,active}){
 return mobile&&playing&&!direct&&!gas&&!brake&&!hb&&(!autoThrottle||active);
}
export function directionalInput(vector,car,azimuth,elevation,grip=1,cornerLimit=Infinity,calibration=null){
 const deadZone=calibration?clamp(calibration.deadZone*.5,0,.15):DEADZONE;
 const steeringExponent=calibration?clamp(calibration.response,.65,2.75):STEERING_EXPONENT;
 const mag=Math.min(1,Math.hypot(vector.x,vector.y));
 const speed=Math.hypot(car.vx,car.vz);
 if(mag<=deadZone)return {steer:0,throttle:0,brake:clamp(speed*.13,0,.85),handbrake:0,noReverse:true,agileSteering:true};
 const heading=worldHeading(vector.x,vector.y,azimuth,elevation);
 const error=wrap(heading-car.yaw);
 const demand=exponentialResponse(mag,THROTTLE_EXPONENT,deadZone),authority=.18+.82*demand;
 // Analog radius commands target speed, angle commands desired direction.
 // A large direction change at speed brakes before the rotation; at walking
 // speed the car can turn out of a wall instead of reversing into it.
 const turn=Math.abs(error),assist=Number.isFinite(cornerLimit),limit=assist?22*Math.sqrt(grip):MAX_DRIVE_SPEED;
 // Optional corner assist is explicit; full manual pad travel never brakes
 // on behalf of the player, including while turning sharply.
 const target=Math.max(.8,limit*demand)*(assist?1-.72*clamp(turn/1.7,0,1):1);
 const wanted=Math.max(.7,Math.min(target,cornerLimit));
 let throttle=Math.min(clamp((wanted-speed)*.40,0,1),authority);
 let brake=clamp((speed-wanted)*.36,0,1);
 if(!assist&&mag>=.985){throttle=1;brake=0;}
 const steerRaw=clamp(error/.44,-1,1);
 return {steer:Math.sign(steerRaw)*Math.pow(Math.abs(steerRaw),steeringExponent+.4*(1-demand))*authority,throttle,brake,handbrake:0,noReverse:true,headingTarget:heading,headingStrength:authority,fastDrive:!assist,agileSteering:true};
}
export class FloatingJoystick{
 constructor({zone,base,knob,onCamera=()=>{}}){
  Object.assign(this,{zone,base,knob,onCamera,pointers:new Map(),primary:null,startX:0,startY:0,vector:{x:0,y:0,mag:0},gesture:null,enabled:false,range:RANGE});
  this.zone.addEventListener('pointerdown',e=>this.down(e));
  this.zone.addEventListener('pointermove',e=>this.move(e));
  for(const type of ['pointerup','pointercancel','lostpointercapture'])this.zone.addEventListener(type,e=>this.end(e));
  this.zone.addEventListener('contextmenu',e=>e.preventDefault());
 }
 setEnabled(on){this.enabled=Boolean(on);this.zone.hidden=!on;if(!on)this.clear();}
 down(e){
  if(!this.enabled||this.pointers.size>=2)return;
  e.preventDefault();this.zone.setPointerCapture(e.pointerId);
  this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(this.primary===null){this.primary=e.pointerId;this.anchor(e.clientX,e.clientY);}
  else{this.gesture=this.pair();this.neutral();this.base.hidden=true;}
 }
 anchor(x,y){this.startX=x;this.startY=y;this.neutral();const rect=this.zone.getBoundingClientRect?.();this.range=rect&&rect.width&&rect.height?stickTravel(rect.width,rect.height):RANGE;const diameter=2*this.range+40;this.base.style.width=diameter+'px';this.base.style.height=diameter+'px';this.base.style.marginLeft=(-diameter/2)+'px';this.base.style.marginTop=(-diameter/2)+'px';this.base.style.left=x+'px';this.base.style.top=y+'px';this.base.hidden=false;}
 pair(){const [a,b]=this.pointers.values();return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)};}
 move(e){
  if(!this.pointers.has(e.pointerId))return;e.preventDefault();this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(this.pointers.size===2){const q=this.pair(),p=this.gesture;if(p)this.onCamera({dx:q.x-p.x,dy:q.y-p.y,zoom:p.d/q.d,rotation:wrap(q.angle-p.angle)});this.gesture=q;return;}
  this.vector=radialVector(e.clientX-this.startX,e.clientY-this.startY,this.range);
  // Visual travel tracks the larger physical range while preserving the floating origin.
  this.knob.style.transform='translate('+this.vector.x*this.range*.82+'px,'+this.vector.y*this.range*.82+'px)';
 }
 end(e){
  if(!this.pointers.has(e.pointerId))return;
  this.pointers.delete(e.pointerId);this.neutral();this.gesture=null;
  if(this.pointers.size){const [id,p]=this.pointers.entries().next().value;this.primary=id;this.anchor(p.x,p.y);}
  else{this.primary=null;this.base.hidden=true;}
 }
 neutral(){this.vector={x:0,y:0,mag:0};this.knob.style.transform='';}
 clear(){const ids=[...this.pointers.keys()];this.pointers.clear();this.primary=null;this.gesture=null;this.neutral();this.base.hidden=true;for(const id of ids){try{if(this.zone.hasPointerCapture(id))this.zone.releasePointerCapture(id);}catch{}}}
 get active(){return this.primary!==null&&this.pointers.size===1;}
}
