// Bake actual generated terrain bathymetry (one atlas for both profiles) and
// exact displacement mask floats for each real mesh profile. Never modifies
// route/terrain geometry or copies textures into the JS bundle.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {circuitWaterBakePath,circuitWaterIdentity,serializeCircuitWaterBake,decodeCircuitWaterBake} from '../src/ocean-material.js';
const out=new URL('../assets/runtime/circuit-water-v37/',import.meta.url);fs.mkdirSync(out,{recursive:true});
for(const spec of CIRCUITS.filter(circuitWaterBakePath)){
 const track=makeCircuitRoute(spec),profiles={};
 for(const mobile of [true,false]){
  const scene=new T.Scene(),world=createCircuitWorld(scene,track,spec,{mobile,skipLightingBake:true}),water=scene.getObjectByName(spec.biome+' animated water'),shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
  water.material.onBeforeCompile(shader);
  const atlas=shader.uniforms.dmCircuitBed.value.image.data,attr=water.geometry.attributes.color,values=new Float32Array(attr.count);
  for(let i=0;i<attr.count;i++)values[i]=attr.getX(i);
  profiles[mobile?'m':'d']={atlas,values,segments:water.geometry.parameters.widthSegments,identity:circuitWaterIdentity(track,world.terrain,world.bounds,water.position.y),
   waterY:water.position.y,bounds:[world.bounds.cx,world.bounds.cz,world.bounds.rx,world.bounds.rz],width:water.geometry.parameters.width,depth:water.geometry.parameters.height};
 }
 const {m,d}=profiles;assert.equal(m.identity,d.identity);assert.deepEqual(m.atlas,d.atlas,'same shore atlas across device profiles');
 const file=serializeCircuitWaterBake({id:spec.id,biome:spec.biome,identity:m.identity,waterY:m.waterY,bounds:m.bounds,width:m.width,depth:m.depth},m.atlas,{m,d});
 const decoded=decodeCircuitWaterBake(file,spec);assert.ok(decoded);assert.deepEqual(decoded.atlas,m.atlas);assert.deepEqual(decoded.masks.m,m.values);assert.deepEqual(decoded.masks.d,d.values);
 fs.writeFileSync(new URL(spec.id+'.bin',out),file);
 console.log(spec.id,file.length,'bytes',createHash('sha256').update(file).digest('hex'));
}
