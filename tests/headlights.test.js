import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {headlightPose,createHeadlights,HEADLIGHT_CONFIG,headlightFanFrame,headlightFanStrength,headlightSurfaceStrength} from '../src/headlights.js';
import fs from 'node:fs';
import {composeVehicleFrames} from '../src/vehicle-presentation.js';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {routePose} from '../src/race-engine.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {tuneRoadSurface} from '../src/road-surface.js';
import {createSeasonResponse} from '../src/weather-detail.js';
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('moving low beams originate at the GT3 front and follow its actual yaw',()=>{
 const a=headlightPose({x:3,y:7,z:5,yaw:0});
 near(a.position.x,3);near(a.position.z,5+HEADLIGHT_CONFIG.mountZ);
 assert.ok(a.target.z>a.position.z+10&&a.target.y<a.position.y);
 const b=headlightPose({x:3,y:7,z:5,yaw:Math.PI/2});
 assert.ok(b.position.x>4.5&&b.target.x>b.position.x+10);near(b.position.z,5);
});
test('low beam follows sprung pitch and elevation, not the camera or velocity direction',()=>{
 const c={x:5,y:19,z:4,yaw:0,grade:.2,pitch:.03,bank:.08,roll:.02};
 const a=headlightPose(c);assert.ok(a.position.y>19.6);const flat=headlightPose({...c,grade:0,bank:0,roll:0,pitch:0});assert.ok(a.target.y-a.position.y>flat.target.y-flat.position.y,'aim follows the road inclination');
 const lower=headlightPose({...c,y:7});near(a.position.y-lower.position.y,12);near(a.target.y-lower.target.y,12);
 const side=headlightPose({...c,vx:32,vz:0});near(side.target.z,a.target.z);
});
test('paired shadowless headlights on normal grid, bounded maximum grid, zero daylight lights',()=>{
 const scene=new T.Scene(),system=createHeadlights(scene,10);
 const cars=Array.from({length:5},(_,i)=>({x:i*3,y:7,z:2,yaw:.15*i}));
 system.update(cars);assert.equal(system.activeCount,0);
 system.setNight(true,cars);assert.equal(system.activeCount,10);
 assert.ok(system.beams.slice(0,10).every(l=>l.isSpotLight&&!l.castShadow&&l.intensity>0&&l.intensity<=64&&l.distance>=20));
 const old=system.beams[0].position.clone();cars[0].x+=2;system.update(cars);near(system.beams[0].position.x-old.x,2);
 system.setEconomy(true);system.update(cars);assert.equal(system.activeCount,6);system.setEconomy(false);system.update(cars.slice(0,1));assert.equal(system.activeCount,2);
 system.update(Array.from({length:10},(_,i)=>({x:i,y:7,z:2,yaw:0})));assert.equal(system.activeCount,12);
 system.setNight(false,cars);assert.equal(system.activeCount,0);assert.ok(system.beams.every(l=>!l.visible));
});
test('night hemisphere fill is dimmed and daylight returns exactly',()=>{
 const scene=new T.Scene(),hemi=new T.HemisphereLight(0xb7d7ff,0x3f4a30,.79);scene.add(hemi);
 const response=createSeasonResponse(scene);const day=hemi.intensity;response.setWeather('night');
 assert.ok(hemi.intensity<day*.25);response.setWeather('sun');near(hemi.intensity,day);assert.equal(hemi.color.getHex(),0xb7d7ff);
});


