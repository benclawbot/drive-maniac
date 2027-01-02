import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';import {getBiomeDef,facadeFinish} from '../src/biome-def.js';import {scannedPropFiles,PROP_FILES} from '../src/scanned-props-v32.js';import {tuneRoadSurface,ROAD_FINISH_V66_GLSL} from '../src/road-surface.js';import {installDirtSurfaceShader,planCircuitSurfaces} from '../src/circuit-surfaces.js';
test('single biome contract covers every generated/canonical theme and licensed scanned prop inventory',()=>{
 for(const spec of CIRCUITS.slice(1)){const b=getBiomeDef(spec.biome);assert.equal(b.id,spec.biome);assert(b.land&&b.horizon&&b.horizonColors&&b.treeTarget);assert.deepEqual(scannedPropFiles(spec.biome),b.propTypes.map(k=>PROP_FILES[k]));}
});
test('facade palettes are deterministic for every real scene seed, mutually distinct yet bounded, independent of route physics',()=>{
 const byBiome=[];
 for(const biome of ['alpine','vineyard','rainforest','autumn','island']){
  const wall=[];
  for(let i=0;i<6;i++){const f=facadeFinish(biome,i,28,-12,419);assert.deepEqual(f,facadeFinish(biome,i,28,-12,419));assert(f.wall>=0x200000&&f.wall<=0xffffff);wall.push(f.wall);}
  assert.equal(new Set(wall).size,6);byBiome.push(wall.join());
 }
 assert.equal(new Set(byBiome).size,5);
});
test('wheel-polish and chip masks use derivative-aware existing road fields without additional texture reads, samplers, meshes, or frame uniforms; preserve snow and full dirt',()=>{
 assert.doesNotMatch(ROAD_FINISH_V66_GLSL,/texture|sampler/);assert.match(ROAD_FINISH_V66_GLSL,/fwidth\(rdLat\)/);assert.match(ROAD_FINISH_V66_GLSL,/rdSnow/);
 const spec=CIRCUITS.find(s=>s.id==='vineyard'),track=makeCircuitRoute(spec);track.surfaceSectors=planCircuitSurfaces(track,spec);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(track.samples.flatMap(p=>[-track.width*.5,track.width*.5].flatMap(l=>[p.x+l*p.nx,p.y,p.z+l*p.nz])),3));const m=new T.MeshStandardMaterial(),o=new T.Mesh(g,m),tex=new T.Texture();
 tuneRoadSurface(o,track,{field:tex,detail:tex,wear:tex});
 assert(installDirtSurfaceShader(m,o,track,{sand:tex},{map:tex}));
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};m.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/rdAsphaltFoundation=1.-clamp\(dmDirtSector,0.,1.\)/);
 assert.match(shader.fragmentShader,/mix\(rdDryRough,min\(rdDryRough,.59\),rdPolish\*.94\)/);
 assert.match(shader.fragmentShader,/if\(rdPolish>.001\)/);
 assert.match(shader.fragmentShader,/rdSnowColour=mix\(rdSnowColour,rdOchre,rdPaint\*/);
});
