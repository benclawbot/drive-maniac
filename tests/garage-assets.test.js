import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {garageParts,releaseGarageParts} from '../src/garage-vehicle.js';
import {createGarageLiveryController,normalizeGarageConfig,LIVERY_PRESETS} from '../src/garage-livery.js';
import {headlightPose,headlightFanFrame} from '../src/headlights.js';
const root='assets/runtime/garage/';
const manifest=JSON.parse(readFileSync(root+'manifest.json','utf8'));
test('all six exact Rally World cars, embedded source textures, original wheels, protected paint and licenses',()=>{
 const ids=['subaru','audi','toyota','hyundai','bmw','ferrari'];
 assert.deepEqual(manifest.vehicles.map(v=>v.id),[...ids,'supra']);
 let sum=0,triangles=0;
 for(const car of manifest.vehicles.filter(v=>ids.includes(v.id))){
  const data=readFileSync(root+car.file);sum+=data.length;
  assert.equal(data.length,car.bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'),car.sha256);
  assert.equal(data.toString('ascii',0,4),'glTF');
  const json=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
  const names=json.scenes[json.scene||0].nodes.map(i=>json.nodes[i].name);
  assert.deepEqual(names,['body','front-left','front-right','rear-left','rear-right']);
  assert.ok(car.paintMaterials.length||car.paintMask);
  if(car.paintMask)assert.equal(readFileSync(root+car.paintMask).subarray(1,4).toString(),'PNG');
  assert.ok(car.license&&car.sourceURL&&car.author);
  assert.ok(Math.abs(car.dimensions[2]-4.4)<.001);
  assert.ok(car.headlights.every(p=>p[2]>0));
  assert.equal(readFileSync(root+car.id+'-thumb.jpg').readUInt16BE(0),0xffd8);
  triangles+=car.triangles;
 }
 assert.ok(sum<45e6);assert.equal(triangles,1000131);
});
test('selected player parts keep source geometry, wheel pivots, and paint/trim distinct',()=>{
 const source=new T.Group(),body=new T.Group();body.name='body';source.add(body);
 const original=new T.MeshStandardMaterial({color:0x7c2fca});original.name='paint';
 const trim=new T.MeshStandardMaterial({color:0x222222});trim.name='trim';
 const geo=new T.BoxGeometry(1,1,3),paintMesh=new T.Mesh(geo,original),trimMesh=new T.Mesh(new T.BoxGeometry(.3,.4,.8),trim);
 paintMesh.position.y=.6;body.add(paintMesh,trimMesh);
 const wheel=new T.Group();wheel.name='front-left';wheel.position.set(-.8,.3,1.1);source.add(wheel);
 wheel.add(new T.Mesh(new T.BoxGeometry(.2,.4,.4),trim));
 const engine=createGarageLiveryController(normalizeGarageConfig({model:'ferrari',preset:'shards'}));
 const {parts}=garageParts(source,engine,{imported:true,paintMaterials:['paint']});
 assert.equal(parts.length,3);assert.equal(parts[0].bindings.length,1);assert.equal(parts[1].bindings.length,0);assert.equal(parts[2].bindings.length,0);
 assert.deepEqual(parts[2].pivot.toArray(),[-.8,.3,1.1]);
 assert.equal(parts[0].batch.geometry.attributes.position.array.length,geo.attributes.position.array.length);
 assert.equal(geo.getAttribute('dmGaragePlayer'),undefined);assert.equal(parts[0].materials[0].color.getHex(),original.color.getHex());
 assert.equal(parts[0].bindings[0].attribute.array[0],1);
 releaseGarageParts(parts);
});
test('Rally World headlamps mount at measured lens locations rather than GT3 positions',()=>{
 for(const car of manifest.vehicles){
  const p={x:0,y:0,z:0,yaw:0,headlightMount:car.headlights.map(a=>a.map(n=>n*.84))};
  for(const side of [-1,1]){const pose=headlightPose(p,new T.Vector3(),new T.Vector3(),undefined,side),lens=p.headlightMount.find(a=>Math.sign(a[0])===side);
   assert.ok(Math.abs(pose.position.x-lens[0])<1e-6);assert.ok(Math.abs(pose.position.z-lens[2]-.015)<1e-6);
  }
  const fan=headlightFanFrame(p);assert.ok(fan.origin.z>1);
 }
});
test('menu discloses advanced controls and offers all ten patterns and real car chooser',()=>{
 const html=readFileSync('dist/game.html','utf8'),main=readFileSync('src/main.js','utf8');
 for(const id of ['garageOpen','garageModel','garagePresets','garageApply','garageThumb','garageSelection','advancedSettings','advancedOpen','garageLiveryBadge'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.equal(LIVERY_PRESETS.length,10);assert.match(main,/show\('garagePanel'\)/);
 assert.match(main,/garageConfig\.model/);
 assert.match(main,/alternateParts&&c\.id===physicalRace\.playerIndex/);
});
test('authentic Supra #34 is selectable, retains all seven source textures and five articulated groups',()=>{
 const v=manifest.vehicles.find(x=>x.id==='supra'),bytes=readFileSync(root+v.file),json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),v.sha256);
 assert.equal(bytes.length,v.bytes);assert.ok(bytes.length<15.5e6);
 assert.equal(v.author,'TRINIKZ');assert.equal(v.license,'CC BY-NC 4.0');assert.equal(v.lockedLivery,true);
 assert.deepEqual(json.scenes[0].nodes.map(i=>json.nodes[i].name),['body','front-left','front-right','rear-left','rear-right']);
 assert.equal(json.images.length,7);assert.ok(json.images.every(x=>Number.isInteger(x.bufferView)));
 assert.equal(json.materials.length,38);assert.ok(json.materials.find(m=>m.name==='PAINTMAIN').pbrMetallicRoughness.baseColorTexture);
 assert.ok(json.materials.find(m=>m.name==='REDLIGHT').extensions.KHR_materials_emissive_strength.emissiveStrength>0);
 const triangles=json.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+json.accessors[p.indices].count/3,0);
 assert.equal(triangles,298720);assert.equal(v.triangles,triangles);assert.equal(v.draws,63);
 assert.ok(Math.abs(v.dimensions[2]-4.4)<1e-8);assert.ok(Math.abs(v.bounds[0][1])<1e-9);
 for(const node of json.nodes.slice(1,5)){
  const key=node.name;assert.deepEqual(node.translation,v.wheelPivots[key]);assert.ok(node.children.length>=6);
  const axis=v.wheelAxes[key],r=v.wheelRadii[key];assert.ok(Math.abs(Math.hypot(...axis)-1)<1e-8);assert.ok(axis[0]>.97);
  assert.ok(r>.29&&r<.39);assert.equal(Math.sign(node.translation[2]),key.startsWith('front')?1:-1);
 }
 const c=normalizeGarageConfig({model:'supra',preset:'shards',base:'#FF0000',raceNumber:7});
 assert.equal(c.model,'supra');assert.equal(c.preset,'original');assert.equal(c.raceNumber,34);assert.equal(c.base,'#55524D');
 assert.equal(readFileSync(root+'supra-thumb.jpg').readUInt16BE(0),0xffd8);
});
