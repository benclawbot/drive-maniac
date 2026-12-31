import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCarWeatherBinding,createVehicleWeatherPool,tuneCarFinish} from '../src/car-finish.js';
import {createGarageLiveryController} from '../src/garage-livery.js';
const run=(p,cars,weather,seconds,dirt=0)=>{for(let i=0;i<seconds*20;i++)p.update(cars,weather,.05,()=>dirt);};
test('snow accumulates on parked cars, sheds rapidly with speed and heat, melts to retained moisture',()=>{
 const p=createVehicleWeatherPool(),cars=[{id:0,vx:0,vz:0},{id:1,vx:0,vz:24}];
 run(p,cars,'snow',18);
 assert.ok(p.values[1]>.8);assert.ok(p.values[9]<p.values[1]*.40);assert.ok(p.values[11]>.75);
 const before=p.values[1];run(p,cars,'sun',10);assert.ok(p.values[1]<before);assert.ok(p.values[0]>.015);
});
test('rain remains after stopping and weather clears; flow follows speed, sideways slip and reverse',()=>{
 const p=createVehicleWeatherPool(),car={id:0,vx:0,vz:20,yaw:0,w:0};run(p,[car],'rain',5);
 assert.ok(p.values[0]>.85&&p.values[5]<-.80);
 car.vz=-15;car.vx=12;car.w=1.0;run(p,[car],'sun',1);
 assert.ok(p.values[0]>.7&&p.values[5]>.5&&p.values[4]<-.6);
 car.vz=0;car.vx=0;car.w=0;run(p,[car],'sun',3);
 assert.ok(Math.abs(p.values[4])<.01&&Math.abs(p.values[5])<.01&&p.values[0]>.55);
});
test('dirt arises from contact plus speed only, dries gradually, never affects another car',()=>{
 const p=createVehicleWeatherPool(),cars=[{id:0,vx:10,vz:0},{id:1,vx:10,vz:0,air:true},{id:2,vx:0,vz:0}];
 run(p,cars,'rain',8,1);assert.ok(p.values[2]>.45);assert.equal(p.values[10],0);assert.equal(p.values[18],0);
 run(p,cars,'sun',2,0);assert.ok(p.values[2]>.4);
});
test('same physical state survives instanced batch reordering, LOD swaps, separate replay pool and pause',()=>{
 const p=createVehicleWeatherPool(),other=createVehicleWeatherPool(),cars=[{id:0},{id:1,vz:20}];run(p,cars,'snow',8);
 const b=createCarWeatherBinding(10),single=createCarWeatherBinding(1);
 b.setCars([cars[1],cars[0]],p);single.setCar(0,cars[0],p);
 assert.equal(b.uniforms.dmWeatherA.value[1],p.values[9]);assert.equal(b.uniforms.dmWeatherA.value[5],p.values[1]);
 assert.equal(single.uniforms.dmWeatherA.value[1],p.values[1]);
 const snapshot=p.values.slice();p.update(cars,'sun',0);run(other,cars,'rain',1);assert.deepEqual(p.values,snapshot);
 b.setCars([cars[0]],p);assert.equal(b.uniforms.dmWeatherA.value[5],0);assert.equal(b.uniforms.dmWeatherA.value[1],snapshot[1]);
});
test('mask computed on authored pixels before applying livery; no additional texture on protected atlas',()=>{
 const m=new T.MeshPhysicalMaterial({name:'source atlas'}),old=m.color.getHex();
 tuneCarFinish(m,{weatherOnly:true,maskedWeather:true,weatherBinding:createCarWeatherBinding(),preserveOriginal:true});
 createGarageLiveryController().bindMaterial(m,{geometry:new T.BoxGeometry(),paintMask:new T.Texture()});
 const s={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
 m.onBeforeCompile(s);
 assert.equal(m.color.getHex(),old);assert.ok(s.fragmentShader.includes('float dmSurfaceAllowed=dmGAtlasPaint'));
 assert.ok(s.fragmentShader.indexOf('float dmSurfaceAllowed=')< s.fragmentShader.indexOf('diffuseColor.rgb=mix(diffuseColor.rgb,dmGNumber'));
 assert.equal(s.uniforms.bloodLacquer,undefined);
});
import {ReplayRecorder} from '../src/replay.js';
test('packed replay weather restores retained state on arbitrary seek including wrapped droplet phase',()=>{
 const r=new ReplayRecorder({sampleRate:20,maxSeconds:1});
 const wet=new Float32Array([.8,.2,.1,.4,-.75,.62,6.20,.42]);
 const race={time:0,cars:[{id:0,x:0,z:0}],playerIndex:0,events:[]};
 r.record(race,{carWeather:wet,force:true,weather:'rain'});
 race.time=.1;wet[0]=.6;wet[6]=.08;r.record(race,{carWeather:wet,force:true,weather:'sun'});
 const first=r.sample(0),mid=r.sample(.05),last=r.sample(.1);
 assert.ok(Math.abs(first.carWeather[0]-.8)<.004);
 assert.ok(Math.abs(first.carWeather[4]+.75)<.009);
 assert.ok(Math.abs(last.carWeather[0]-.6)<.004);
 assert.ok(Math.min(mid.carWeather[6],Math.PI*2-mid.carWeather[6])<.1);
 first.carWeather[0]=0;assert.ok(r.sample(0).carWeather[0]>.79);
});
