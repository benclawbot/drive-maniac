import test from 'node:test';import assert from 'node:assert/strict';import {windOffset,flowOffset,makeNatureMotion,bakeWindWeights,installVertexWind,windShadow,windQuality,windStrength,windTime} from '../src/nature-motion.js';import * as T from 'three';
test('Wind anchors roots, bends crowns, changes phase by spatial position and time',()=>{assert.deepEqual(windOffset(0,2,3,2).map(x=>x+0),[0,0]);const a=windOffset(1,2,3,1),b=windOffset(1,2,3,2),c=windOffset(1,20,3,1);assert.notDeepEqual(a,b);assert.notDeepEqual(a,c);assert.ok(Math.hypot(...a)<.06);});
test('Flow offset wraps and time uniform updates without regenerating textures',()=>{const m=makeNatureMotion(),t=new T.Texture();m.flow(t,.5);m.update(1);assert.equal(t.offset.y,.5);m.update(3);assert.equal(t.offset.y,.5);assert.equal(m.time.value,3);assert.equal(flowOffset(-.5,.5),.75);});
test('Instanced wind shader injects shared time and transforms instance world roots',()=>{const m=makeNatureMotion(),mat=new T.MeshStandardMaterial();m.wind(mat);const s={uniforms:{},vertexShader:'#include <begin_vertex>'};mat.onBeforeCompile(s,{});assert.equal(s.uniforms.natureTime,m.time);assert.match(s.vertexShader,/instanceMatrix/);assert.match(s.vertexShader,/transformed.x \+= dot\(dmWindWorldOffset/);});

test('V10 waterfall tile has non-periodic-looking variation but wraps exactly at each UV seam',async()=>{
 const {tileNoise,waterfallTexel}=await import('../src/nature-motion.js');
 for(const [u,v] of [[.14,.23],[.51,.87],[.95,.02]]){
  assert.ok(Math.abs(tileNoise(u,v,89,9)-tileNoise(u+1,v-1,89,9))<1e-10);
  assert.deepEqual(waterfallTexel(u,v),waterfallTexel(u+1,v-1));
 }
 const texels=Array.from({length:100},(_,i)=>waterfallTexel(i*.61,i*.72));
 assert.ok(new Set(texels.map(x=>x.join(','))).size>60);
 assert.ok(texels.every(x=>x.every(c=>c>=0&&c<=255)));
});
test('water normal spectrum is normalized and periodic on both axes',async()=>{
 const {waterNormalSample}=await import('../src/nature-motion.js');
 const a=waterNormalSample(.12,.89,4.7),b=waterNormalSample(1.12,-.11,4.7);
 assert.ok(Math.abs(Math.hypot(...a)-1)<1e-10);assert.ok(a[2]>0);
 assert.ok(a.every((x,i)=>Math.abs(x-b[i])<1e-10));
 assert.ok(waterNormalSample(.19,.24,4.7).some((x,i)=>Math.abs(x-a[i])>.01));
});

test('Wind weather and quality are mutable uniforms, not material recompilation',()=>{const motion=makeNatureMotion(),m=new T.MeshStandardMaterial();motion.wind(m);const sh={uniforms:{},vertexShader:'#include <begin_vertex>'};m.onBeforeCompile(sh,{});const version=m.version;motion.setWeather('rain');motion.setQuality('low');assert.equal(sh.uniforms.dmWindStrength,windStrength);assert.equal(windStrength.value,1.65);assert.equal(sh.uniforms.dmWindQuality,windQuality);assert.equal(windQuality.value,.24);assert.equal(m.version,version);motion.setQuality('high');motion.setWeather('sun');});
test('Composite plant and flag attachments baked to immutable zero weight; shadows use same wind',()=>{const g=new T.PlaneGeometry(1,1,6,5);bakeWindWeights(g,(x,y)=>.5-y);const w=g.attributes.dmWindWeight;for(let i=0;i<w.count;i++){if(g.attributes.position.getY(i)===.5)assert.equal(w.getX(i),0);if(g.attributes.position.getY(i)===-.5)assert.equal(w.getX(i),1);}const opts={gain:.24,weighted:true,cloth:true},m=installVertexWind(new T.MeshStandardMaterial(),opts),mesh=new T.InstancedMesh(g,m,2);mesh.castShadow=true;windShadow(mesh,opts);const src=()=>({uniforms:{},vertexShader:'#include <begin_vertex>'}),a=src(),b=src();m.onBeforeCompile(a,{});mesh.customDepthMaterial.onBeforeCompile(b,{});assert.equal(a.vertexShader,b.vertexShader);assert.equal(a.uniforms.natureTime,windTime);assert.match(a.vertexShader,/attribute float dmWindWeight/);assert.deepEqual(windOffset(1,20,15,3,.04,1,0),[0,0]);});

test('Vine foliage flexes, but the trellis and wires have exact zero weight',async()=>{const {vineRowGeometry}=await import('../src/roadside-corridor.js');for(const high of [true,false]){const g=vineRowGeometry(high),uv=g.attributes.uv;bakeWindWeights(g,(_x,_y,_z,i)=>uv.getX(i)>=0?1:0);const w=g.attributes.dmWindWeight;let flexible=0,fixed=0;for(let i=0;i<w.count;i++){if(uv.getX(i)<0){assert.equal(w.getX(i),0);fixed++;}else{assert.equal(w.getX(i),1);flexible++;}}assert.ok(flexible>=20&&fixed>=16);}});
