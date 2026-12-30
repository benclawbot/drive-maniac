import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createRace,stepRace,routePose} from '../src/race-engine.js';
import {planCircuitSurfaces,dirtAt,wheelDirtAt,contactDirtBlend,mixedDirtGrip,surfaceLabel,mixedContactAudio,installDirtSurfaceShader,raceSurfaceKind} from '../src/circuit-surfaces.js';
import {tuneRoadSurface} from '../src/road-surface.js';
import {createRaceEffects} from '../src/race-effects.js';
import {carState,stepCar,DT} from '../src/physics.js';

const expected=['vineyard','rainforest','autumn','island'];
const same=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const build=spec=>{const track=makeCircuitRoute(spec);track.surfaceSectors=planCircuitSurfaces(track,spec);return track;};
const spec=id=>CIRCUITS.find(c=>c.id===id);
test('Four distinct mixed routes contain two long full-width dirt sections; Red Rock remains full gravel',()=>{
 for(const c of CIRCUITS.filter(c=>c.id!=='cascade')){
  const track=build(c),zones=track.surfaceSectors;
  if(expected.includes(c.id)){
   assert.equal(zones.length,2,c.id);
   const coverage=track.samples.reduce((sum,_,i)=>sum+dirtAt(track,i),0)/track.n;
   assert.ok(coverage>.30&&coverage<.49,c.id);
   for(const z of zones){assert.ok((z.end-z.start)*track.length/track.n>75);assert.ok(z.start>170);same(dirtAt(track,(z.start+z.end)/2),1);}
   same(dirtAt(track,130),0);
  }else if(c.id==='canyon'){
   assert.equal(zones.length,0);for(const p of [0,130,366,990])same(dirtAt(track,p),1);
   same(mixedDirtGrip(track,{progress:420}),1); // existing global .82 preserved
  }else {assert.equal(zones.length,0);same(dirtAt(track,350),0);}
 }
 const original={id:'cascade',stuntGap:true,gravel:false,length:431,n:1000};assert.deepEqual(planCircuitSurfaces(original),[]);
});
test('Custom layout can opt in to mixed surface without overriding explicit all-asphalt or gravel choices',()=>{
 const base=spec('vineyard'),track=build({...base,id:'custom-my-farm',surface:'mixed'});
 assert.equal(track.surfaceSectors.length,2);
 const road=build({...base,id:'custom-asphalt',surface:'asphalt'});assert.equal(road.surfaceSectors.length,0);same(dirtAt(road,350),0);
 const gravel=build({...base,id:'custom-gravel',surface:'mixed',gravel:true});assert.equal(gravel.surfaceSectors.length,0);same(dirtAt(gravel,350),1);
});
test('Slope-aware mixed grip follows each wheel and changes continuously through the matched road station',()=>{
 const track=build(spec('vineyard')),z=track.surfaceSectors[0],m=track.length/track.n;
 const c={yaw:1,roadYaw:1,progress:z.start+.15/m};
 assert.ok(wheelDirtAt(track,c,1.02,0)>wheelDirtAt(track,c,-1.02,0));
 assert.ok(contactDirtBlend(track,c)>0);
 assert.ok(mixedDirtGrip(track,c)<1&&mixedDirtGrip(track,c)>.99);
 // While drifting sideways, lateral wheels have different contact station.
 const slide={yaw:Math.PI/2,roadYaw:0,progress:z.start+.15/m};
 assert.ok(wheelDirtAt(track,slide,0,-.70)>wheelDirtAt(track,slide,0,.70));
 const midpoint=(z.start+z.end)/2,core={progress:midpoint,yaw:0,roadYaw:0};
 same(contactDirtBlend(track,core),1);same(mixedDirtGrip(track,core),.82);
 same(mixedDirtGrip(track,{...core,air:true}),1);
 same(mixedDirtGrip(track,{...core,progress:130}),1);
 same(dirtAt(track,midpoint+3*track.n),1);
 same(dirtAt(track,z.start),0);same(dirtAt(track,z.end),0);
 assert.ok(dirtAt(track,z.start+.1/m)<.001);
});
test('Real tyre braking, surface state and layered sound distinguish asphalt, dirt, mud and no contact in air',()=>{
 const track=build(spec('vineyard')),z=track.surfaceSectors[0],p=(z.start+z.end)/2,q=routePose(track,p,0),base=carState(q.x,q.z,q.yaw,p);
 base.vx=15*Math.sin(base.yaw);base.vz=15*Math.cos(base.yaw);
 const dirt={...base},asphalt={...base,progress:130};
 const before=Math.hypot(base.vx,base.vz);
 stepCar(dirt,{brake:1},mixedDirtGrip(track,dirt),DT);stepCar(asphalt,{brake:1},mixedDirtGrip(track,asphalt),DT);
 assert.ok(Math.hypot(dirt.vx,dirt.vz)>Math.hypot(asphalt.vx,asphalt.vz));
 assert.ok(Math.hypot(dirt.vx,dirt.vz)<before);
 assert.equal(surfaceLabel(track,dirt,'sun'),'Dirt');assert.equal(surfaceLabel(track,dirt,'rain'),'Mud');
 assert.equal(raceSurfaceKind(track,dirt,'sun'),'gravel');assert.equal(raceSurfaceKind(track,dirt,'rain'),'mud');assert.equal(raceSurfaceKind(track,asphalt,'sun'),'asphalt');
 const args={speed:13,slip:.30,grounded:true};
 const a=mixedContactAudio(track,asphalt,'sun',null,args),b=mixedContactAudio(track,dirt,'sun',null,args),blend={progress:z.start+z.fadeMetres/2*track.n/track.length,yaw:0,roadYaw:0};
 const middle=mixedContactAudio(track,blend,'sun',null,args);
 assert.ok(a.squeal>middle.squeal&&middle.squeal>b.squeal);assert.ok(a.grains<middle.grains&&middle.grains<b.grains);
 assert.ok(mixedContactAudio(track,dirt,'rain',null,args).spray>0);
 same(mixedContactAudio(track,dirt,'sun',null,{...args,grounded:false}).grains,0);
});
test('PBR road hook uses exact full-width per-vertex sectors, shared stone scan, roughness and weather-dependent reflection suppression',()=>{
 const track=build(spec('vineyard')),positions=[];
 for(let i=0;i<track.n;i++)for(let j=0;j<5;j++){const q=routePose(track,i,track.width*(-.5+j*.25));positions.push(q.x,q.y,q.z);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const material=new T.MeshStandardMaterial(),texture=new T.Texture(),mesh=new T.Mesh(geometry,material);
 tuneRoadSurface(mesh,track,{field:texture,detail:texture,lightField:texture});
 assert.ok(installDirtSurfaceShader(material,mesh,track,{sand:texture}));
 // Reinstalling the same shared material should add attributes to another
 // split bridge mesh, not double declare shader varying types.
 assert.ok(installDirtSurfaceShader(material,mesh,track,{sand:texture}));
 const attr=geometry.attributes.dirtSector;
 for(let i=0;i<track.n;i++)for(let j=0;j<5;j++)same(attr.getX(i*5+j),dirtAt(track,i),1e-7);
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.dmDirtScan.value,texture);
 assert.equal((shader.fragmentShader.match(/uniform sampler2D dmDirtScan;/g)||[]).length,1);
 assert.ok(shader.fragmentShader.includes('vec3 dmEarth=')&&shader.fragmentShader.includes('normal=normalize(mix(normal,dmBumpyEarth,dmDirtBlend'));
 assert.ok(shader.fragmentShader.includes('roughnessFactor=mix(roughnessFactor,dmEarthRough,dmDirtBlend)'));
 assert.ok(shader.fragmentShader.includes('rdFresnel*(1.-dmDirtBlend*.65)'));
 const asphalt=build(spec('neon'));assert.equal(installDirtSurfaceShader(new T.MeshStandardMaterial(),mesh,asphalt,{sand:texture}),false);
});
test('Two independently sampled rear tyres leave rolling dust only in true dirt sectors and mud in wet sectors, never while airborne',()=>{
 const track=build(spec('island')),z=track.surfaceSectors[0],scene=new T.Scene(),fx=createRaceEffects(scene,track,null,{mobile:true});
 const start=(z.start+z.end)/2,car={id:0,progress:start,lateral:0,slip:0,air:false,finished:false};
 const run=(p,weather='sun',air=false)=>{
  fx.reset();Object.assign(car,{progress:p,air});
  for(let i=0;i<25;i++){const q=routePose(track,p+i*.24,0);Object.assign(car,q,{progress:p+i*.24,vx:Math.sin(q.yaw)*13,vz:Math.cos(q.yaw)*13});fx.update(.04,[car],weather,true);}
  return fx.stats;
 };
 const clean=run(130);assert.equal(clean.dirtEmissions,0);
 const dirt=run(start);assert.ok(dirt.dirtEmissions>=40&&dirt.trackSegments>0);
 const wet=run(start,'rain');assert.ok(wet.dirtEmissions>=40);
 const air=run(start,'sun',true);assert.equal(air.dirtEmissions,0);
 const snow=run(start,'snow');assert.equal(snow.dirtEmissions,0);
});
