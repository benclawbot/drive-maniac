// Audio-only drivetrain: turns road speed and pedals into flat-six revs and
// gear changes. It never feeds back into the physics simulation.
export const IDLE_RPM=950,REDLINE_RPM=8600,SHIFT_UP_RPM=8150;
// Speed (m/s) at which each gear would reach the redline.
export const GEAR_TOPS=Object.freeze([6.4,10.2,14.2,18.6,23.2,26.0]);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const gearRpm=(speed,gear)=>IDLE_RPM+(REDLINE_RPM-IDLE_RPM)*clamp(speed/GEAR_TOPS[gear],0,1);
export const firingFrequency=rpm=>rpm/60*3;
export function createDrivetrain(){return {gear:0,rpm:IDLE_RPM,cut:0,throttle:0,neutral:true};}
export const gearLabel=(d,reverse=false)=>d.neutral?'N':reverse?'R':String(d.gear+1);
export function stepDrivetrain(d,{speed=0,throttle=0,neutral=false,air=false}={},dt=1/60){
 dt=clamp(dt,0,.1);let shift=0;
 throttle=clamp(throttle,0,1);d.neutral=Boolean(neutral);
 if(neutral){
  d.gear=0;d.cut=0;const goal=IDLE_RPM+throttle*6100;
  d.rpm+=(goal-d.rpm)*(1-Math.exp(-dt*(goal>d.rpm?9:4.5)));
 }else if(air){
  // Unloaded wheels flare under power and settle when lifting.
  const goal=clamp(d.rpm+(throttle>.2?2600:-1800),IDLE_RPM,REDLINE_RPM);
  d.rpm+=(goal-d.rpm)*(1-Math.exp(-dt*5));
 }else{
  // A respawn/complete stop should not display a high gear or spend
  // several audio shift-cut intervals working its way back to first.
  if(speed<.3&&d.gear>0){d.gear=0;d.cut=0;}
  if(d.cut<=0){
   if(d.gear<GEAR_TOPS.length-1&&gearRpm(speed,d.gear)>SHIFT_UP_RPM){d.gear++;d.cut=.075;shift=1;}
   else if(d.gear>0&&gearRpm(speed,d.gear-1)<SHIFT_UP_RPM-1500){d.gear--;d.cut=.065;shift=-1;}
  }
  // Clutch slip keeps a launch audible instead of dropping to idle.
  const launch=d.gear===0?IDLE_RPM+throttle*3600*(1-clamp(speed/4,0,1)):0;
  const goal=Math.max(gearRpm(speed,d.gear),launch);
  // A sequential race box cuts the spark and drops immediately to the next
  // gear ratio; downshifts give a short crisp rev-match blip.
  if(shift>0)d.rpm=goal+(d.rpm-goal)*.18;
  else if(shift<0)d.rpm=Math.min(REDLINE_RPM,goal+390);
  else d.rpm+=(goal-d.rpm)*(1-Math.exp(-dt*(d.cut>0?34:21)));
 }
 d.cut=Math.max(0,d.cut-dt);d.throttle=throttle;
 d.rpm=clamp(d.rpm,IDLE_RPM,REDLINE_RPM);
 return shift;
}
