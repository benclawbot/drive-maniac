import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {createCircuitHorizon} from '../src/circuit-horizon.js';
import {OCEAN_LOOKS,bakeCircuitBathymetry,createCircuitWaterMaterial,CIRCUIT_WATER_VERTEX_GLSL,CIRCUIT_WATER_COLOR_GLSL} from '../src/ocean-material.js';
import {addAtmosphere} from '../src/atmosphere.js';
const wet=new Set(['island','docks','rainforest','zen','autumn']);
const spec=CIRCUITS.find(s=>s.biome==='island');
const patch=m=>{const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);return s;};
const fixtures=CIRCUITS.filter(s=>wet.has(s.biome)).map(spec=>{
 const track=makeCircuitRoute(spec),scene=new T.Scene(),world=createCircuitWorld(scene,track,spec,{mobile:true}),water=scene.getObjectByName(spec.biome+' animated water');
 return {spec,track,scene,world,water};
});
test('actual five circuit local static bathymetry encodes terrain depth and both signed shoreline sides',()=>{
 for(const {spec,world,water} of fixtures){
  const ground=terrainHeightSampler(world.terrain),s=patch(water.material),depth=s.uniforms.dmCircuitBed.value.image.data,N=s.uniforms.dmCircuitBedResolution.value,min=s.uniforms.dmCircuitBedMin.value,extent=s.uniforms.dmCircuitBedSize.value;
  let dry=0,wet=0,band=0,normals=0;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const n=(j*N+i)*4,x=min.x+extent.x*i/(N-1),z=min.y+extent.y*j/(N-1),d=water.position.y-ground(x,z),actual=depth[n]/255*8,signed=(depth[n+1]/255-.5)*32;
   assert.ok(Math.abs(actual-T.MathUtils.clamp(d,0,8))<8/255+.00001);
   if(d<-.12){assert.ok(signed<=.07);dry++;}
   if(d>.12){assert.ok(signed>=-.07);wet++;}
   if(d>0&&signed<3.0){band++;normals+=Math.abs(Math.hypot(depth[n+2]/255*2-1,depth[n+3]/255*2-1)-1)<.025;}
  }
  assert.ok(dry>100&&wet>100&&band>25,spec.id);assert.ok(normals/band>.85,spec.id);
  console.log(spec.id,'actual shore pixels',{dry,wet,band,normals,atlasBytes:depth.length});
 }
});
function exactNear(track,x,z){let d2=Infinity;for(let i=0;i<track.n;i++){const a=track.samples[i],b=track.samples[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);d2=Math.min(d2,(x-a.x-t*dx)**2+(z-a.z-t*dz)**2);}return Math.sqrt(d2);}
test('actual original water level/footprint preserved, every road-facing triangle has stationary wave corners',()=>{
 for(const {spec,track,world,water} of fixtures){
  const g=water.geometry,p=g.attributes.position,m=g.attributes.color,originalY=Math.min(-.45,...track.samples.map(s=>s.y-Math.abs(s.bank)*track.width*.5-.14));assert.equal(water.position.y,originalY);
  g.computeBoundingBox();const b=g.boundingBox,marine=spec.biome==='island'||spec.biome==='docks';
  assert.ok(Math.abs(b.min.x+(marine?215:world.bounds.rx*1.65*.5))<.001);
  assert.ok(Math.abs(b.min.z+(marine?215:world.bounds.rz*1.65*.5))<.001);
  let safe=0,active=0;const guard=track.width*.5+1.75+Math.hypot((b.max.x-b.min.x)/g.parameters.widthSegments,(b.max.z-b.min.z)/g.parameters.heightSegments);
  for(let i=0;i<p.count;i++){const d=exactNear(track,p.getX(i)+water.position.x,p.getZ(i)+water.position.z);if(d<guard){assert.ok(m.getX(i)<1e-6,spec.id+' wave cannot enter road incl interpolation');safe++;}if(m.getX(i)>.001)active++;}
  assert.ok(safe>20&&active>5);assert.ok(g.index.count/3<16000);console.log(spec.id,'wave geometry',g.index.count/3,'tris, safe vertices',safe,'active vertices',active);
 }
});
test('actual local water still shares the existing spectral atlas and no additional pass, continuous ocean apron, weather and fog',()=>{
 for(const {spec,world,water,scene,track} of fixtures){
  const s=patch(water.material);assert.equal(water.material.ior,1.333);assert.equal(water.material.transparent,true);assert.equal(water.material.depthWrite,false);
  assert.equal(s.uniforms.oceanFFT.value.image.depth,128);assert.ok(s.uniforms.oceanFFT.value===patch(fixtures[0].water.material).uniforms.oceanFFT.value);
  assert.match(s.vertexShader,/dmWaveSafe/);assert.match(s.fragmentShader,/dmCaustic/);assert.match(s.fragmentShader,/dmBreaker/);assert.match(s.fragmentShader,/if\(fineFade>.001\)ripples=oceanFrame/);
  let prev=s.uniforms.oceanShallow.value.clone();world.setWeather('rain');assert.notDeepEqual(s.uniforms.oceanShallow.value.toArray(),prev.toArray());assert.equal(s.uniforms.oceanWaveStrength.value,OCEAN_LOOKS.rain.waves);world.setWeather('night');assert.ok(s.uniforms.oceanStrength.value<OCEAN_LOOKS.night.strength);
  const h=createCircuitHorizon(scene,track,spec,{terrain:world.terrain,bounds:world.bounds,mobile:true});addAtmosphere(scene);
  const ocean=scene.getObjectByName('Continuous distant ocean extension');if(['island','docks'].includes(spec.biome)){assert.ok(ocean);assert.equal(ocean.material,water.material);}
  assert.match(patch(water.material).fragmentShader,/dmAirAmount/);
 }
});
