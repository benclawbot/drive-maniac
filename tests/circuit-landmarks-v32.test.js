import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitLandmarks} from '../src/circuit-landmarks-v31.js';
import {letteringRuns} from '../src/circuit-landmark-details-v32.js';

test('readable lettering is compact, centered and deterministic',()=>{
 const a=letteringRuns('DRIVE');assert.deepEqual(a,letteringRuns('drive'));assert(a.runs.length>20&&a.runs.length<70);
 for(const r of a.runs){assert(r.y>=-3&&r.y<=3);assert(Math.abs(r.x)+r.length*.5<=a.width*.5+1e-7);}
});
test('every generated biome receives abundant designed furnishing, without overshooting reserved footprints',()=>{
 const textures={};for(const k of ['wood','stone','metal','brick','brickAlt','plaster','roof','pavers','grass'])for(const suffix of ['', 'Normal','Arm'])textures[k+suffix]=new T.Texture();
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec);
  for(const mobile of [false,true]){
   const group=new T.Group(),world=createCircuitLandmarks(group,track,spec,{ground:()=>2.4,mobile,landTextures:textures});
   assert(world.stats.details>=600,spec.biome+' detail count '+world.stats.details);
   assert(world.stats.details/world.stats.landmarks>=35,spec.biome+' density');
   assert(world.stats.triangles<120000,spec.biome+' triangle budget');assert(world.stats.draws<=20,spec.biome+' draw budget');
   assert(world.stats.detailSkipped<=5,spec.biome+' props outside reserved radius');
   assert(group.children.every(c=>c.isInstancedMesh&&c.name.startsWith('Crafted landmark ')));
   const textured=group.children.filter(c=>c.material.normalMap&&c.material.roughnessMap);assert(textured.length>=3,spec.biome+' real PBR scan support');
   for(const c of textured){const shader={vertexShader:'#include <begin_vertex>',fragmentShader:['#include <map_fragment>','#include <roughnessmap_fragment>','#include <metalnessmap_fragment>','#include <normal_fragment_maps>'].join('\n')};c.material.onBeforeCompile(shader);
    assert.equal((shader.fragmentShader.match(/texture2D\(normalMap/g)||[]).length,1);assert.equal((shader.fragmentShader.match(/texture2D\(roughnessMap/g)||[]).length,1);assert(shader.fragmentShader.includes('dmTextureUv'));assert(shader.fragmentShader.includes('dmArm.b'));
   }
  }
 }
});