function lensMesh(file){
 const b=fs.readFileSync(new URL('../assets/runtime/'+file,import.meta.url)),len=b.readUInt32LE(12),json=JSON.parse(b.subarray(20,20+len)),bin=28+len;
 const primitive=json.meshes[0].primitives.find(p=>json.materials[p.material].name==='Runtime Restored clear light lens');
 function attr(id,n){
  const a=json.accessors[id],v=json.bufferViews[a.bufferView],off=bin+(a.byteOffset||0)+(v.byteOffset||0),bytes=a.componentType===5123?2:4,arr=a.componentType===5126?new Float32Array(a.count*n):a.componentType===5123?new Uint16Array(a.count*n):new Uint32Array(a.count*n);
  for(let i=0;i<a.count;i++)for(let k=0;k<n;k++){const q=off+i*(v.byteStride||bytes*n)+k*bytes;arr[i*n+k]=a.componentType===5126?b.readFloatLE(q):a.componentType===5123?b.readUInt16LE(q):b.readUInt32LE(q);}return new T.BufferAttribute(arr,n);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',attr(primitive.attributes.POSITION,3));g.setIndex(attr(primitive.indices,1));return new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
}
test('Paired sources are measured from the actual clear-lens surfaces in all four GLBs at the real .84 car scale',()=>{
 const c={x:4,y:12,z:7,yaw:-1.14,grade:.14,surfaceGrade:.17,roadYaw:-.6,pitch:.017,bank:.03,roll:.01,heave:.005},body=new T.Matrix4();composeVehicleFrames(c,new T.Matrix4(),body,new T.Vector3(.84,.84,.84));
 const inv=body.clone().invert();
 for(const file of ['gt3-high.glb','gt3-far.glb','gt3-medium.glb','gt3-distant.glb']){
  const lens=lensMesh(file);lens.updateMatrixWorld(true);
  for(const side of [-1,1]){
   const source=headlightPose(c,new T.Vector3(),new T.Vector3(),HEADLIGHT_CONFIG,side).position.applyMatrix4(inv),ray=new T.Raycaster(source,new T.Vector3(0,0,-1),0,.08);
   const hit=ray.intersectObject(lens,false)[0];assert.ok(hit,file+' source must sit directly before the original lens');
   assert.ok(hit.distance*.84<.045,file+' source within 4.5cm of lens');
  }
 }
 const f=headlightFanFrame(c),a=headlightPose(c,new T.Vector3(),new T.Vector3(),HEADLIGHT_CONFIG,-1).position,b=headlightPose(c,new T.Vector3(),new T.Vector3(),HEADLIGHT_CONFIG,1).position;
 near(f.origin.distanceTo(a.clone().lerp(b,.5)),0,1e-8);
});
test('Low-beam fan begins just under both lenses, merges smoothly in front, retains a long tail, rejects other deck heights',()=>{
 for(const side of [-1,1]){
  let previous=0;for(let f=0;f<=25;f+=.05){
   const value=headlightFanStrength(side*(HEADLIGHT_CONFIG.mountX+.045*f),-.57,f);
   assert.ok(Number.isFinite(value)&&value>=0);assert.ok(Math.abs(value-previous)<.24,'smooth spatial transition');previous=value;
   if(f>.28&&f<18)assert.ok(value>.08,'continuously lit forward lane, no detached blob at '+f);
  }
 }
 assert.ok(headlightFanStrength(0,-.57,4)>.3);assert.equal(headlightFanStrength(0,-.57,-1),0);
 assert.equal(headlightFanStrength(.571,-.57,25.5),0);assert.equal(headlightFanStrength(0,3.8,5),0);assert.equal(headlightFanStrength(0,-4,5),0);
 const car={x:-1,y:12,z:17,yaw:Math.PI*.8,roadYaw:Math.PI*.75,surfaceGrade:.13,bank:.04,pitch:.022,roll:.018};
 const frame=headlightFanFrame(car),up=new T.Vector3().crossVectors(frame.forward,frame.right);
 const point=frame.origin.clone().addScaledVector(frame.right,.6).addScaledVector(up,-.55).addScaledVector(frame.forward,3);
 near(headlightSurfaceStrength(point,frame),headlightFanStrength(.60,-.55,3),1e-7);
});
test('Surface fan uses real road shaders, retains bridge/wear/atmosphere composition and no extra draws or maps',()=>{
 const scene=new T.Scene(),track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
 const road=new T.MeshStandardMaterial({name:'Scanned asphalt',map:new T.Texture()}),mesh=new T.Mesh(new T.PlaneGeometry(8,20),road);tuneRoadSurface(mesh,track);scene.add(mesh);
 const system=createHeadlights(scene,10),before=scene.children.length;assert.equal(system.installReceivers(),1);assert.equal(system.installReceivers(),1);assert.equal(scene.children.length,before);
 createSeasonResponse(scene);createBridgeVisibility(scene,track);
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};road.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/roadFrame/);assert.match(shader.vertexShader,/dmBridgePos/);assert.match(shader.vertexShader,/dmHeadlightWorld/);
 assert.match(shader.fragmentShader,/dmLowBeamFan/);assert.match(shader.fragmentShader,/dmBridgeCoverage/);assert.match(shader.fragmentShader,/diffuseColor.rgb\*vec3\(1.03,.965,.84\)/);
 assert.equal(shader.uniforms.dmHeadlightCount.value,0);system.setNight(true,[{x:1,y:2,z:3,yaw:1}]);assert.equal(shader.uniforms.dmHeadlightCount.value,1);
 const old=shader.uniforms.dmHeadlightOrigin.value[0].clone();system.update([{x:3,y:2,z:3,yaw:1}]);near(shader.uniforms.dmHeadlightOrigin.value[0].x-old.x,2);
 system.setNight(false);assert.equal(shader.uniforms.dmHeadlightCount.value,0);assert.equal(system.activeCount,0);
});


