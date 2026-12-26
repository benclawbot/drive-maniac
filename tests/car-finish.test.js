import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {tuneCarFinish,setVehicleWeather,vehicleWeather} from '../src/car-finish.js';
test('original paint receives a proper clearcoat, weather changes roughness instead of changing livery',()=>{
 const m=new T.MeshPhysicalMaterial();m.name='Runtime Scarlet / clearcoated race livery';
 assert.equal(tuneCarFinish(m),true);
 const old=m.color.getHex();assert.ok(m.metalness<.25&&m.clearcoat>.8);
 setVehicleWeather('rain');assert.equal(vehicleWeather.value,1);assert.equal(m.color.getHex(),old);assert.ok(m.clearcoatRoughness<.07);
 setVehicleWeather('snow');assert.equal(vehicleWeather.value,2);assert.ok(m.roughness>.26);
 setVehicleWeather('sun');assert.equal(vehicleWeather.value,0);
});
test('lamps retain material while switching to subtle night and rain emissions',()=>{
 const m=new T.MeshPhysicalMaterial();m.name='Runtime Restored clear light lens';
 assert.equal(tuneCarFinish(m),false);setVehicleWeather('sun');const day=m.emissiveIntensity;
 setVehicleWeather('night');assert.ok(m.emissiveIntensity>day);setVehicleWeather('sun');assert.equal(m.emissiveIntensity,day);
});
