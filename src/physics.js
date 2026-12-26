// Initial vertical slice only. Stable fixed step, explicit road progress and slip.
export const MAX_DRIVE_SPEED=26.4;
export const DT=1/60, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function carState(x,z,heading,progress=0){return {x,z,y:0,vx:0,vz:0,yaw:heading,w:0,roll:0,pitch:0,rollVelocity:0,pitchVelocity:0,heave:0,heaveVelocity:0,steer:0,progress,lap:0,finished:false,finishTime:null,slip:0,air:false};}
export const SUSPENSION={maxRoll:2.7*Math.PI/180,maxPitch:1.6*Math.PI/180,maxCompression:.055,maxDroop:.030};
// Stiff, well-damped GT-style chassis. Relative to the road rather than the
// world horizon. Semi-implicit spring integration at the game's fixed 60Hz.
function spring(c,k,v,target,hz,damping,limitLow,limitHigh,dt){
 const omega=2*Math.PI*hz;let position=c[k]||0,velocity=c[v]||0;
 velocity+=(omega*omega*(target-position)-2*damping*omega*velocity)*dt;
 const next=position+velocity*dt;position=clamp(next,limitLow,limitHigh);
 if(position!==next&&Math.sign(velocity)===Math.sign(next-position))velocity=0;
 c[k]=position;c[v]=velocity;
}
export function updateSuspension(c,ax,ay,dt=DT){
 // Actual lateral force tips the top of the body opposite turn acceleration.
 // Positive local-X force -> positive local-Z roll -> upper chassis moves -X.
 const roll=c.air?0:clamp(ay*.0047,-SUSPENSION.maxRoll,SUSPENSION.maxRoll);
 const pitch=c.air?0:clamp(ax*.0026,-SUSPENSION.maxPitch,SUSPENSION.maxPitch);
 spring(c,'roll','rollVelocity',roll,2.7,.88,-SUSPENSION.maxRoll,SUSPENSION.maxRoll,dt);
 spring(c,'pitch','pitchVelocity',pitch,3.0,.91,-SUSPENSION.maxPitch,SUSPENSION.maxPitch,dt);
 spring(c,'heave','heaveVelocity',c.air?.022:0,2.8,.82,-SUSPENSION.maxCompression,SUSPENSION.maxDroop,dt);
}
export function suspensionLanding(c,impact){c.heaveVelocity=clamp((c.heaveVelocity||0)-Math.min(1.02,Math.abs(impact)*.24),-1.02,.35);}
export function resetSuspension(c){Object.assign(c,{roll:0,pitch:0,rollVelocity:0,pitchVelocity:0,heave:0,heaveVelocity:0});}
export function stepCar(c,input,grip=1,dt=DT){
 const steering=clamp(input.steer||0,-1,1), throttle=clamp(input.throttle||0,0,1),brake=clamp(input.brake||0,0,1),hb=clamp(input.handbrake||0,0,1);
 let f={x:Math.sin(c.yaw),z:Math.cos(c.yaw)},r={x:Math.cos(c.yaw),z:-Math.sin(c.yaw)};
 let u=c.vx*f.x+c.vz*f.z,v=c.vx*r.x+c.vz*r.z;
 const speed=Math.hypot(u,v),agile=Boolean(input.agileSteering),speedFraction=clamp(speed/MAX_DRIVE_SPEED,0,1);
 // Faster driver steering, still progressively limited as speed increases.
 // Opponent controller retains its original calibration.
 const sl=agile?clamp(.64-speed*.013,.23,.64):clamp(.62-speed*.014,.19,.62);
 c.steer=lerp(c.steer,steering*sl,Math.min(1,dt*(agile?16.5:11)));
 const frontSlip=Math.atan2(v+1.1*c.w,Math.max(2,Math.abs(u)))-c.steer*Math.sign(u||1);
 const rearSlip=Math.atan2(v-1.1*c.w,Math.max(2,Math.abs(u)));
 const front=-Math.tanh(frontSlip*3.2)*grip*7.5*(1-.31*brake);
 const rear=-Math.tanh(rearSlip*3.2)*grip*7.5*(1-.79*hb)*(1-.22*throttle*Math.abs(steering));
 const propel=(!input.noReverse&&brake>.05&&speed<.65&&throttle<.05?-brake*4:throttle*10)-(input.fastDrive?10/(MAX_DRIVE_SPEED*MAX_DRIVE_SPEED):.018)*u*Math.abs(u);
 const retard=(brake*10+hb*3.8)*Math.sign(u);
 let ax=propel-(Math.abs(u)>.4?retard:0),ay=(front+rear)*.5;
 const yawGain=agile?.67-.045*speedFraction:.55,yawDamping=agile?1.02:.85;
 c.w+=((front-rear)*1.12*yawGain-c.w*yawDamping)*dt;
 if(speed<2)c.w=lerp(c.w,steering*u*(agile?.39:.32),dt*(agile?8:6));
 // Starter Kit direction assist: responsive at low speed, tire dynamics dominate at speed.
 if(Number.isFinite(input.headingTarget)){const err=wrap(input.headingTarget-c.yaw),assist=agile?clamp(1-speed/18,.20,1):clamp(1-speed/15,.12,1);const strength=clamp(input.headingStrength??1,.10,1),micro=strength+(1-strength)*(.48+.52*Math.sqrt(Math.min(1,Math.abs(err)/.45)));const maxRate=agile?3.1:2.8;c.w=lerp(c.w,clamp(err*(agile?3.4:3)*micro*strength,-maxRate,maxRate),1-Math.exp(-dt*(agile?8.5:7)*assist));}
 c.vx+=(ax*f.x+ay*r.x)*dt;c.vz+=(ax*f.z+ay*r.z)*dt;
 if(input.noReverse&&brake>0&&throttle===0&&Math.hypot(c.vx,c.vz)<.45){c.vx=0;c.vz=0;}
 c.yaw=wrap(c.yaw+c.w*dt); c.x+=c.vx*dt;c.z+=c.vz*dt;
 c.slip=Math.abs(Math.atan2(v,Math.max(1,Math.abs(u))));
 updateSuspension(c,ax,ay,dt);
 return c;
}
export function raceProgress(c,near,count,time){let delta=near-c.progress;if(delta>count/2)delta-=count;if(delta<-count/2)delta+=count;if(Math.abs(delta)>count*.12)return; if(c.progress>count*.85&&near<count*.15&&delta>0){c.lap++;if(c.lap===5&&!c.finished){c.finished=true;c.finishTime=time;}}if(c.progress<count*.15&&near>count*.85&&delta<0)c.lap--; c.progress=near;}
export function aiInput(c,target,look,grip){let angle=Math.atan2(target.x-c.x,target.z-c.z),err=wrap(angle-c.yaw),speed=Math.hypot(c.vx,c.vz),bend=Math.abs(wrap(look-angle));let desired=(12+10*(1-Math.min(1,bend)))*Math.sqrt(grip);return{steer:clamp(err*1.8,-1,1),throttle:clamp((desired-speed)*.18,.0,1),brake:clamp((speed-desired)*.2,0,1),handbrake:Math.abs(err)>.5&&speed>9?.35:0};}