test('Elevated roadway and shoulders receive beams, but structural underside/girders/columns never receive the fan',()=>{
 const root=new T.Scene(),setup=(name,matname)=>{const mesh=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial({name:matname}));mesh.name=name;root.add(mesh);return mesh;};
 const deck=setup('Elevated crossing road deck','Scanned asphalt'),shoulder=setup('Elevated crossing shoulder','Cast grey slab upper shoulder'),under=setup('Elevated bridge slab underside and fascias','Cast grey slab engineered concrete bridge'),girder=setup('Steel longitudinal bridge girder','Cast grey slab steel deck girders'),pier=setup('Concrete bridge piers','Cast grey slab engineered concrete bridge');
 const h=createHeadlights(root);assert.equal(h.installReceivers(),2);
 for(const o of [deck,shoulder])assert.equal(o.material.userData.dmHeadlightReceiver,true);
 for(const o of [under,girder,pier])assert.notEqual(o.material.userData.dmHeadlightReceiver,true);
 const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};shoulder.material.onBeforeCompile(s);
 assert.match(s.fragmentShader,/transformNormalByInverseViewMatrix\(nonPerturbedNormal,viewMatrix\).y/);
});


test('Actual nine generated V30 worlds receive the fan on every drivable layer including mixed dirt, never engineered underside/girders/piers',()=>{
 const textures=Object.fromEntries(['grass','rock','sand','detail','erosion'].map(k=>[k,new T.Texture()]));let roads=0,excluded=0,mixed=0;
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec),scene=new T.Scene();
  createCircuitWorld(scene,track,spec,{landTextures:textures,scan:{map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()},roadProbe:{field:new T.Texture(),detail:new T.Texture()}});
  const h=createHeadlights(scene,10);h.installReceivers();let perCircuit=0;
  scene.traverse(o=>{
   if(!o.isMesh||!o.material)return;const mat=o.material;
   if(/Complete drivable closed course|Elevated crossing road deck|continuous graded road shoulder|elevated crossing shoulder/i.test(o.name)){
    roads++;perCircuit++;assert.equal(mat.userData.dmHeadlightReceiver,true,spec.id+' '+o.name);
    const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};mat.onBeforeCompile(s);
    assert.match(s.fragmentShader,/dmLowBeamFan/);
    if(o.geometry.attributes.dirtSector){mixed++;assert.ok(s.uniforms.dmDirtScan);assert.match(s.fragmentShader,/dmEarth/);}
   }
   if(/bridge slab underside|bridge girder|bridge piers|pier capitals/i.test(o.name)){excluded++;assert.notEqual(mat.userData.dmHeadlightReceiver,true,spec.id+' '+o.name);}
  });
  assert.ok(perCircuit>=3);assert.ok(h.receiverCount>=perCircuit);
 }
 assert.ok(roads>=27&&excluded>0&&mixed>0);
});
test('Actual separated V30 circuits reject the other road level in both directions as a car approaches each crossing',()=>{
 let checks=0;
 for(const spec of CIRCUITS.slice(1)){
  const track=makeCircuitRoute(spec);
  for(const span of track.crossings||[])for(const [branch,other] of [['upper','lower'],['lower','upper']])for(const d of [1,2,4,6,10,14,20]){
   const car=routePose(track,span[branch]-d*track.n/track.length),otherPoint=routePose(track,span[other]);
   const f=headlightFanFrame(car);
   assert.equal(headlightSurfaceStrength(new T.Vector3(otherPoint.x,otherPoint.y,otherPoint.z),f),0,spec.id+' '+branch+' '+d+' metres');
   checks++;
  }
 }
 assert.ok(checks>=14);
});

