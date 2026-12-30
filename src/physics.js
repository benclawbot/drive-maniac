// Initial vertical slice only. Stable fixed step, explicit road progress and slip.
export const MAX_DRIVE_SPEED=24.0;
export const STEERING_MIN=.75,STEERING_MAX=1.5,STEERING_DEFAULT=1.2;
// A saved sensitivity is a physical lock/response multiplier, not a second
// joystick dead zone. Missing raw stepCar calibration retains historic AI.
export function normalizeSteeringSensitivity(value,fallback=STEERING_DEFAULT){
 const n=typeof value==='number'?value:typeof value==='string'&&value.trim()?Number(value):NaN;
 return Math.min(STEERING_MAX,Math.max(STEERING_MIN,Number.isFinite(n)?n:fallback));
}
// Independent front/rear grip balance, -1 = strong understeer,
// +1 = strong oversteer. Zero retains the approved V38 GT3 dynamics.
export const HANDLING_MIN=-1,HANDLING_MAX=1,HANDLING_DEFAULT=0;
export function normalizeHandlingBalance(value){
 const n=typeof value==='number'?value:typeof value==='string'&&value.trim()?Number(value):NaN;
 return Math.min(HANDLING_MAX,Math.max(HANDLING_MIN,Number.isFinite(n)?n:HANDLING_DEFAULT));
}
export const DT=1/60, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Rear-driven GT3: a large throttle demand while the rear contact patches
// roll through a tight low-speed bend consumes their lateral grip budget.
// The effect fades at racing speed and on a lift; no artificial yaw impulse.
export function rearDriveSaturation(u,speed,throttle,steering,grip,brake=0,handbrake=0){
 const drive=smooth(.48,.98,throttle),lock=smooth(.16,.82,Math.abs(steering));
 const lowSpeed=smooth(.65,2.8,u)*(1-smooth(8,14,speed));
 const surface=clamp(1+(1-grip)*.30,1,1.20);
 return clamp(drive*lock*lowSpeed*surface*(1-brake)*(1-handbrake),0,1);
}
export function carState(x,z,heading,progress=0){return {x,z,y:0,vx:0,vz:0,yaw:heading,w:0,roll:0,pitch:0,rollVelocity:0,pitchVelocity:0,heave:0,heaveVelocity:0,landingLoad:0,steer:0,rearGripFactor:1,progress,lap:0,finished:false,finishTime:null,slip:0,air:false};}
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
 const roll=c.air?0:clamp(ay*.0042,-SUSPENSION.maxRoll,SUSPENSION.maxRoll);
 const pitch=c.air?0:clamp(ax*.0028,-SUSPENSION.maxPitch,SUSPENSION.maxPitch);
 spring(c,'roll','rollVelocity',roll,2.9,.94,-SUSPENSION.maxRoll,SUSPENSION.maxRoll,dt);
 spring(c,'pitch','pitchVelocity',pitch,3.2,.95,-SUSPENSION.maxPitch,SUSPENSION.maxPitch,dt);
 const load=c.air?0:(c.landingLoad||0);
 spring(c,'heave','heaveVelocity',c.air?.022:-Math.min(SUSPENSION.maxCompression,Math.min(.012,Math.hypot(ax,ay)*.001)+load),3.1,.88,-SUSPENSION.maxCompression,SUSPENSION.maxDroop,dt);
 c.landingLoad=load*Math.exp(-dt*7);
}
export function suspensionLanding(c,impact){
 c.landingLoad=clamp(Math.abs(impact)*.009,0,SUSPENSION.maxCompression);
 c.heaveVelocity=clamp((c.heaveVelocity||0)-Math.min(1.24,Math.abs(impact)*.29),-1.24,.35);
}
export function resetSuspension(c){Object.assign(c,{roll:0,pitch:0,rollVelocity:0,pitchVelocity:0,heave:0,heaveVelocity:0,landingLoad:0,rearGripFactor:1});}
export function stepCar(c,input,grip=1,dt=DT){
 const steering=clamp(input.steer||0,-1,1), throttle=clamp(input.throttle||0,0,1),brake=clamp(input.brake||0,0,1),hb=clamp(input.handbrake||0,0,1);
 let f={x:Math.sin(c.yaw),z:Math.cos(c.yaw)},r={x:Math.cos(c.yaw),z:-Math.sin(c.yaw)};
 let u=c.vx*f.x+c.vz*f.z,v=c.vx*r.x+c.vz*r.z;
 const speed=Math.hypot(u,v),agile=Boolean(input.agileSteering),speedFraction=clamp(speed/MAX_DRIVE_SPEED,0,1);
 const sensitivity=normalizeSteeringSensitivity(input.steeringSensitivity,1),tune=sensitivity-1;
 // Preserve a delicate centre for fine touch/stick input, expand full lock
 // and response progressively. Neutral steering remains exactly unchanged.
 const command=Math.abs(steering),lockScale=1+tune*(.52+.48*command),response=1+tune*.82;
 const authority=1+tune*clamp(command*2.5,0,1);
 const slideAngle=Math.abs(Math.atan2(v,Math.max(2,Math.abs(u))));
 // Extra yaw authority is a turn-in improvement, not unlimited spin torque.
 // Once tyres are substantially sliding, taper the extra yaw gain naturally.
 const turnGain=(authority-1)*(tune>0?clamp(1-(slideAngle-.11)/.37,.10,1):1);
 const catchGain=Math.max(0,tune)*clamp((speed-5)/12,0,1)*(1-hb);
 const opposite=steering*c.w<0;
 // Extra front authority at speed, fading out during a large slide or
 // deliberate handbrake drift. No change to parking or airborne control.
 const speedResponse=agile?clamp((speed-10)/14,0,1):0;
 const highSpeed=speedResponse*(1-hb)*(1-clamp((Math.abs(Math.atan2(v,Math.max(2,Math.abs(u))))-.14)/.28,0,1));
 // Faster driver steering, still progressively limited as speed increases.
 // Opponent controller retains its original calibration.
 const sl=agile?clamp(.65-speed*.013+.055*highSpeed,.24,.65):clamp(.62-speed*.014,.19,.62);
 const reversing=c.steer*steering<-.004;
 c.steer=lerp(c.steer,steering*Math.min(.84,sl*lockScale),1-Math.exp(-dt*(agile?(reversing?25+8*highSpeed:19+4*highSpeed):12)*response));
 // A free-flight car keeps horizontal momentum. Wheels turning or braking
 // in the air cannot push on the road; preserve a little existing yaw inertia.
 if(c.air){
  const drag=Math.max(0,1-.0018*speed*dt);
  c.vx*=drag;c.vz*=drag;c.w*=Math.exp(-.65*dt);c.yaw=wrap(c.yaw+c.w*dt);
  c.x+=c.vx*dt;c.z+=c.vz*dt;c.slip=Math.abs(Math.atan2(v,Math.max(1,Math.abs(u))));
  updateSuspension(c,0,0,dt);return c;
 }
 // Steering a stationary car turns its visible wheels, not the car itself.
 // Smoothly build tyre authority as the contact patches begin to roll.
 const rolling=clamp(speed/2,0,1);
 const balance=normalizeHandlingBalance(input.handlingBalance);
 // Change real axle lateral authority, not steering lock or a scripted yaw.
 // Roll-in and corner load smooth the range; no effect when driving straight.
 const cornerLoad=smooth(.025,.45,Math.max(Math.abs(c.steer),Math.abs(v)/Math.max(2,speed)*.8,Math.abs(c.w)*.24))*rolling;
 const under=Math.max(0,-balance)*cornerLoad;
 const counterCatch=smooth(.08,.9,-steering*c.w);
 // A countersteer may continue after yaw rate has nearly reached zero.
 // Use the signed body slip as well as yaw rate for the tuning-only catch.
 const balanceCatch=Math.max(counterCatch,smooth(.015,.18,steering*Math.atan2(v,Math.max(2,Math.abs(u)))));
 const liftCatch=(1-smooth(.04,.40,command))*(1-smooth(.05,.55,throttle));
 const over=Math.max(0,balance)*cornerLoad*(1-.92*balanceCatch)*(1-.85*liftCatch)*(1-.16*speedFraction);
 const frontBalance=1-.48*under+.11*over;
 const rearBalance=1+.27*under-.62*over;
 const frontSlip=Math.atan2(v+1.1*c.w,Math.max(2,Math.abs(u)))-c.steer*Math.sign(u||1);
 const rearSlip=Math.atan2(v-1.1*c.w,Math.max(2,Math.abs(u)));
 // Forward load transfer keeps the front tyres steering while trail braking.
 const front=-Math.tanh(frontSlip*3.2)*grip*7.8*rolling*(1-.13*brake)*(1+.17*highSpeed)*(1+(authority-1)*.39*(1-.45*hb))*frontBalance;
 const signedSlip=Math.atan2(v,Math.max(2,Math.abs(u)));
 // Power rotation is progressive. Relax the rear contact patch first on a
 // handbrake pull, then restore grip over a short interval when released.
 const powerLoss=throttle*Math.abs(steering)*(.17+.12*clamp(Math.abs(signedSlip)/.40,0,1))*(1-.55*under);
 // Opposite steering unloads this additional power-slide demand, so
 // a player can catch the rear without fighting a perpetually loose axle.
 const rearDrive=rearDriveSaturation(u,speed,throttle,steering,grip,brake,hb)*(1-.82*counterCatch)*(1-.60*under);
 const rearTarget=clamp((1-.80*hb)*(1-powerLoss)*(1-.10*brake)*(1-.48*rearDrive)*rearBalance,.16,1.27);
 c.rearGripFactor=lerp(c.rearGripFactor??1,rearTarget,1-Math.exp(-dt*(rearTarget<(c.rearGripFactor??1)?20:9)));
 const rear=-Math.tanh(rearSlip*3.2)*grip*7.8*rolling*c.rearGripFactor;
 // Braking is available only through tyre grip and opposes motion even
 // during a sideways slide. A wet or snowy course has longer stopping distances.
 // A reverse command takes over only after stopping or while already backing.
 const reverse=!input.noReverse&&brake>.05&&throttle<.05&&(speed<.2||(u<-.1&&Math.abs(v)<Math.max(1.4,-u*.75)));
 // Leave coast, braking and low-speed acceleration alone. Progressive
 // power roll-off over the final 4 m/s lowers the level-road top speed.
 const drag=(reverse?.16:input.fastDrive?10/(26.4*26.4):.018)*u*Math.abs(u);
 const limiter=clamp((u-(MAX_DRIVE_SPEED-4))/4,0,1),rolloff=limiter*limiter*(3-2*limiter);
 const governed= input.fastDrive&&!reverse ? rolloff*(1-(MAX_DRIVE_SPEED/26.4)**2) : 0;
 const thrust=input.thrust===1?10.5*clamp((34-u)/4,0,1):0;
 const propel=thrust+(reverse?-brake*4:throttle*10*(1-governed)*(1-.12*rearDrive))-drag;
 const retard=Math.min(speed/dt,((reverse?0:brake*11.6)+hb*3.8)*grip);
 let tireX=-(speed>1e-5?retard*u/speed:0),tireY=(front+rear)*.5-(speed>1e-5?retard*v/speed:0);
 // The same contact patch cannot supply unlimited cornering and braking
 // forces simultaneously. Share a modest combined longitudinal/lateral budget.
 const tireScale=Math.min(1,12.0*grip/Math.max(1e-5,Math.hypot(tireX,tireY)));
 let ax=propel+tireX*tireScale,ay=tireY*tireScale;
 const yawGain=(agile?.67-.045*speedFraction+.045*highSpeed:.55)*(1+turnGain*.66*(1-.35*hb)),yawDamping=(agile?1.02+.12*highSpeed+(opposite?.82*speedResponse*(1-hb):0):.85)+catchGain*(opposite?3.1:slideAngle>.25?.72:0)+Math.max(0,balance)*balanceCatch*.95;
 // During a released drift, natural countersteer aligns the chassis
 // with its momentum; no direct rotation or velocity snap.
 const counter=steering*signedSlip>0||Math.abs(steering)<.10;
 const recovery=agile?clamp((Math.abs(signedSlip)-.12)/.45,0,1)*(1-hb)*(counter?1:.23)*rolling:0;
 const align=agile&&u>0?clamp(signedSlip*4.2,-2.6,2.6)*grip*recovery*(1+catchGain*1.5+Math.max(0,balance)*balanceCatch*.45):0;
 c.w+=((front-rear)*tireScale*1.12*yawGain+align-c.w*(yawDamping+recovery*1.4))*dt;
 if(speed<2)c.w=lerp(c.w,steering*u*(agile?.39:.32)*lockScale*(1-.28*under+.12*over),Math.min(1,dt*(agile?8:6)*response));
 // Starter Kit direction assist: responsive at low speed, tire dynamics dominate at speed.
 if(Number.isFinite(input.headingTarget)){const err=wrap(input.headingTarget-c.yaw),assist=agile?clamp(1-speed/18,.20+.14*highSpeed,1):clamp(1-speed/15,.12,1);const strength=clamp(input.headingStrength??1,.10,1),micro=strength+(1-strength)*(.48+.52*Math.sqrt(Math.min(1,Math.abs(err)/.45)));const headingScale=(1+tune*(.52+.48*Math.min(1,Math.abs(err))))*(1-.43*under),maxRate=(agile?3.1:2.8)*headingScale;c.w=lerp(c.w,clamp(err*(agile?3.4:3)*micro*strength*headingScale,-maxRate,maxRate),1-Math.exp(-dt*(agile?8.5+(err*c.w<0?3.4*speedResponse:0):7)*assist*rolling*(1-.50*recovery)*response*(1-.42*over)));}
 c.vx+=(ax*f.x+ay*r.x)*dt;c.vz+=(ax*f.z+ay*r.z)*dt;
 if(input.noReverse&&brake>0&&throttle===0&&Math.hypot(c.vx,c.vz)<.45){c.vx=0;c.vz=0;}
 c.yaw=wrap(c.yaw+c.w*dt); c.x+=c.vx*dt;c.z+=c.vz*dt;
 c.slip=Math.abs(Math.atan2(v,Math.max(1,Math.abs(u))));
 updateSuspension(c,ax,ay,dt);
 return c;
}
export function raceProgress(c,near,count,time){let delta=near-c.progress;if(delta>count/2)delta-=count;if(delta<-count/2)delta+=count;if(Math.abs(delta)>count*.12)return; if(c.progress>count*.85&&near<count*.15&&delta>0){c.lap++;if(c.lap===5&&!c.finished){c.finished=true;c.finishTime=time;}}if(c.progress<count*.15&&near>count*.85&&delta<0)c.lap--; c.progress=near;}
export function aiInput(c,target,look,grip){let angle=Math.atan2(target.x-c.x,target.z-c.z),err=wrap(angle-c.yaw),speed=Math.hypot(c.vx,c.vz),bend=Math.abs(wrap(look-angle));let desired=(12+10*(1-Math.min(1,bend)))*Math.sqrt(grip);return{steer:clamp(err*1.8,-1,1),throttle:clamp((desired-speed)*.18,.0,1),brake:clamp((speed-desired)*.2,0,1),handbrake:Math.abs(err)>.5&&speed>9?.35:0};}
