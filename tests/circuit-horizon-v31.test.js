import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {createCircuitHorizon,createProceduralCircuitSky,SKY_FRAGMENT,terrainBoundary} from '../src/circuit-horizon.js';
import {AIR_LOOKS} from '../src/atmosphere.js';
import {routePose} from '../src/race-engine.js';
const textures=Object.fromEntries(['grass','rock','sand','detail','erosion'].map(k=>[k,new T.Texture()]));
const scan={map:new T.Texture()},probe={field:new T.Texture(),detail:new T.Texture()};
const built=CIRCUITS.slice(1).map(spec=>{
 const track=makeCircuitRoute(spec),scene=new T.Scene();const world=createCircuitWorld(scene,track,spec,{landTextures:textures,scan,roadProbe:probe,mobile:true});
 const h=createCircuitHorizon(scene,track,spec,{terrain:world.terrain,bounds:world.bounds,landTextures:textures,mobile:true});return {spec,track,scene,world,h};
});
const near=(a,b,t=1e-4)=>assert.ok(Math.abs(a-b)<t,`${a} vs ${b}`);
const vec=(a,i)=>[a.getX(i),a.getY(i),a.getZ(i)];

test('All nine horizon terrains are real triangles, exactly stitch every perimeter vertex/normal/color/UV/facies with the same material',()=>{
 let samples=0;
 for(const {spec,world,h} of built){
  const base=world.terrain.geometry,g=h.mesh.geometry,bd=terrainBoundary(world.terrain);
  assert.equal(h.mesh.material,world.terrain.material,spec.id);
  for(let i=0;i<bd.indices.length;i++){
   for(const name of ['position','normal','color','dmTerrainFacies'])assert.deepEqual(vec(g.attributes[name],i),vec(base.attributes[name],bd.indices[i]),spec.id+' '+name+' edge '+i);
   near(g.attributes.uv.getX(i),base.attributes.uv.getX(bd.indices[i]));near(g.attributes.uv.getY(i),base.attributes.uv.getY(bd.indices[i]));samples++;
  }
  const p=g.attributes.position;for(let i=0;i<p.count;i++)assert.ok(Math.max(Math.abs(p.getX(i)-bd.cx)-bd.rx,Math.abs(p.getZ(i)-bd.cz)-bd.rz)>-.0001);
  for(let i=0;i<g.index.count;i+=3){
   const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2),ax=p.getX(b)-p.getX(a),az=p.getZ(b)-p.getZ(a),bx=p.getX(c)-p.getX(a),bz=p.getZ(c)-p.getZ(a);
   assert.ok(az*bx-ax*bz>0,spec.id+' every triangle is an upward receiving surface');
  }
  assert.ok(h.recommendedFar>1800);assert.ok(h.stats.triangles<60000,spec.id+' mobile horizon budget');assert.ok(h.stats.batches<=10);
 }
 assert.equal(samples,9*528);
});
test('Actual geometry height sampler has no gaps and distant trees/buildings are grounded outside each playable terrain',()=>{
 let checks=0,trees=0,cities=0;
 const m=new T.Matrix4(),pos=new T.Vector3(),scale=new T.Vector3(),quat=new T.Quaternion();
 for(const {spec,h} of built){
  const bd=h.surface.boundary,p=h.mesh.geometry.attributes.position,rows=bd.edges.length;
  for(let r=1;r<h.surface.rings.length;r++)for(let i=0;i<rows;i+=17){const k=r*rows+i,x=p.getX(k),z=p.getZ(k),y=h.heightAt(x,z);assert.notEqual(y,null,spec.id+' ring hole');near(y,p.getY(k),.0005);checks++;}
  h.root.traverse(o=>{if(!o.isInstancedMesh)return;
   for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.decompose(pos,quat,scale);
    assert.ok(Math.max(Math.abs(pos.x-bd.cx)-bd.rx,Math.abs(pos.z-bd.cz)-bd.rz)>=19,spec.id+' horizon must not overlap playable terrain');
    const y=h.heightAt(pos.x,pos.z);assert.notEqual(y,null);
    if(/grove/.test(o.name)){near(pos.y+.045,y,.001);trees++;}
    if(/tower districts/.test(o.name)){near(pos.y-scale.y*.5,y,.001);cities++;}
   }
  });
 }
 assert.ok(checks>3800&&trees>1000&&cities>100);
});
test('Distant land mass differentiates real alpine peaks, rolling hills and coast/port islands',()=>{
 const heights={};
 for(const {spec,h} of built){const p=h.mesh.geometry.attributes.position;let lo=Infinity,hi=-Infinity;for(let i=0;i<p.count;i++){lo=Math.min(lo,p.getY(i));hi=Math.max(hi,p.getY(i));}heights[spec.id]=[lo,hi];}
 assert.ok(heights.alpine[1]>150);assert.ok(heights.vineyard[1]>22&&heights.vineyard[1]<80);assert.ok(heights.rainforest[1]>60);assert.ok(heights.canyon[1]>80);assert.ok(heights.neon[1]<6);assert.ok(heights.docks[0]<-2);assert.ok(heights.island[0]<-2);
});
test('Coastal ocean extends beyond exact shore water footprint with identical water shader, no transparent rectangle or seam',()=>{
 for(const id of ['docks','island']){
  const {scene,h}=built.find(x=>x.spec.id===id),source=scene.getObjectByName(id+' animated water'),outer=h.root.getObjectByName('Continuous distant ocean extension');
  assert.ok(outer);assert.equal(outer.material,source.material);
  source.updateWorldMatrix(true,false);source.geometry.computeBoundingBox();const b=source.geometry.boundingBox.clone().applyMatrix4(source.matrixWorld),p=outer.geometry.attributes.position;
  for(let i=0;i<4;i++){near(p.getY(i),(b.min.y+b.max.y)*.5);assert.ok(Math.min(Math.abs(p.getX(i)-b.min.x),Math.abs(p.getX(i)-b.max.x))<.001);assert.ok(Math.min(Math.abs(p.getZ(i)-b.min.z),Math.abs(p.getZ(i)-b.max.z))<.001);}
  assert.ok(h.stats.water);assert.equal(outer.geometry.index.count,24);
 }
});
test('Actual chase-orbit ray coverage extends seamlessly beyond former terrain rectangle at all supported zoom/elevation ranges',()=>{
 let extended=0,checked=0;const raycaster=new T.Raycaster();
 for(const {spec,track,world,h} of built){
  world.terrain.updateMatrixWorld(true);h.mesh.updateMatrixWorld(true);
  for(const station of [23,211,477,789,973]){
   const q=routePose(track,station),target=new T.Vector3(q.x,q.y+.76,q.z);
   for(const [elev,zoom,angle] of [[.38,.4,.4],[.38,2.2,1.8],[.65,2.2,3.4],[1.53,.4,4.8],[1.53,2.2,5.8]]){
    const d=22*zoom,c=new T.PerspectiveCamera(47,1.85,.15,h.recommendedFar);c.position.copy(target).add(new T.Vector3(Math.cos(elev)*Math.sin(angle)*d,Math.sin(elev)*d,Math.cos(elev)*Math.cos(angle)*d));c.lookAt(target);c.updateMatrixWorld(true);
    for(const [x,y] of [[0,0],[.95,-.91],[-.95,-.91],[.95,.62],[-.95,.62],[0,.62]]){
     raycaster.setFromCamera(new T.Vector2(x,y),c);if(raycaster.ray.direction.y>=-.07)continue;
     raycaster.near=.15;raycaster.far=h.recommendedFar;
     const expected=(c.position.y+12)/-raycaster.ray.direction.y;if(expected>h.recommendedFar*.58)continue;
     const hits=raycaster.intersectObjects([world.terrain,h.mesh],false);
     assert.ok(hits.length,spec.id+' grounded view ray has no empty edge');checked++;
     if(hits[0].object===h.mesh)extended++;
    }
   }
  }
 }
 assert.ok(checked>800&&extended>0,`checked ${checked}, extended ${extended}`);
});
test('Procedural sky retains HDRI for reflections only and responds to weather, clouds and night without photographs',()=>{
 const scene=new T.Scene(),hdr=new T.Texture();scene.background=hdr;scene.environment=hdr;
 const sky=createProceduralCircuitSky(scene);assert.equal(scene.background,null);assert.equal(scene.environment,hdr);
 const m=sky.sky.material,u=m.uniforms;
 assert.equal(m.depthWrite,false);assert.equal(m.depthTest,true);assert.equal(sky.sky.frustumCulled,false);
 assert.doesNotMatch(SKY_FRAGMENT,/sampler2D|samplerCube|texture2D|textureCube/);
 for(const w of ['sun','rain','snow','night']){sky.setWeather(w);assert.equal(u.dmSkyHorizon.value.getHex(),AIR_LOOKS[w].color);assert.equal(u.dmSkyNight.value,w==='night'?1:0);}
 sky.update(10);assert.equal(u.dmSkyTime.value,10);sky.update(14);assert.equal(u.dmSkyTime.value,14);
 assert.match(m.vertexShader,/mat3\(viewMatrix\)/);assert.match(m.vertexShader,/gl_Position=clip.xyww/);assert.match(m.fragmentShader,/skyFbm/);assert.match(m.fragmentShader,/starUV/);
});
