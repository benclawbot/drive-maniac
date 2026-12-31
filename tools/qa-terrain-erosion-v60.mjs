import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import * as T from 'three';import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';import {terrainErosionLightingKey} from '../src/circuit-terrain-erosion-v60.js';import {decodeCircuitWaterBake,circuitWaterBakePath} from '../src/ocean-material.js';
assert(process.argv[2],'usage: node tools/qa-terrain-erosion-v60.mjs /path/to/baseline/src/circuit-world.js [outputDir]'); const old=await import(pathToFileURL(path.resolve(process.argv[2])).href); const outputDir=process.argv[3]||'/tmp/drive-terrain-qa';fs.mkdirSync(outputDir,{recursive:true});
const hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const meshes=(group,filter)=>{const o=[];group.traverse(m=>{if(m.isMesh&&filter(m))o.push([m.name,m.count||1,hash(m.geometry.attributes.position.array),m.geometry.index?hash(m.geometry.index.array):'',m.isInstancedMesh?hash(m.instanceMatrix.array):'']);});return o;};
const roadMesh=m=>/Complete drivable closed|Elevated crossing road deck|Continuous graded road shoulder|Elevated crossing shoulder|Roadside embankment closure|Concrete bridge piers|Concrete pier capitals|bridge deck|bridge girder|Stunt ramp edge|Yellow crest warning/.test(m.name);
const aggregate=g=>{let draw=0,tri=0;g.traverse(m=>{if(m.isMesh){draw++;tri+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3*(m.isInstancedMesh?m.count:1);}});return {draw,tri};};
const stats=[];
for(const spec0 of [...CIRCUITS.slice(1),{...CIRCUITS[3],id:'custom-qa-erosion-unchanged'}]){
 const tr=makeCircuitRoute(spec0),before=old.createCircuitWorld(new T.Scene(),tr,spec0,{mobile:true,skipLightingBake:true}),waterPath=circuitWaterBakePath(spec0),bakedWater=waterPath?decodeCircuitWaterBake(fs.readFileSync(new URL('../assets/runtime/circuit-water-v37/'+spec0.id+'.bin',import.meta.url)),spec0):null;
 const after=createCircuitWorld(new T.Scene(),tr,spec0,{mobile:true,bakedWater,skipLightingBake:false}),a=before.terrain.geometry,b=after.terrain.geometry,A=a.attributes.position.array,B=b.attributes.position.array;
 assert.equal(a.index.count,b.index.count);assert.equal(hash(a.index.array),hash(b.index.array));assert.equal(A.length,B.length);
 for(const k of ['uv','color','dmTerrainFacies'])assert.equal(hash(a.attributes[k].array),hash(b.attributes[k].array),spec0.id+' '+k);
 let changed=0,max=0;for(let i=0;i<A.length;i+=3){assert.equal(A[i],B[i]);assert.equal(A[i+2],B[i+2]);let d=Math.abs(A[i+1]-B[i+1]);if(d>1e-7)changed++;max=Math.max(max,d);}
 assert.deepEqual(meshes(before.group,roadMesh),meshes(after.group,roadMesh),spec0.id+' road and bridge geometry');
 const ha=old.terrainHeightSampler(before.terrain),hb=terrainHeightSampler(after.terrain);let contactN=0,contactError=0;
 for(const p of tr.samples)for(const off of [-tr.width/2-2,-tr.width/2,0,tr.width/2,tr.width/2+2]){const x=p.x+p.nx*off,z=p.z+p.nz*off;contactError=Math.max(contactError,Math.abs(ha(x,z)-hb(x,z)));contactN++;}
 assert.equal(contactError,0,spec0.id+' exact road contacts');
 if(waterPath)assert.equal(after.waterBake,'offline',spec0.id+' matches fresh water fingerprint');
 assert.equal(after.bakedLighting.source,spec0.id.startsWith('custom-')?'custom-once':'offline');
 let shore=0;const water=before.group.getObjectByName(spec0.biome+' animated water');
 if(water){for(let i=0;i<A.length;i+=3){if(A[i+1]<=water.position.y+1){assert.equal(A[i+1],B[i+1]);shore++;}}}
 const report={id:spec0.id,changed,max,contactN,contactError,shore,terrainVertices:B.length/3,terrainTriangles:b.index.count/3,terrainHash:hash(B),lighting:after.bakedLighting.source,lightingKey:terrainErosionLightingKey(spec0.id,B),water:after.waterBake,before:aggregate(before.group),after:aggregate(after.group)};
 stats.push(report);console.log(JSON.stringify(report));if(spec0.id.startsWith('custom-'))assert.equal(changed,0);
 if(['alpine','canyon'].includes(spec0.id)){
  const exportGeo=(w,label)=>{const d={};w.group.traverse(m=>{if(m===w.terrain||m===w.road){const a=m.geometry.attributes;d[m===w.terrain?'terrain':'road']={position:Array.from(a.position.array),normal:Array.from(a.normal.array),color:a.color?Array.from(a.color.array):null,index:Array.from(m.geometry.index.array)};}});fs.writeFileSync(path.join(outputDir,spec0.id+'-'+label+'-native.json'),JSON.stringify(d));};
  exportGeo(before,'before');exportGeo(after,'after');
 }
}
fs.writeFileSync(path.join(outputDir,'qa-report.json'),JSON.stringify(stats,null,2));
