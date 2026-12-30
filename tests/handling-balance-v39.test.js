import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {carState,stepCar,DT,normalizeHandlingBalance,HANDLING_MIN,HANDLING_MAX,HANDLING_DEFAULT} from '../src/physics.js';
import {createRace,routePose,stepRace} from '../src/race-engine.js';
import {makeCircuitRoute,getCircuit} from '../src/circuit-catalog.js';
const speeds=[4,12,22],grips=[1,.76,.52],balanceValues=[-1,-.5,0,.5,1];
const base={agileSteering:true,fastDrive:true,steeringSensitivity:1.2};
const start=speed=>({...carState(0,0,0),vz:speed});
function turn(speed,grip,balance,dir=1,touch=false){
 const c=start(speed),input={...base,steer:dir*.85,throttle:1,handlingBalance:balance,...touch?{headingTarget:.85*dir,headingStrength:.8}:{}};
 for(let i=0;i<39;i++)stepCar(c,input,grip,DT);return c;
}
test('balance range is broad, symmetric and safe for corrupted saved settings',()=>{
 assert.deepEqual([HANDLING_MIN,HANDLING_DEFAULT,HANDLING_MAX],[-1,0,1]);
 for(const [v,expected] of [[-5,-1],[5,1],['-.7',-.7],[null,0],['',0],[Infinity,0],['not a number',0],[undefined,0]])assert.equal(normalizeHandlingBalance(v),expected);
});
test('actual front and rear grip balance spans pronounced understeer through oversteer on all surfaces and controls',()=>{
 for(const g of grips)for(const v of speeds)for(const touch of [false,true]){
  const [tight,mild,neutral,loose,drift]=balanceValues.map(b=>turn(v,g,b,1,touch)),states=[tight,mild,neutral,loose,drift];
  for(let i=1;i<states.length;i++){
   assert.ok(states[i].yaw>states[i-1].yaw&&states[i].slip>states[i-1].slip,'progressive handling '+[g,v,touch,i]);
   assert.ok(states[i].rearGripFactor<states[i-1].rearGripFactor);
  }
  assert.ok(tight.yaw<neutral.yaw*.8);assert.ok(drift.slip>tight.slip*1.6);
  assert.ok(tight.x>0&&drift.x>0&&drift.z>0);
  const left=turn(v,g,1,-1,touch);
  assert.ok(Math.abs(left.yaw+drift.yaw)<1e-10&&Math.abs(left.x+drift.x)<1e-10&&Math.abs(left.slip-drift.slip)<1e-10);
 }
});
test('strong oversteer can be caught by opposite steering and a lift',()=>{
 for(const g of grips)for(const v of speeds){
  const c=turn(v,g,1),before=c.rearGripFactor;
  for(let i=0;i<48;i++)stepCar(c,{...base,steer:-.45,throttle:0,handlingBalance:1},g,DT);
  assert.ok(c.w<0&&c.rearGripFactor>before+.25&&Number.isFinite(c.slip),'recover '+[g,v]);
 }
});
test('neutral drive preserves V38; zero steering, braking and flight do not depend on balance',()=>{
 for(const balance of [-1,1]){
  const a=start(0),b=start(0);
  for(let i=0;i<180;i++){const input={...base,steer:0,throttle:i<120?1:0,brake:i>=120?1:0,noReverse:true};stepCar(a,{...input,handlingBalance:balance},1);stepCar(b,input,1);}
  assert.deepEqual(a,b);
  const x={...start(14),air:true,w:.3},y={...x};
  for(let i=0;i<30;i++){stepCar(x,{...base,steer:.8,throttle:1,handlingBalance:balance},1);stepCar(y,{...base,steer:.8,throttle:1},1);}
  assert.deepEqual(x,y);
 }
 // Captured V38 controlled launch metrics (39 real fixed physics ticks).
 const c=turn(4,1,0);assert.ok(Math.abs(c.yaw-.8061)<.0001&&Math.abs(c.slip-.3099)<.0001&&Math.abs(c.rearGripFactor-.4249)<.0001);
});
test('actual race input uses balance only for the human, not the AI difficulty',()=>{
 const t=makeCircuitRoute(getCircuit('vineyard')),a=createRace(t,{count:1}),b=createRace(t,{count:1});
 for(const r of [a,b]){const c=r.cars[0],p=routePose(t,c.progress);c.vx=Math.sin(p.yaw)*4;c.vz=Math.cos(p.yaw)*4;}
 for(let i=0;i<39;i++){stepRace(a,{steer:.85,throttle:1,handlingBalance:-1},DT);stepRace(b,{steer:.85,throttle:1,handlingBalance:1},DT);}
 assert.ok(b.cars[0].slip>a.cars[0].slip+.2&&a.cars[0].rearGripFactor>b.cars[0].rearGripFactor+.4);
 const aiA=createRace(t,{count:5}),aiB=createRace(t,{count:5});
 for(let i=0;i<600;i++){stepRace(aiA,{handlingBalance:-1},DT,{autopilot:true});stepRace(aiB,{handlingBalance:1},DT,{autopilot:true});}
 assert.deepEqual(aiA.cars,aiB.cars);
});
test('menu exposes signed range separately and both touch/desktop input carry the saved value',()=>{
 const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),main=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.match(html,/id="handlingBalance" type="range" min="-100" max="100" step="5" value="0"/);
 assert.match(html,/id="steeringSensitivity" type="range" min="75" max="150"/);
 assert.match(main,/steeringSensitivity,handlingBalance\};/);assert.match(main,/return\{steer,steeringSensitivity,handlingBalance,throttle:/);
 assert.match(main,/localStorage\.getItem\(handlingKey\)/);assert.match(main,/localStorage\.setItem\(handlingKey,String\(handlingBalance\)\)/);
});
