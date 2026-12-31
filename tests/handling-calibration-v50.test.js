import test from 'node:test';
import assert from 'node:assert/strict';
import {loadHandlingCalibration,saveHandlingCalibration,normalizeCalibration,getVibrationStrength,calibratedStick,calibratedCurve,mountHandlingCalibration,VIBRATION_STRENGTH_KEY,STEERING_DEAD_ZONE_DEFAULT,STEERING_RESPONSE_DEFAULT} from '../src/handling-calibration.js';
import {conventionalSteer,directionalInput} from '../src/mobile-controls.js';
import {carState} from '../src/physics.js';
const makeStorage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
const defaults={deadZone:.15,response:1.45,vibrationStrength:1};
test('calibration preserves all prior desktop input and keyboard fallback at defaults',()=>{
 for(let i=-1000;i<=1000;i++){
  const raw=i/1000;
  for(const key of [-1,0,1]){
   const old=Math.abs(raw)>.15?raw:key,next=calibratedStick(raw,STEERING_DEAD_ZONE_DEFAULT)||key;
   assert.equal(next,old);
   assert.equal(calibratedCurve(next,STEERING_RESPONSE_DEFAULT),conventionalSteer(old));
  }
 }
});
test('calibration exactly preserves touch directional response at defaults',()=>{
 for(const speed of [0,4,19])for(const grip of [1,.6])for(const limit of [Infinity,18])for(let x=-5;x<=5;x++)for(let y=-5;y<=5;y++){
  const c=carState(0,0,.7);c.vz=speed;
  const vector={x:x/5,y:y/5};
  assert.deepEqual(directionalInput(vector,c,.43,1.02,grip,limit,defaults),directionalInput(vector,c,.43,1.02,grip,limit));
 }
});
test('configured dead zone removes stick drift with continuous remaining travel and unchanged full lock',()=>{
 for(const d of [0,.02,.10,.20,.30]){
  assert.equal(calibratedStick(d,d),0);assert.equal(calibratedStick(-d,d),0);
  assert.ok(calibratedStick(d+1e-6,d)<1e-5);
  assert.equal(calibratedStick(1,d),1);assert.equal(calibratedStick(-1,d),-1);
  for(let n=0;n<100;n++){assert.ok(calibratedStick((n+1)/100,d)>=calibratedStick(n/100,d));}
 }
 assert.ok(calibratedStick(.25,.1)>calibratedStick(.25,.2));
});
test('response curve adjusts intermediate steering, preserves neutral and both full-lock directions',()=>{
 for(const exponent of [.65,1,1.45,2.75]){
  assert.equal(Math.abs(calibratedCurve(0,exponent)),0);
  assert.equal(calibratedCurve(1,exponent),-1);assert.equal(calibratedCurve(-1,exponent),1);
  for(let n=0;n<100;n++) assert.ok(Math.abs(calibratedCurve((n+1)/100,exponent))>=Math.abs(calibratedCurve(n/100,exponent)));
 }
 assert.ok(Math.abs(calibratedCurve(.5,.65))>Math.abs(calibratedCurve(.5,2.75)));
 const c=carState(0,0,0),v={x:.09,y:.77};c.vz=3;
 const responsive=directionalInput(v,c,0,Math.PI/2,1,Infinity,{...defaults,response:.65});
 const fine=directionalInput(v,c,0,Math.PI/2,1,Infinity,{...defaults,response:2.75});
 assert.ok(Math.abs(responsive.steer)>Math.abs(fine.steer));assert.equal(responsive.throttle,fine.throttle);
});
test('calibration settings round trip including zero vibration, invalid storage and legacy defaults',()=>{
 const storage=makeStorage();assert.deepEqual(loadHandlingCalibration(storage),defaults);assert.equal(getVibrationStrength(storage),1);
 const custom={deadZone:0,response:2.5,vibrationStrength:0};
 assert.deepEqual(saveHandlingCalibration(storage,custom),custom);assert.deepEqual(loadHandlingCalibration(storage),custom);assert.equal(storage.getItem(VIBRATION_STRENGTH_KEY),'0');assert.equal(getVibrationStrength(storage),0);
 assert.deepEqual(normalizeCalibration({deadZone:Infinity,response:NaN,vibrationStrength:undefined}),defaults);
 assert.deepEqual(normalizeCalibration({deadZone:1,response:-1,vibrationStrength:4}),{deadZone:.30,response:.65,vibrationStrength:1});
 const unavailable={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.deepEqual(loadHandlingCalibration(unavailable),defaults);assert.deepEqual(saveHandlingCalibration(unavailable,custom),custom);
});
test('folded calibration sliders write settings and notify vibration runtime, meter reflects actual response',()=>{
 const elements=new Map(),events=[],changes=[],storage=makeStorage();
 const element=id=>{if(!elements.has(id))elements.set(id,{id,value:'',textContent:'',open:true,events:{},addEventListener(n,f){this.events[n]=f},setAttribute(){},closest(){return null;}});return elements.get(id)};
 const windowTarget={CustomEvent:class {constructor(type,{detail}){Object.assign(this,{type,detail})}},dispatchEvent:e=>events.push(e)};
 const ui=mountHandlingCalibration({getElementById:element,defaultView:windowTarget},{storage,onChange:s=>changes.push(s)});
 assert.equal(element('vibrationStrength').value,'100');
 element('vibrationStrength').value='35';element('vibrationStrength').events.input();
 assert.equal(getVibrationStrength(storage),.35);assert.deepEqual(events[0].detail,{strength:.35});
 element('steeringDeadZone').value='23';element('steeringDeadZone').events.input();
 element('steeringResponse').value='70';element('steeringResponse').events.input();
 assert.deepEqual(ui.value,{deadZone:.23,response:.7,vibrationStrength:.35});
 ui.tick({axes:[.5]},1000);assert.equal(element('calibrationRaw').value,.5);
 assert.ok(element('calibrationOutput').value>0&&element('calibrationOutput').value<.5);
 assert.match(element('calibrationStatus').textContent,/Stick 50%/);
 ui.tick(null,1200);assert.match(element('calibrationStatus').textContent,/Connect/);
 element('resetHandlingCalibration').events.click();
 assert.deepEqual(ui.value,defaults);assert.deepEqual(loadHandlingCalibration(storage),defaults);
 assert.deepEqual(events.at(-1).detail,{strength:1});assert.equal(changes.length,4);
});