test('night crash/respawn repeatedly reuses the warmed Three light-count variant, with identical active light values and no shadow allocations',async()=>{
 const {WebGLLights}=await import('three/src/renderers/webgl/WebGLLights.js');
 const scene=new T.Scene(),h=createHeadlights(scene),gpu=WebGLLights(),camera=new T.PerspectiveCamera(47,16/9,.15,420);
 camera.position.set(8,22,19);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const cars=Array.from({length:5},(_,i)=>({id:i,x:i*4,z:i*2,y:7,yaw:i*.23,grade:.09,bank:.03}));
 function state(){scene.updateMatrixWorld(true);const visible=h.beams.filter(l=>l.visible);gpu.setup(visible);gpu.setupView(visible,camera);return gpu.state;}
 h.setNight(true,cars);let s=state(),version=s.version;assert.equal(s.spot.length,10);assert.equal(h.shaderSlotCount,10);assert.equal(h.activeCount,10);
 for(let i=0;i<150;i++){
  const active=cars.filter((_,j)=>(i+j*3)%7>1);h.update(active,cars.length);s=state();
  assert.equal(s.version,version,'actual WebGLLights must not invalidate program topology');
  assert.equal(s.spot.length,10);assert.equal(s.spotShadow.length,0);assert.equal(s.spotShadowMap.length,0);
  const count=active.length,pairs=Math.min(count,12-count,count);assert.equal(h.activeCount,count+pairs);assert.equal(h.uniforms.dmHeadlightCount.value,count);
  let k=0;for(const [j,c] of active.entries())for(const side of (j<pairs?[-1,1]:[0])){
   const l=h.beams[k++],expected=headlightPose(c,new T.Vector3(),new T.Vector3(),HEADLIGHT_CONFIG,side);
   near(l.position.distanceTo(expected.position),0);near(l.target.position.distanceTo(expected.target),0);
   near(l.intensity,HEADLIGHT_CONFIG.intensity*(j<pairs?1:1.35));
   near(l.angle,HEADLIGHT_CONFIG.angle+(j<pairs?0:.045));
  }
  for(const l of h.beams.slice(k,10)){assert.equal(l.intensity,0);assert.equal(l.castShadow,false);assert.ok(l.position.length()>1000);assert(l.position.distanceTo(l.target.position)>.5);}
  for(const u of s.spot.slice(k))assert.deepEqual(u.color.toArray(),[0,0,0]);
 }
 // Adaptive economy never introduces a new shader variant during the race.
 h.setEconomy(true);h.update(cars,cars.length);s=state();assert.equal(h.activeCount,6);assert.equal(h.shaderSlotCount,10);assert.equal(s.version,version);
 h.setEconomy(false);h.update(cars,cars.length);s=state();assert.equal(h.activeCount,10);assert.equal(s.version,version);
 // Intentional solo/grid setup may release or grow the warmed shader slots.
 h.update(cars.slice(0,1),1);s=state();assert.equal(s.spot.length,2);assert.notEqual(s.version,version);
 h.setNight(false,cars);s=state();assert.equal(s.spot.length,0);assert.equal(h.activeCount,0);assert.equal(h.uniforms.dmHeadlightCount.value,0);
 h.setEconomy(true);h.setNight(true,cars);s=state();assert.equal(s.spot.length,6,'explicit economy starts with original low shader budget');
});
