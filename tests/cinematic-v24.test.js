import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {WORLD_LIGHTS,applyWorldLighting,roadLightingControl,roadLightFactors,roadContactAmount,leafTransmission} from '../src/cinematic-lighting.js';
import {coverageScale,leafMaterial} from '../src/foliage.js';
import {GRADES} from '../src/post-fx.js';
test('static road sunlight replaces missing real shadows only, with night headlamps preserved',()=>{
 const scene=new T.Scene(),sky=new T.HemisphereLight();sky.name='Ambient sky';scene.add(sky);
 for(const weather of Object.keys(WORLD_LIGHTS)){applyWorldLighting(scene,weather,true);assert.equal(roadLightingControl.value.x,0);assert.equal(sky.intensity,WORLD_LIGHTS[weather].hemisphere);}
 applyWorldLighting(scene,'sun',false);assert.equal(roadLightingControl.value.x,.92);
 applyWorldLighting(scene,'night',false);assert.equal(roadLightingControl.value.x,0);assert.equal(leafTransmission.value,0);assert.ok(sky.intensity<.25);
});
test('baked ambient contact and static sun preserve unobstructed road and never double darken direct',()=>{
 assert.deepEqual(roadLightFactors(1,1,0,.92,.88),[1,1,1]);
 const a=roadLightFactors(.3,.2,1,0,.88),b=roadLightFactors(.3,.2,1,.92,.88);
 assert.equal(a[1],1);assert.ok(b[1]<.3);assert.equal(a[0],b[0]);assert.ok(a[2]>a[0]);assert.equal(roadContactAmount(0,4),0);assert.equal(roadContactAmount(4,4),1);
 const png=fs.readFileSync(new URL('../assets/pbr/road-lightfield-v24.png',import.meta.url));
 assert.equal(png.readUInt32BE(16),1024);assert.equal(png.readUInt32BE(20),32);assert.ok(png.length<6000);
});
test('leaf coverage correction is bounded and driven by actual alpha histogram',()=>{
 const h=new Uint32Array(256);h[0]=60;h[51]=20;h[121]=20;
 const k=coverageScale(h,.40);assert.ok(k>1.4&&k<1.5);assert.equal(coverageScale(h,0),1);assert.equal(coverageScale(h,1),1);
 const m=new T.MeshStandardMaterial();leafMaterial(m,new T.Texture());assert.equal(m.emissiveIntensity,0);assert.equal(m.alphaTest,.29);
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <emissivemap_fragment>\n#include <color_fragment>\n#include <normal_fragment_begin>'};m.onBeforeCompile(shader);assert.equal(shader.uniforms.dmLeafTransmission,leafTransmission);assert.match(shader.fragmentShader,/directionalLights\[0\].direction/);assert.match(shader.fragmentShader,/totalEmissiveRadiance=vec3\(0\.\)/);
});
test('cinematic grading preserves vivid color but reduces peripheral effects and removes grain',()=>{
 assert.ok(GRADES.sun.saturation>1);for(const g of Object.values(GRADES))assert.ok(g.vignette<=.14);
 const s=fs.readFileSync(new URL('../src/post-fx.js',import.meta.url),'utf8');assert.match(s,/smoothstep\(\.50,1\.,r\)/);assert.doesNotMatch(s,/fract\(sin\(dot\(gl_FragCoord/);assert.doesNotMatch(s,/c\.r=mix/);
});
