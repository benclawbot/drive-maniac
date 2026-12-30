import test from 'node:test';
import assert from 'node:assert/strict';
import {carState,stepCar,MAX_DRIVE_SPEED,DT,SUSPENSION} from '../src/physics.js';
import {directionalInput} from '../src/mobile-controls.js';
const run=(speed,sign,agile)=>{
 const c=carState(0,0,0);c.vz=speed;
 for(let i=0;i<21;i++)stepCar(c,{steer:sign,throttle:.7,fastDrive:true,agileSteering:agile},1,DT);
 const yaw=Math.abs(c.yaw),rate=Math.abs(c.w);
 let n=0;while(c.w*sign>0&&n<120){stepCar(c,{steer:-sign,throttle:.7,fastDrive:true,agileSteering:agile},1,DT);n++;}
 return {yaw,rate,reversal:n*DT,roll:Math.abs(c.roll)};
};
test('player GT3 turns more accurately and reverses yaw 40ms+ earlier in both directions',()=>{
 for(const speed of [5,12,23,26.4]){
  const legacy=run(speed,1,false),left=run(speed,1,true),right=run(speed,-1,true);
  assert.ok(left.yaw>legacy.yaw*1.2&&left.yaw<legacy.yaw*(speed>18?2.05:1.55));
  assert.ok(legacy.reversal-left.reversal>=.04);
  assert.ok(Math.abs(left.yaw-right.yaw)<1e-7&&Math.abs(left.reversal-right.reversal)<1e-7);
  assert.ok(left.roll<=SUSPENSION.maxRoll&&right.roll<=SUSPENSION.maxRoll);
 }
});
test('86 km/h sprint gearing remains unassisted at full touch travel',()=>{
 const car=carState(0,0,0);
 for(let i=0;i<60*25;i++)stepCar(car,directionalInput({x:0,y:1},car,0,Math.PI/2),1,DT);
 const kmh=Math.hypot(car.vx,car.vz)*3.6;assert.ok(kmh>=85.8&&kmh<=86.8);
 assert.equal(MAX_DRIVE_SPEED,24.0);
 const turn=directionalInput({x:1,y:0},car,0,Math.PI/2);assert.ok(turn.agileSteering);
 assert.equal(turn.throttle,1);assert.equal(turn.brake,0);
});
