import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {feedbackSurface,contactMix,soundAt,assignRivalVoices,impactCharacter,contactTexture} from '../src/race-feedback.js';
import {createActionFX} from '../src/action-fx.js';

test('weather, gravel and contact zone identify the right material',()=>{
 assert.equal(feedbackSurface('sun'),'asphalt');assert.equal(feedbackSurface('night'),'asphalt');
 assert.equal(feedbackSurface('sun',true),'gravel');assert.equal(feedbackSurface('rain',true),'mud');
 assert.equal(feedbackSurface('snow',true),'snow');assert.equal(feedbackSurface('rain'),'wet');
 assert.equal(feedbackSurface('sun',false,'ice'),'ice');assert.equal(feedbackSurface('night',false,'puddle'),'wet');
 assert.equal(feedbackSurface('rain',false,'unknown'),'wet');
});
test('surface feedback follows actual tyre slip, rolling, braking and air state',()=>{
 const sample={speed:19,slip:.32,grounded:true},dry=contactMix({...sample,surface:'asphalt'}),
 wet=contactMix({...sample,surface:'wet'}),snow=contactMix({...sample,surface:'snow'}),
 ice=contactMix({...sample,surface:'ice'}),gravel=contactMix({...sample,surface:'gravel'}),
 mud=contactMix({...sample,surface:'mud'});
 assert.ok(dry.squeal>wet.squeal*3);assert.ok(dry.squeal>snow.squeal*10);
 assert.ok(wet.spray>.1&&dry.spray===0);assert.ok(snow.crunch>.2&&ice.crunch<snow.crunch*.25);
 assert.ok(gravel.grains>.2&&gravel.rolling>dry.rolling);
 assert.ok(mud.grains>0&&mud.spray>0);
 const roll=contactMix({speed:19,surface:'asphalt'}),drift=contactMix({...sample,surface:'asphalt'});
 assert.ok(drift.squeal>roll.squeal);assert.ok(contactMix({...sample,handbrake:1}).squeal>drift.squeal);
 for(const k of ['rolling','squeal','grains','crunch','spray','scrape']){
   assert.equal(contactMix({...sample,surface:'mud',curbContact:true,grounded:false})[k],0);
   assert.equal(contactMix({speed:0,slip:1,surface:'mud',curbContact:true})[k],0);
 }
 assert.ok(contactMix({...sample,grounded:false}).wind>dry.wind);
 assert.equal(dry.scrape,0);assert.ok(contactMix({...sample,curbContact:true}).scrape>0);
});
test('deterministic bounded granular buffers have demonstrably distinct textures',()=>{
 const stats=new Map();
 for(const kind of ['gravel','snow','water']){
  const a=contactTexture(kind,22050),b=contactTexture(kind,22050);assert.equal(a.length,35280);assert.deepEqual(a,b);
  let energy=0,diff=0,z=0;
  for(let i=0;i<a.length;i++){const next=a[(i+1)%a.length],x=a[i];assert.ok(Number.isFinite(x)&&Math.abs(x)<=.88001);energy+=x*x;diff+=(next-x)**2;if(x*next<0)z++;}
  const rms=Math.sqrt(energy/a.length);assert.ok(rms>.025&&rms<.22);
  assert.ok(Math.abs(a[0]-a.at(-1))<.25);
  stats.set(kind,{rms,brightness:Math.sqrt(diff/energy),z});
 }
 assert.ok(stats.get('gravel').brightness>stats.get('snow').brightness*1.5);
 assert.ok(stats.get('snow').rms>stats.get('water').rms);
 assert.notEqual(stats.get('snow').z,stats.get('water').z);
});
test('rival passes pan with camera right and shift pitch from approach to recession',()=>{
 const listener={x:0,y:0,z:0,vx:0,vz:0},approach={x:10,y:0,z:0,vx:-22,vz:0},away={...approach,vx:22};
 const left=soundAt(listener,approach,{x:-1,z:0}),right=soundAt(listener,approach,{x:1,z:0}),past=soundAt(listener,away,{x:1,z:0});
 assert.ok(left.pan<-.9&&right.pan>.9);assert.ok(right.doppler>1&&past.doppler<1);
 assert.equal(right.gain,past.gain);assert.ok(soundAt(listener,{...approach,x:2}).gain>right.gain);
 assert.equal(soundAt(listener,{...approach,x:40}).gain,0);
 assert.ok(soundAt(listener,{...approach,y:10}).gain<right.gain);
});
test('rival voice affinity prevents sample/gear swapping as running order changes',()=>{
 const list=(...values)=>values.map((d,id)=>({d,o:{id}}));
 assert.deepEqual(assignRivalVoices([null,null,null],list(4,5,6,8)),[0,1,2]);
 assert.deepEqual(assignRivalVoices([0,1,2],list(5.1,4.9,6.2,5.8)),[0,1,2]);
 assert.deepEqual(assignRivalVoices([0,1,2],list(5.1,6.9,15.2,3.8)),[0,1,3]);
 assert.deepEqual(assignRivalVoices([0,1,2],list(5.1,37,15.2,3.8)),[0,3,2]);
});
test('impact body thud, metallic contact and remote levels scale independently',()=>{
 const low=impactCharacter(1),high=impactCharacter(10),remote=impactCharacter(10,{level:.4,remote:true});
 assert.ok(high.thud>low.thud&&high.crack>low.crack&&high.ring>low.ring);
 assert.ok(remote.thud<high.thud*.3);assert.equal(impactCharacter(8,{surface:'gravel'}).loose,true);
});
test('visual contact pools remain idle when merely near edge; landing never emits fake sparks',()=>{
 const scene=new Scene(),fx=createActionFX(scene,{mobile:true});
 const player={x:0,y:0,z:0,vx:17,vz:0,yaw:0,lateral:4.05,slip:.22,curbContact:false};
 const racer={x:1.6,y:0,z:0,vx:16,vz:0,yaw:0};
 const race={cars:[player,racer],track:{gravel:true}};
 for(let i=0;i<8;i++)fx.update(1/60,{player,racing:true,halfWidth:5});
 assert.equal(fx.alive.sparks,0);assert.ok(scene.children.every(p=>p.visible===false&&p.geometry.drawRange.count===0));
 fx.event({kind:'landing',id:0,speed:.4},race,'sun');fx.update(1/60);assert.equal(fx.alive.dust,0);
 fx.event({kind:'landing',id:0,speed:5.2},race,'sun');fx.update(1/60);assert.ok(fx.alive.dust>10);assert.equal(fx.alive.sparks,0);
 fx.event({kind:'impact',a:0,b:1,speed:3.0},race,'sun');fx.update(1/60);assert.equal(fx.alive.sparks,0);
 fx.event({kind:'impact',a:0,b:1,speed:9.0},race,'sun');fx.update(1/60);assert.ok(fx.alive.sparks>0);
 const sparkGeom=scene.getObjectByName('Impact sparks').geometry;
 assert.ok(sparkGeom.isInstancedBufferGeometry);
 assert.equal(sparkGeom.instanceCount,fx.alive.sparks);
 assert.equal(sparkGeom.drawRange.count,6); // exactly two triangles per active spark

 for(let i=0;i<70;i++)fx.update(1/60);
 assert.ok(scene.children.every(p=>!p.visible&&p.geometry.drawRange.count===0));
 player.curbContact=true;fx.update(1/60,{player,racing:true,halfWidth:5});assert.ok(fx.alive.sparks>0);
 fx.clear();assert.equal(fx.alive.sparks,0);assert.ok(scene.children.every(p=>!p.visible&&p.geometry.drawRange.count===0));
});

