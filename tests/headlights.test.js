import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {headlightPose,createHeadlights,HEADLIGHT_CONFIG} from '../src/headlights.js';
import {createSeasonResponse} from '../src/weather-detail.js';
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('moving low beams originate at the GT3 front and follow its actual yaw',()=>{
 const a=headlightPose({x:3,y:7,z:5,yaw:0});
 near(a.position.x,3);near(a.position.z,5+HEADLIGHT_CONFIG.mountZ);
 assert.ok(a.target.z>a.position.z+10&&a.target.y<a.position.y);
 const b=headlightPose({x:3,y:7,z:5,yaw:Math.PI/2});
 assert.ok(b.position.x>4.5&&b.target.x>b.position.x+10);near(b.position.z,5);
});
test('low beam follows sprung pitch and elevation, not the camera or velocity direction',()=>{
 const c={x:5,y:19,z:4,yaw:0,grade:.2,pitch:.03,bank:.08,roll:.02};
 const a=headlightPose(c);assert.ok(a.position.y>19.6&&a.target.y>a.position.y);
 const lower=headlightPose({...c,y:7});near(a.position.y-lower.position.y,12);near(a.target.y-lower.target.y,12);
 const side=headlightPose({...c,vx:32,vz:0});near(side.target.z,a.target.z);
});
test('paired shadowless headlights on normal grid, bounded maximum grid, zero daylight lights',()=>{
 const scene=new T.Scene(),system=createHeadlights(scene,10);
 const cars=Array.from({length:5},(_,i)=>({x:i*3,y:7,z:2,yaw:.15*i}));
 system.update(cars);assert.equal(system.activeCount,0);
 system.setNight(true,cars);assert.equal(system.activeCount,10);
 assert.ok(system.beams.slice(0,10).every(l=>l.isSpotLight&&!l.castShadow&&l.intensity>500&&l.distance>=20));
 const old=system.beams[0].position.clone();cars[0].x+=2;system.update(cars);near(system.beams[0].position.x-old.x,2);
 system.setEconomy(true);system.update(cars);assert.equal(system.activeCount,6);system.setEconomy(false);system.update(cars.slice(0,1));assert.equal(system.activeCount,2);
 system.update(Array.from({length:10},(_,i)=>({x:i,y:7,z:2,yaw:0})));assert.equal(system.activeCount,12);
 system.setNight(false,cars);assert.equal(system.activeCount,0);assert.ok(system.beams.every(l=>!l.visible));
});
test('night hemisphere fill is dimmed and daylight returns exactly',()=>{
 const scene=new T.Scene(),hemi=new T.HemisphereLight(0xb7d7ff,0x3f4a30,.79);scene.add(hemi);
 const response=createSeasonResponse(scene);const day=hemi.intensity;response.setWeather('night');
 assert.ok(hemi.intensity<day*.25);response.setWeather('sun');near(hemi.intensity,day);assert.equal(hemi.color.getHex(),0xb7d7ff);
});
