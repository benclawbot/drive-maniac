import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {applyRaceSceneFinishes,FINISH_PROFILES,installRaceSurfaceFinish,raceSurfaceKind,loadRaceSurfaceFinishes} from '../src/race-surface-pbr.js';
import {makeKerbMaterial} from '../src/rounded-kerbs.js';
const scans={aggregate:new T.Texture(),metal:new T.Texture(),wood:new T.Texture()};
test('world metre profiles and packed PBR hooks preserve rounded kerb and weather roughness',()=>{
 const m=makeKerbMaterial(false);const r=m.roughness,c=m.clearcoat;assert.equal(raceSurfaceKind(m),'kerb');assert.ok(installRaceSurfaceFinish(m,scans,'kerb'));
 assert.equal(m.roughness,r);assert.equal(m.clearcoat,c);assert.equal(m.userData.racePbrMetres,1.2);
 const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};m.onBeforeCompile(s);
 assert.match(s.vertexShader,/kerbArc/);assert.match(s.vertexShader,/instanceMatrix\*dmRacePbrVertex/);assert.match(s.fragmentShader,/0.833333/);assert.match(s.fragmentShader,/roughnessFactor=clamp\(roughnessFactor\+/);assert.match(s.fragmentShader,/normal=normalize\(normal\+dmRPB/);assert.equal(s.uniforms.dmRacePbrScan.value,scans.aggregate);
 assert.equal(installRaceSurfaceFinish(m,scans,'kerb'),false);
});
test('scope preserves authored textured models, road, terrain, glass and urban materials',()=>{
 for(const n of ['Scanned asphalt aggregate','Hero terrain vertex color','Urban plaster house','Glass windows','Clearcoat race livery'])assert.equal(raceSurfaceKind(new T.MeshStandardMaterial({name:n})),null);
 assert.equal(raceSurfaceKind(new T.MeshStandardMaterial({name:'Rail polished steel',normalMap:new T.Texture()})),null);
 const scene=new T.Scene(),gantry=new T.Group();scene.add(gantry);
 const g=new T.BoxGeometry(),deck=new T.MeshStandardMaterial({name:'Cast grey slab engineered concrete bridge',map:new T.Texture()}),metal=new T.MeshStandardMaterial({metalness:.45}),glass=new T.MeshStandardMaterial({name:'Glass windows'});
 scene.add(new T.Mesh(g,deck),new T.Mesh(g,glass));gantry.add(new T.Mesh(g,metal));assert.deepEqual(applyRaceSceneFinishes(scene,scans,gantry),{metal:1,concrete:1});
 assert.equal(deck.map,null);assert.equal(glass.userData.racePbrFinish,undefined);assert.equal(FINISH_PROFILES.concrete.tileMetres,2.2);
});
test('preload uses mipmaps, non-color data and skips wood outside Cascade',async()=>{
 const seen=[],loader={loadAsync:async f=>{seen.push(f);return new T.Texture();}},renderer={capabilities:{getMaxAnisotropy:()=>4}};
 const result=await loadRaceSurfaceFinishes(renderer,{loader});assert.equal(seen.length,2);assert.ok(result.aggregate.generateMipmaps);assert.equal(result.aggregate.colorSpace,T.NoColorSpace);assert.equal(result.aggregate.anisotropy,4);assert.equal(result.aggregate.wrapS,T.RepeatWrapping);
 await loadRaceSurfaceFinishes(renderer,{includeWood:true,loader});assert.equal(seen.length,5);
});
