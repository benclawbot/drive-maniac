import test from 'node:test';import assert from 'node:assert/strict';
import {carState,stepCar,raceProgress} from '../src/physics.js';
function sim(input,steps,grip=1,c=carState(0,0,0)){for(let i=0;i<steps;i++)stepCar(c,input,grip);return c}
test('acceleration grows speed, forward motion and bounded body pitch',()=>{const c=sim({throttle:1},180);assert(c.z>12);assert(c.vz>8);assert(Math.abs(c.pitch)<=.1)});
test('service brake decreases speed from same initial state',()=>{let c=sim({throttle:1},120);const speed=Math.hypot(c.vx,c.vz);sim({brake:1},30,1,c);assert(Math.hypot(c.vx,c.vz)<speed)});
test('steering changes yaw and creates realistic signed roll',()=>{let c=sim({throttle:1},100);sim({steer:.6,throttle:.7},35,1,c);assert(c.yaw>.05);assert(c.roll>0);assert(Math.abs(c.roll)<=2.7*Math.PI/180)});
test('handbrake makes rear grip break without eliminating steering',()=>{let c=sim({throttle:1},100);let a=sim({steer:.6,throttle:.5},25,1,{...c}),b=sim({steer:.6,throttle:.5,handbrake:1},25,1,{...c});assert(b.yaw>a.yaw);assert(b.slip>0)});
test('identical input sequence and step rate deterministic',()=>{let a=sim({throttle:.8,steer:.2},1000),b=sim({throttle:.8,steer:.2},1000);assert.deepEqual(a,b)});
test('wrap forwards and backwards, invalid big jumps rejected',()=>{let c=carState(0,0,0,890);raceProgress(c,10,900,1);assert.equal(c.lap,1);raceProgress(c,890,900,2);assert.equal(c.lap,0);raceProgress(c,400,900,3);assert.equal(c.progress,890)});
test('fifth forward loop marks finish once',()=>{let c=carState(0,0,0,890);c.lap=4;raceProgress(c,2,900,42);assert(c.finished);assert.equal(c.finishTime,42)});
