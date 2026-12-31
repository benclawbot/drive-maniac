import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {LOCAL_REFLECTION_FIELDS} from '../src/local-reflection-fields.js';
import {bindLocalReflection,reflectionField,reflectionWeather,sampleReflection,syncLocalReflection,LOCAL_REFLECTION_GLSL} from '../src/local-reflections.js';
const routeFor=s=>s.id==='cascade'?Object.assign(prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url)))),{id:'cascade'}):makeCircuitRoute(s);
test('all ten circuits have actual geometry-derived probe fields with spatial variation',()=>{
 assert.equal(Object.keys(LOCAL_REFLECTION_FIELDS).length,10);
 const hashes=new Set();
 for(const s of CIRCUITS){const t=routeFor(s),f=reflectionField(t);assert.ok(f,s.id);assert.ok(f.objects>100);assert.equal(f.data.length,f.count*24);assert.ok(f.count>=32);assert.ok(new Set(f.data).size>20);assert.ok(f.data.some((x,i)=>i%4===3&&x===0));assert.ok(f.data.some((x,i)=>i%4===3&&x>180));hashes.add(f.key);}
 assert.equal(hashes.size,10);
});
test('field interpolation wraps seamlessly and custom/changed routes fallback',()=>{
 const t=routeFor(CIRCUITS[1]),f=reflectionField(t),a=new Float32Array(24),b=new Float32Array(24);
 sampleReflection(f,-.0001,t.n,a);sampleReflection(f,t.n-.0001,t.n,b);assert.deepEqual(a,b);
 sampleReflection(f,0,t.n,a);sampleReflection(f,t.n,b.length&&t.n,b);assert.deepEqual(a,b);
 sampleReflection(f,t.n*.31,t.n,b);assert.notDeepEqual(a,b);
 assert.equal(reflectionField({...t,id:'custom-my-track'}),null);
 const changed={...t,samples:t.samples.map((s,i)=>i===0?{...s,x:s.x+1}:s)};assert.equal(reflectionField(changed),null);
 sampleReflection(null,0,t.n,a);assert.ok(a.every(x=>x===0));
});
test('shader composition preserves existing decorators, key, no extra sampler and actual instance payload',()=>{
 const m=new T.MeshPhysicalMaterial();m.customProgramCacheKey=()=>'car-weather-and-livery';m.onBeforeCompile=s=>{s.uniforms.old={value:1};s.fragmentShader+='\n// old hook retained';};
 bindLocalReflection(m);bindLocalReflection(m);
 assert.equal(m.customProgramCacheKey(),'car-weather-and-livery|dm-local-probe-v60');
 const s={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};m.onBeforeCompile(s);
 assert.equal(s.uniforms.old.value,1);assert.match(s.fragmentShader,/old hook retained/);assert.match(s.vertexShader,/dmProbeSlot=gl_InstanceID/);assert.match(s.fragmentShader,/return dmLocalReflection/);assert.doesNotMatch(LOCAL_REFLECTION_GLSL,/sampler/);
 const t=routeFor(CIRCUITS[2]);syncLocalReflection([{batch:{material:m}}],[{progress:0},{progress:t.n*.4}],t,'night');
 const d=s.uniforms.dmProbeLobes.value;assert.ok(d.slice(0,24).some(x=>x>0));assert.ok(d.slice(24,48).some(x=>x>0));assert.notDeepEqual(d.slice(0,24),d.slice(24,48));assert.ok(d.slice(48).every(x=>x===0));
 assert.deepEqual(s.uniforms.dmProbeWeather.value.toArray(),reflectionWeather('night'));
 syncLocalReflection([{batch:{material:m}}],[{progress:0}],{...t,id:'custom-test'},'sun');assert.ok(d.every(x=>x===0));
});
