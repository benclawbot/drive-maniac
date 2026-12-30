import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {CIRCUITS} from '../src/circuit-catalog.js';
import {createProceduralCircuitSky} from '../src/circuit-horizon.js';
import {WORLD_LIGHTS,BIOME_BOUNCE,WEATHER_ENVIRONMENT,MEADOW_SUN_YAW,applyWeatherEnvironment,loadWeatherEnvironments,weatherLightProfile,applyWorldLighting,roadLightingControl,leafTransmission,proceduralSkyTint} from '../src/cinematic-lighting.js';
const runtime=new URL('../assets/runtime/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('meadow-weather-v37.json',runtime)));
const sunDirection=new T.Vector3(-80,46,39).normalize();
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
function loadHDR(file){
 const b=fs.readFileSync(new URL(file,runtime)),v=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
 return {bytes:b,parsed:new RGBELoader().setDataType(T.FloatType).parse(v)};
}
function analysis(p){
 let max=-1,peak=0,sky=0,ground=0,nSky=0,nGround=0;
 for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++){
  const i=x+y*p.width,j=i*4,l=luma(...p.data.subarray(j,j+3));
  assert.ok(Number.isFinite(l)&&l>=0);
  const elev=(.5-(y+.5)/p.height)*Math.PI;
  if(Math.sin(elev)>.12){sky+=l;nSky++;}
  if(Math.sin(elev)<-.12){ground+=l;nGround++;}
  if(l>max){max=l;peak=i;}
 }
 const a=((peak%p.width+.5)/p.width-.5)*2*Math.PI,e=(.5-(Math.floor(peak/p.width)+.5)/p.height)*Math.PI;
 return {max,sky:sky/nSky,ground:ground/nGround,dir:new T.Vector3(Math.cos(e)*Math.cos(a),Math.sin(e),Math.cos(e)*Math.sin(a))};
}
test('all three weather maps decode in actual Three RGBELoader, remain compact and remove daytime solar hotspot',()=>{
 let bytes=0;
 const original=loadHDR(WEATHER_ENVIRONMENT.sun.file),base=analysis(original.parsed);
 assert.equal(createHash('sha256').update(original.bytes).digest('hex'),manifest.source_sha256);
 const corrected=base.dir.clone().applyAxisAngle(new T.Vector3(0,1,0),MEADOW_SUN_YAW);
 assert.ok(corrected.dot(sunDirection)>.995,'source sunny HDRI rotated toward fixed sunlight');
 for(const w of ['rain','snow','night']){
  const {bytes:b,parsed:p}=loadHDR(WEATHER_ENVIRONMENT[w].file);bytes+=b.length;
  assert.equal(p.width,512);assert.equal(p.height,256);
  assert.equal(createHash('sha256').update(b).digest('hex'),manifest.variants[w].sha256);
  const stats=analysis(p);
  assert.ok(stats.max<2&&stats.max<base.max*.001);
  assert.ok(Math.abs(stats.sky-manifest.variants[w].skyMean)<.002);
  if(w==='night'){assert.ok(stats.dir.dot(sunDirection)>.997,'moon disk aligned to light axis');assert.ok(stats.sky<.04);}
  else assert.ok(stats.sky>.20&&stats.sky<.40);
 }
 assert.ok(bytes<1_000_000);
});
test('weather environment loading parallelizes assets, weights progress monotonically and safely falls back for an optional missing variant',async()=>{
 const calls=[],reports=[],fakeLoader={async loadAsync(path,report){calls.push(path);report({loaded:1,total:2});await Promise.resolve();if(path.includes('rain'))throw Error('missing');return new T.Texture();}};
 const pending=loadWeatherEnvironments(fakeLoader,'/assets/',p=>reports.push(p));
 assert.equal(calls.length,4,'all file jobs start immediately');
 const maps=await pending;
 assert.equal(maps.rain,null);assert.equal(maps.sun.mapping,T.EquirectangularReflectionMapping);
 assert.equal(maps.night.mapping,T.EquirectangularReflectionMapping);
 assert.equal(reports.at(-1),1);assert.ok(reports.every((p,i)=>i===0||p>=reports[i-1]));
 const scene=new T.Scene();applyWeatherEnvironment(scene,'rain',maps,{biome:'vineyard',proceduralSky:true});
 assert.equal(scene.environment,maps.sun);assert.equal(scene.environmentIntensity,WEATHER_ENVIRONMENT.rain.legacy);assert.equal(scene.background,null);
});
test('same scene receives correct weather IBL/background and restores original sunny Cascade; weather maps are reused, not generated per transition',()=>{
 const maps=Object.fromEntries(Object.keys(WEATHER_ENVIRONMENT).map(k=>[k,new T.Texture()]));
 const scene=new T.Scene();
 for(const spec of CIRCUITS){
  const biome=spec.id==='cascade'?'cascade':spec.biome,proceduralSky=spec.id!=='cascade';
  for(const w of ['sun','rain','snow','night','sun']){
   const look=applyWeatherEnvironment(scene,w,maps,{biome,proceduralSky});
   assert.equal(scene.environment,maps[w]);assert.equal(scene.environmentIntensity,WEATHER_ENVIRONMENT[w].intensity);
   assert.equal(scene.background,proceduralSky?null:maps[w]);
   assert.equal(scene.environmentRotation.y,w==='sun'&&proceduralSky?MEADOW_SUN_YAW:0);
   assert.equal(scene.backgroundRotation.y,scene.environmentRotation.y);
   assert.equal(look.mapAvailable,true);
  }
 }
});
test('biome-specific bounced pigment is bounded, snow/night are weather-dominated, and no extra lights are created',()=>{
 const scene=new T.Scene(),ambient=new T.HemisphereLight();ambient.name='Ambient sky';scene.add(ambient);
 for(const w of Object.keys(WORLD_LIGHTS)){
  const base=WORLD_LIGHTS[w],colors=new Set();
  for(const biome of Object.keys(BIOME_BOUNCE)){
   const p=weatherLightProfile(w,biome);colors.add(p.ground);
   assert.equal(p.hemisphere,base.hemisphere);
   const orig=new T.Color(base.ground),newColor=new T.Color(p.ground);
   const delta=Math.max(Math.abs(orig.r-newColor.r),Math.abs(orig.g-newColor.g),Math.abs(orig.b-newColor.b));
   assert.ok(delta<(w==='night'?.09:w==='snow'?.13:.34),biome+' '+w+' '+delta);
   applyWorldLighting(scene,w,true,biome);
   assert.equal(scene.children.length,1);assert.equal(ambient.intensity,base.hemisphere);
   assert.equal(ambient.groundColor.getHex(),p.ground);assert.equal(roadLightingControl.value.x,0);
   applyWorldLighting(scene,w,false,biome);assert.equal(roadLightingControl.value.x,base.staticSun);
   assert.equal(leafTransmission.value,base.leaf);
  }
  assert.ok(colors.size>=7,'biomes retain materially different bounce pigments');
 }
 assert.deepEqual(weatherLightProfile('sun','cascade'),WORLD_LIGHTS.sun);
 for(const [biome,baked] of Object.entries(manifest.bouncePalette))assert.equal(BIOME_BOUNCE[biome].ground,baked.groundHex,'runtime bounce matches offline scanned-material palette');
});
test('procedural sky has biome tint but fixed horizon weather color and matching moon/sun axis',()=>{
 const a=new T.Scene(),b=new T.Scene(),x=createProceduralCircuitSky(a,'sun','canyon'),y=createProceduralCircuitSky(b,'sun','island');
 const u=x.sky.material.uniforms,v=y.sky.material.uniforms;
 assert.notEqual(u.dmSkyTop.value.getHex(),v.dmSkyTop.value.getHex());
 assert.equal(u.dmSkyHorizon.value.getHex(),v.dmSkyHorizon.value.getHex());
 x.setWeather('night');assert.equal(u.dmSkyNight.value,1);
 assert.match(x.sky.material.fragmentShader,/moonDir=S;/);
 assert.equal(proceduralSkyTint(0x3f91d3,'sun','cascade'),0x3f91d3);
});
