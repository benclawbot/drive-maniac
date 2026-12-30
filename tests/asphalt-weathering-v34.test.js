import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {planCircuitSurfaces} from '../src/circuit-surfaces.js';
import {ASPHALT_WEAR_GLSL,tuneRoadSurface} from '../src/road-surface.js';

const tex=new T.Texture(),wear=new T.Texture();
const shade=m=>{
 const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 m.onBeforeCompile(s);return s;
};
for(const spec of CIRCUITS.slice(1))test(spec.name+' applies new asphalt weathering without changing non-asphalt surfaces',()=>{
 const scene=new T.Scene(),track=makeCircuitRoute(spec);track.surfaceSectors=planCircuitSurfaces(track,spec);
 const world=createCircuitWorld(scene,track,spec,{scan:{map:tex,normalMap:tex,roughnessMap:tex},landTextures:{grass:tex,rock:tex,sand:tex},roadProbe:{field:tex,detail:tex,wear},mobile:true});
 const roads=[];scene.traverse(o=>{if(o.isMesh&&/Complete drivable closed course|Elevated crossing road deck/.test(o.name))roads.push(o);});
 assert.ok(roads.length>0);
 for(const road of roads){
  const s=shade(road.material);
  if(spec.gravel){assert.doesNotMatch(s.fragmentShader,/rdWeatherUV|roadWear/);continue;}
  assert.equal(s.uniforms.roadWear.value,wear);
  assert.equal(s.fragmentShader.split('texture2D(roadWear,').length-1,1,'one new sample');
  assert.ok(s.fragmentShader.includes(ASPHALT_WEAR_GLSL));
  assert.match(s.fragmentShader,/mix\(rdDryPaint,rdSnowColour,rdSnow\)/);
  assert.match(s.fragmentShader,/roughnessFactor=mix\(rdDryRough,.255,rdFilm\)/);
  if(track.surfaceSectors?.length)assert.match(s.fragmentShader,/mix\(diffuseColor.rgb,mix\(dmEarth,dmEarthSnow,rdSnow\),dmDirtBlend\)/);
 }
 assert.ok(world.road.geometry.attributes.position.count===track.n*5);
});
test('fallback leaves the old road color and roughness unchanged without wear atlas',()=>{
 const track=makeCircuitRoute(CIRCUITS.find(x=>x.id==='zen'));
 const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([track.samples[0].x,track.samples[0].y,track.samples[0].z],3));
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial());tuneRoadSurface(mesh,track,{field:tex});
 const s=shade(mesh.material);assert.equal(s.uniforms.roadWear,undefined);assert.doesNotMatch(s.fragmentShader,/rdWeatherUV|texture2D\(roadWear/);
 assert.match(s.fragmentShader,/rdWear=vec4\(.5,.502,0.,.5\)/);
});
test('baked texture is a compact packed 1024px RGB map',()=>{
 const b=fs.readFileSync(new URL('../assets/pbr/asphalt-weathering-v34.jpg',import.meta.url));
 assert.equal(b.readUInt16BE(0),0xffd8);const sof=b.indexOf(Buffer.from([0xff,0xc0]));assert.ok(sof>=0);assert.equal(b.readUInt16BE(sof+5),1024);assert.equal(b.readUInt16BE(sof+7),1024);assert.equal(b[sof+9],3);assert.ok(b.length<500_000);
});
