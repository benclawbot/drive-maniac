import test from 'node:test';
import assert from 'node:assert/strict';
import {carState,stepCar,MAX_DRIVE_SPEED,DT} from '../src/physics.js';
// V24 actual stepCar measurements at 23 m/s, 21 fixed steps, .72 throttle.
// Measure trajectory as well as body heading so extra yaw alone cannot pass.
const baseline={pad:{yaw:.18832844580002434,path:.054323589902623155,reverse:13*DT},touch:{yaw:.3407761166018886,path:.0652434643844372,reverse:10*DT}};
function turn(speed,direction,mode,grip=1){
 const c={...carState(0,0,0),vz:speed};
 const cmd={steer:direction,throttle:.72,fastDrive:true,agileSteering:true,...mode==='touch'?{headingTarget:direction*.85,headingStrength:1}:{}};
 for(let i=0;i<21;i++)stepCar(c,cmd,grip,DT);
 const yaw=Math.abs(c.yaw),path=Math.abs(Math.atan2(c.vx,c.vz));
 let n=0;while(c.w*direction>0&&n<120){stepCar(c,{...cmd,steer:-direction,...mode==='touch'?{headingTarget:-direction*.85}:{}},grip);n++}
 return {yaw,path,reverse:n*DT};
}
test('23 m/s turns improve real trajectory by 15%+, smoothly on both controls, without slower reversal',()=>{
 for(const mode of ['pad','touch'])for(const direction of [-1,1]){
  const a=turn(23,direction,mode);assert.ok(a.path>baseline[mode].path*1.15);assert.ok(a.yaw>baseline[mode].yaw*1.15);
  assert.ok(a.reverse<=baseline[mode].reverse+1e-9);
 }
 for(const grip of [.76,.52])for(const mode of ['pad','touch']){
  const a=turn(23,1,mode,grip),b=turn(23,-1,mode,grip);
  assert.ok(a.path>0&&a.yaw<.65&&a.reverse<.45);assert.ok(Math.abs(a.yaw-b.yaw)<1e-8&&Math.abs(a.path-b.path)<1e-8);
 }
});
test('new top speed is 86.4 km/h on level full throttle, regulated without a hard velocity clamp',()=>{
 const c=carState(0,0,0);
 for(let i=0;i<60*25;i++)stepCar(c,{throttle:1,fastDrive:true,agileSteering:true});
 assert.ok(Math.abs(Math.hypot(c.vx,c.vz)-MAX_DRIVE_SPEED)<.001);assert.equal(MAX_DRIVE_SPEED*3.6,86.4);
 const overspeed={...carState(0,0,0),vz:25};stepCar(overspeed,{throttle:1,fastDrive:true,agileSteering:true});assert.ok(overspeed.vz>24&&overspeed.vz<25);
});
