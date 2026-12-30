import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PROP_FILES,loadScannedPropKit,planScannedProps,createScannedPropKit} from '../src/scanned-props-v32.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {planCircuitLandmarks} from '../src/circuit-landmarks-v31.js';
import {planCircuitActivity} from '../src/circuit-activity-v31.js';
globalThis.self=globalThis;
// Only DOM image decoding is stubbed; all actual glTF mesh buffers, UVs,
// material roles and embedded JPEG bytes go through Three.GLTFLoader.
globalThis.createImageBitmap=async blob=>{
 const bytes=new Uint8Array(await blob.arrayBuffer());assert.equal(bytes[0],255);assert.equal(bytes[1],216);
 return {width:512,height:512,close(){}};
};
const src=JSON.parse(readFileSync(new URL('../assets/runtime/ph-props-sources.json',import.meta.url)));
const load=async file=>{const b=readFileSync(new URL('../assets/runtime/'+file,import.meta.url));const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');return g.scene;};
const kit=await loadScannedPropKit(load,'vineyard');
const nearest=track=>(x,z)=>{let d=Infinity;for(let i=0;i<track.n;i++){let a=track.samples[i],b=track.samples[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);d=Math.min(d,Math.hypot(x-a.x-dx*t,z-a.z-dz*t));}return {d};};
test('verified pack preserves genuine CC0 geometry counts, original material roles and full UVs',()=>{let bytes=0;for(const [key,file] of Object.entries(PROP_FILES)){const b=readFileSync(new URL('../assets/runtime/'+file,import.meta.url)),manifest=src.find(x=>x.file.endsWith(file)),m=kit[key];assert.equal(createHash('sha256').update(b).digest('hex'),manifest.sha256);assert.equal(b.length,manifest.bytes);assert.equal(m.triangles,manifest.triangles);assert.equal(manifest.license,'CC0-1.0');assert.ok(m.material.map&&m.material.normalMap&&m.material.roughnessMap&&m.material.aoMap);assert.ok(m.geometry.attributes.normal&&m.geometry.attributes.uv);assert.ok(Math.abs(m.geometry.boundingBox.min.y)<1e-6);bytes+=b.length;}
assert.ok(bytes<1.5e6);});
for(const spec of CIRCUITS.slice(1))test(spec.id+' CC0 props have conservative road and reservation clearance on actual course terrain',()=>{
 const track=makeCircuitRoute(spec),scene=new T.Scene(),w=createCircuitWorld(scene,track,spec,{scannedProps:kit,mobile:true}),ground=terrainHeightSampler(w.terrain),near=nearest(track);
 let waterY=null;scene.traverse(o=>{if(o.name.endsWith(' animated water'))waterY=o.position.y;});
 const reserved=planCircuitLandmarks(track,spec,{ground,near,mobile:true});const paths=planCircuitActivity(track,spec,{near,ground,mobile:true,waterY,reserved});for(const p of paths)for(const q of p.points)reserved.push({x:q.x,z:q.z,r:3.1});
 const options={kit,ground,near,reserved,mobile:true,waterY},rows=planScannedProps(track,spec,options),group=new T.Group(),kitWorld=createScannedPropKit(group,track,spec,options);
 assert.deepEqual(rows,kitWorld.placements);assert.ok(rows.length>=1,spec.id);assert.ok(kitWorld.stats.batches<=3&&kitWorld.stats.triangles<=40000);
 for(const p of rows){assert.ok(near(p.x,p.z).d>=track.width*.5+p.r+1.55);assert.ok(reserved.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>=(q.r||q.radius||3)+p.r+.55));assert.ok(ground(p.x,p.z)-p.y<.23);if(waterY!=null)assert.ok(p.y>waterY+.15);}
 const batches=[];scene.traverse(o=>{if(o.isInstancedMesh&&o.name.startsWith('Scanned roadside'))batches.push(o);});
 const stats=w.stats.scannedProps;assert.ok(stats.instances>=1&&stats.batches===batches.length&&stats.triangles<=40000);
 const matrix=new T.Matrix4(),position=new T.Vector3(),scale=new T.Vector3(),quat=new T.Quaternion();for(const batch of batches){const key=batch.name.split(' ').at(-1);for(let i=0;i<batch.count;i++){batch.getMatrixAt(i,matrix);matrix.decompose(position,quat,scale);assert.ok(near(position.x,position.z).d>=track.width*.5+kit[key].radius*scale.x+1.5);assert.ok(ground(position.x,position.z)-position.y<.23);}}
 console.log(spec.id,'integrated',stats);});

test('one missing optional scan preserves other loaded props and never rejects track initialization',async()=>{const missing=await loadScannedPropKit(file=>file.includes('crate')?Promise.reject(Error('simulated missing asset')):load(file),'vineyard');assert.deepEqual(Object.keys(missing).sort(),['barrel','bench']);const allMissing=await loadScannedPropKit(()=>Promise.reject(Error('simulated missing asset')),'neon');assert.deepEqual(allMissing,{});assert.deepEqual(planScannedProps({}, {biome:'neon'},{kit:allMissing}),[]);});
