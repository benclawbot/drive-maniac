import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {createCircuitLife} from '../src/circuit-life.js';

const matrix=new T.Matrix4(),point=new T.Vector3();
function readPositions(mesh){let result=[];for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix);result.push(point.clone());}return result;}
function distanceToRoad(track,p){
 let d=Infinity;
 for(let i=0;i<track.n;i++){
  const a=track.samples[i],b=track.samples[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,u=T.MathUtils.clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);d=Math.min(d,Math.hypot(p.x-a.x-dx*u,p.z-a.z-dz*u));
 }
 return d;
}
function snapshot(root){const data=[];root.traverse(o=>{if(o.isInstancedMesh&&o.instanceMatrix.usage===T.DynamicDrawUsage)data.push(...o.instanceMatrix.array);else if(o.isPoints)data.push(...o.geometry.attributes.position.array);else if(o.isMesh||o.isGroup)data.push(o.position.x,o.position.y,o.position.z,o.quaternion.x,o.quaternion.y,o.quaternion.z,o.quaternion.w,o.scale.x,o.scale.y,o.scale.z, o.material?.opacity??0, o.material?.color?.r??0);});return data;}
const markers={
 alpine:'Glacier Pass operating cableway',neon:'Neon Midnight illuminated marquee',vineyard:'Golden Harvest wind turbine',rainforest:'Animated rainforest stream cascade',canyon:'Miniature canyon dust whirl',docks:'Harbour Rush operating quay crane',zen:'Swaying Japanese paper lanterns',autumn:'Wind driven autumn leaves',island:'Moving coastal boat'
};
for(const spec of CIRCUITS.slice(1))test(spec.id+' has safe cheering crowds, weather umbrellas and unique moving scenes',()=>{
 const track=makeCircuitRoute(spec),scene=new T.Scene();createCircuitWorld(scene,track,spec);const life=createCircuitLife(scene,track,spec);
 const crowd=life.root.getObjectByName('Crowd outfits');assert.ok(crowd.count>=20&&life.stats.marshals>=1&&life.stats.flags>=1);
 for(const p of readPositions(crowd))assert.ok(distanceToRoad(track,p)>track.width*.5+1.0,'spectator enters driveable track');
 assert.ok(life.root.getObjectByName(markers[spec.id]),'missing distinctive landmark');
 const a=snapshot(life.root);life.update(2.53);const b=snapshot(life.root);assert.notDeepEqual(a,b,'unique moving set piece did not animate');
 assert.ok(b.every(Number.isFinite));
 life.setWeather('rain');assert.equal(life.root.getObjectByName('Spectator rain umbrellas').visible,true);life.setWeather('sun');assert.equal(life.root.getObjectByName('Spectator rain umbrellas').visible,false);
 assert.ok(life.stats.drawCalls<45&&life.stats.triangles<100000);
 const arm=life.root.getObjectByName('Articulated cheering sleeves'),uniforms={};arm.material.onBeforeCompile({...T.ShaderLib.standard,uniforms});life.update(7.5);assert.equal(uniforms.dmLifeTime.value,7.5);
});
test('mobile mode reduces crowd/particle budget yet retains each major scenic landmark',()=>{
 for(const spec of CIRCUITS.slice(1)){
  const route=makeCircuitRoute(spec),scene=new T.Scene();createCircuitWorld(scene,route,spec);
  const life=createCircuitLife(scene,route,spec,{mobile:true});assert.ok(life.stats.spectators<=50&&life.stats.spectators>=12);
  assert.ok(life.stats.triangles<62000&&life.stats.drawCalls<45);assert.ok(life.root.getObjectByName(markers[spec.id]),spec.id+' mobile landmark missing');
 }
});
test('Cascade crowds use actual original baked terrain, without duplicate coast animations',()=>{
 const bytes=fs.readFileSync(new URL('../assets/runtime/hero-course-ao.glb',import.meta.url)),len=bytes.readUInt32LE(12),data=JSON.parse(bytes.subarray(20,20+len).toString()),bin=20+len+8;
 const n=data.nodes.find(n=>n.name==='Sculpted connected cliff terraces and coast'),mesh=data.meshes[n.mesh].primitives[0];
 function attr(index){const a=data.accessors[index],v=data.bufferViews[a.bufferView],offset=bin+(v.byteOffset||0)+(a.byteOffset||0),count=a.count*(a.type==='VEC3'?3:1),raw=bytes.subarray(offset,offset+count*(a.componentType===5126?4:2)),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);return a.componentType===5126?new Float32Array(buffer):new Uint16Array(buffer);}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(attr(mesh.attributes.POSITION),3));geo.setIndex(new T.BufferAttribute(attr(mesh.indices),1));
 const scene=new T.Scene();scene.add(new T.Mesh(geo,new T.MeshStandardMaterial({name:'Hero terrain vertex color'})));
 const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));track.stuntGap=true;
 const life=createCircuitLife(scene,track,CIRCUITS[0]);assert.ok(life.stats.spectators>=20);assert.equal(life.stats.flags,0);assert.equal(life.stats.animations,0);
 for(const p of readPositions(life.root.getObjectByName('Crowd outfits')))assert.ok(distanceToRoad(track,p)>track.width*.5+1.0);
 assert.equal(life.root.getObjectByName('Moving coastal boat'),undefined);assert.equal(life.root.getObjectByName('Flocking island birds'),undefined);
});
