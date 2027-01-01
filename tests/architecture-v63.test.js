import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as T from 'three';
import {architecturePBR,ARCH_PBR} from '../src/architecture-material-v63.js';
import {urbanBlockGeometry,urbanPaneGeometry,urbanMassing,emitUrbanBuilding} from '../src/urban-building-v63.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
const tex=Object.fromEntries(['plaster','pavers','roof','brick','brickAlt','metal','wood','stone','rock','grass','sand'].flatMap(k=>[[k,new T.Texture()],[k+'Normal',new T.Texture()],[k+'Arm',new T.Texture()]]));
test('every architectural scan reuses a coherent metre-scale diffuse/normal/ARM triplet',()=>{
 for(const [key,p] of Object.entries(ARCH_PBR)){
  const m=new T.MeshStandardMaterial();assert(architecturePBR(m,key,tex));assert.equal(m.map,tex[p.scan]);assert.equal(m.normalMap,tex[p.scan+'Normal']);assert.equal(m.roughnessMap,tex[p.scan+'Arm']);assert.deepEqual(m.userData.pbrRepeatMetres,p.repeat);
  assert(p.repeat.every(x=>x>=1.5&&x<=2.8));
  const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/texture2D\(map,dmArchPbrUV\)/);assert.match(shader.fragmentShader,/texture2D\(normalMap,dmArchPbrUV\)/);assert.match(shader.fragmentShader,/texture2D\(roughnessMap,dmArchPbrUV\)/);
  assert.match(shader.fragmentShader,/roughnessFactor=clamp\(mix\(roughness,dmArchArm.g/);assert.match(shader.fragmentShader,/metalnessFactor\*=dmArchArm.b/);
 }
});
test('new downloaded CC0 matching image derivatives exist with exact provenance hashes',()=>{
 const dir=new URL('../assets/pbr/ground-v31/',import.meta.url),records=JSON.parse(fs.readFileSync(new URL('architecture-pbr-v63-sources.json',dir)));
 assert.equal(records.length,6);
 for(const r of records){const b=fs.readFileSync(new URL(r.filename,dir));assert.equal(crypto.createHash('sha256').update(b).digest('hex'),r.derived_sha256);assert.equal(r.license,'CC0-1.0');}
});
test('beveled city shells and actual recessed panes have precise geometry and bounded triangles',()=>{
 const a=urbanBlockGeometry(),b=urbanPaneGeometry();a.computeBoundingBox();b.computeBoundingBox();
 assert.deepEqual(a.boundingBox.min.toArray(),[-.5,-.5,-.5]);assert.deepEqual(a.boundingBox.max.toArray(),[.5,.5,.5]);assert.equal(a.index.count/3,28);assert.equal(b.index.count/3,18);
 const p=b.attributes.position;assert(p.getZ(4)>.48&&p.getZ(8)<-.18);assert.equal(b.attributes.uv.count,p.count);
 assert(a.attributes.normal.array.every(Number.isFinite)&&b.attributes.normal.array.every(Number.isFinite));
});
test('four skins and fitted storeys, recessed panes, podiums, parapets, material trim and rooftops',()=>{
 for(let style=0;style<4;style++){
  const mass=urbanMassing(6,6.8,18,style),parts=[];
  emitUrbanBuilding({put:(kind,key,pos,size,color,rot)=>parts.push({kind,key,pos,size,rot}),x:0,y:0,z:0,w:6,d:6.8,h:18,H:0xdcb43a,style,accent:0xcac6b4,lc:0x66caff,rng:()=>.55,pick:a=>a[0]});
  assert(parts.some(p=>p.key===mass.skin));assert(parts.some(p=>p.key==='urbanRoof'));assert(parts.some(p=>p.key==='urbanParapet'));assert(parts.some(p=>p.key==='urbanService'));
  const panes=parts.filter(p=>p.kind==='urbanPane'&&p.key==='officeWindow');
  assert(panes.length>20);assert(panes.every(p=>p.size[1]>.9&&p.size[1]<1.5));
  const heights=[...new Set(panes.map(p=>p.pos[1]))].sort((a,b)=>a-b);
  assert(heights.slice(1).every((v,i)=>v-heights[i]>1.9&&v-heights[i]<3.65));
  assert(parts.filter(p=>p.kind==='urbanBlock'&&p.size[1]>1.15).every(p=>p.size[0]<=6&&p.size[2]<=6.8));
 }
 assert.equal(new Set([0,1,2,3].map(i=>urbanMassing(6,6,18,i).skin)).size,4);
});
test('production city uses real scans, all four material styles and LOD glazing on both device profiles',()=>{
 const spec=CIRCUITS.find(s=>s.id==='neon');
 for(const mobile of [false,true]){
  const scene=new T.Scene(),world=createCircuitWorld(scene,makeCircuitRoute(spec),spec,{mobile,landTextures:tex,skipLightingBake:true});
  const scans=new Set(),geometries=new Set();let count=0;
  world.group.traverse(o=>{if(!o.isInstancedMesh||!o.material.userData.architectureFinish)return;const p=ARCH_PBR[o.material.userData.architectureFinish];if(p){assert.equal(o.material.normalMap,tex[p.scan+'Normal']);assert.equal(o.material.roughnessMap,tex[p.scan+'Arm']);scans.add(p.scan);}if(/officeWindow/.test(o.name)){geometries.add(o.geometry.index.count/3);count+=o.count;}});
  assert(scans.has('plaster')&&scans.has('brick')&&scans.has('brickAlt')&&scans.has('metal')&&scans.has('pavers'));
  assert(geometries.has(18)&&geometries.has(12)&&count>1000);
 }
});
