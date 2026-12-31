import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {planCircuitActivity,planActivityHubs,createCircuitActivity} from '../src/circuit-activity-v31.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function nearest(track,x,z){
 let d=Infinity,y=0;for(let i=0;i<track.n;i++){const a=track.samples[i],b=track.samples[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1),v=Math.hypot(x-a.x-t*dx,z-a.z-t*dz);if(v<d){d=v;y=a.y+t*(b.y-a.y);}}return {d,y};
}
for(const spec of CIRCUITS.slice(1))test(spec.id+' frequent moving activities conform to real ground and never enter network',()=>{
 const track=makeCircuitRoute(spec),scene=new T.Scene(),w=createCircuitWorld(scene,track,spec),ground=terrainHeightSampler(w.terrain),near=(x,z)=>nearest(track,x,z);
 let waterY=null;scene.traverse(o=>{if(o.name.endsWith(' animated water'))waterY=o.position.y;});
 const paths=planCircuitActivity(track,spec,{near,ground,mobile:true,waterY});assert.ok(paths.length>=8,spec.id+' too few activity bays');
 assert.ok(paths.some(p=>Math.abs(p.station-130)<25),spec.id+' missing start-row activity');
 for(const p of paths)for(let i=0;i<p.points.length;i++){
  const a=p.points[i],gy=ground(a.x,a.z);assert.ok(near(a.x,a.z).d>=track.width*.5+3.4-1e-5);
  if(p.water){assert.ok(gy<waterY-.19);assert.ok(Math.abs(a.y-waterY-.035)<1e-6);}
  else assert.ok(Math.abs(gy-a.y)<1e-6);
  if(i>0){const b=p.points[i-1];for(const f of [.25,.5,.75])assert.ok(near(T.MathUtils.lerp(a.x,b.x,f),T.MathUtils.lerp(a.z,b.z,f)).d>track.width*.5+2.9);}
 }
 const group=new T.Group(),activity=createCircuitActivity(group,track,spec,{near,ground,mobile:true,waterY});
 assert.equal(activity.paths.length,paths.length);
 assert.ok(activity.stats.actors>=paths.length);
 // V32 adds the entire viewing-hub layer for just one extra draw group.
 assert.ok(activity.stats.batches<=18&&activity.stats.movingBatches<=11);
 assert.ok(activity.hubs.length>=8);assert.equal(activity.stats.spectators,0);
 assert.ok(w.stats.activity.hubs>=8,'integrated landmark reservations removed all local buildings');
 assert.equal(w.stats.activity.spectators,0);
 group.traverse(o=>assert.doesNotMatch(o.name,/fanLower|fanBase|hiker|capsule|face\|moving/i));
 for(const h of activity.hubs){assert.ok(near(h.x,h.z).d>track.width*.5+h.r+.82);for(let j=0;j<8;j++){const a=j*Math.PI/4,x=h.x+Math.cos(a)*h.r,z=h.z+Math.sin(a)*h.r;assert.ok(near(x,z).d>track.width*.5+.49);assert.ok(ground(x,z)<=h.y+1e-6);}}
 const camera={position:new T.Vector3(paths[0].center.x,paths[0].points[0].y+10,paths[0].center.z)};
 activity.setWeather('sun'); // Alpine birds shelter in snowfall.
 activity.update(1,camera);
 const moving=[];group.traverse(o=>{if(o.isInstancedMesh&&o.name.endsWith('|moving')&&o.count)moving.push(o);});
 assert.ok(moving.length&&activity.stats.visibleActors>0);
 const before=moving.map(o=>Array.from(o.instanceMatrix.array.slice(0,o.count*16)));
 activity.update(2.7,camera);
 const after=moving.map(o=>Array.from(o.instanceMatrix.array.slice(0,o.count*16)));
 assert.notDeepEqual(after,before,'time must change actual visual instance transforms');
 if(spec.biome==='canyon')assert.ok(activity.stats.trains>=paths.length-1);
 if(spec.biome==='rainforest')assert.ok(activity.stats.creeks>=3);
 if(spec.biome==='autumn')assert.ok(activity.stats.waterwheels>=3);
 if(spec.biome==='neon')assert.ok(activity.stats.signs>=3);
 activity.setWeather('rain');activity.update(4,camera);
 if(spec.biome==='vineyard'||spec.biome==='canyon')assert.equal(activity.stats.particles,0);
 const far={position:new T.Vector3(1e5,20,1e5)};activity.update(5,far);assert.equal(activity.stats.visibleActors,0);assert.equal(activity.stats.movingParts,0);
 console.log(spec.id,'mobile activity bays',paths.length,'actors',activity.stats.actors,'batches',activity.stats.batches,'boats',activity.stats.boats)
});
test('reservation change actually moves or removes conflicting service lanes and determinism is stable',()=>{
 const spec=CIRCUITS.find(c=>c.id==='vineyard'),track=makeCircuitRoute(spec),near=(x,z)=>nearest(track,x,z),ground=(x,z)=>near(x,z).y;
 const a=planCircuitActivity(track,spec,{near,ground});assert.ok(a.length>=12);assert.deepEqual(planCircuitActivity(track,spec,{near,ground}),a);
 const p=a[0].points[6],r={x:p.x,z:p.z,r:8},b=planCircuitActivity(track,spec,{near,ground,reserved:[r]});
 for(const path of b)for(const q of path.points)assert.ok(dist(q,r)>=r.r+2.5-1e-6);
 assert.notDeepEqual(a,b);
});

test('wood, metal and path detail use supplied PBR maps and hubs contain separately colored, animated pennants',()=>{
 const spec=CIRCUITS.find(c=>c.id==='vineyard'),track=makeCircuitRoute(spec),near=(x,z)=>nearest(track,x,z),ground=(x,z)=>near(x,z).y;
 const group=new T.Group(),wood=new T.Texture(),metal=new T.Texture(),sand=new T.Texture(),rock=new T.Texture();
 const activity=createCircuitActivity(group,track,spec,{near,ground,mobile:true,landTextures:{wood,metal,sand,rock}});
 assert.ok(activity.hubs.length>=8);assert.ok(activity.stats.balloons>=1);
 assert.equal(group.getObjectByName('Roadside activity baked wood').material.map,wood);
 assert.equal(group.getObjectByName('Roadside activity baked ground').material.map,sand);
 assert.equal(group.getObjectByName('Roadside activity baked stone').material.map,rock);
 assert.equal(group.getObjectByName('Roadside activity cyl|metal|moving').material.map,metal);
 const pennants=group.getObjectByName('Roadside activity pennant|flagCloth|moving');assert.ok(pennants.count>=activity.hubs.length*5);
 const color=new T.Color(),colors=new Set();for(let i=0;i<pennants.count;i++){pennants.getColorAt(i,color);colors.add(color.getHex());}assert.ok(colors.size>=3);
 const old=Array.from(pennants.instanceMatrix.array.slice(0,pennants.count*16));activity.update(1.42);assert.deepEqual(Array.from(pennants.instanceMatrix.array.slice(0,pennants.count*16)),old);const shader={uniforms:{},vertexShader:'#include <begin_vertex>'};pennants.material.onBeforeCompile(shader,{});assert.match(shader.vertexShader,/dmWindWeight/);assert.ok(pennants.geometry.attributes.dmWindWeight.array.includes(0));
 assert.equal(activity.stats.batches<=18,true);
});