import {createRaceEffects} from '../src/race-effects.js';
test('dry-route hazard contact emits local wet spray and loose debris only on affected line',()=>{
 const scene=new Scene(),track={n:1000,length:500,width:10,gravel:false,hazards:[{id:'spray',kind:'sea-spray',start:200,end:250,side:1,inner:2,outer:4.6,fadeMetres:2.7,grip:.8}]};
 const fx=createRaceEffects(scene,track,null,{mobile:true});
 const c={id:0,progress:224,lateral:-3,x:0,y:0,z:0,vx:17,vz:0,yaw:0,air:false,finished:false,slip:0};
 for(let i=0;i<8;i++)fx.update(1/60,[c],'sun',true);
 assert.equal(fx.stats.liveParticles,0);assert.equal(fx.stats.beads,0);
 c.lateral=3;
 for(let i=0;i<8;i++)fx.update(1/60,[c],'sun',true);
 assert.ok(fx.stats.beads>0&&fx.stats.liveParticles>0);assert.equal(fx.stats.trackSegments,0);
 fx.reset();track.hazards[0].kind='shale';
 for(let i=0;i<8;i++)fx.update(1/60,[c],'sun',true);
 assert.ok(fx.stats.liveParticles>0);assert.equal(fx.stats.beads,0);
 const points=scene.getObjectByName('Wheel-origin spray, snow powder, beads and dry slip');
 assert.equal(points.geometry.attributes.aKind.getX(0),4);
 fx.reset();c.air=true;
 for(let i=0;i<8;i++)fx.update(1/60,[c],'sun',true);
 assert.equal(fx.stats.liveParticles,0);
});
