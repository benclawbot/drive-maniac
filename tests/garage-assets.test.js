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
 assert.deepEqual(manifest.vehicles.map(v=>v.id),ids);
 let sum=0,triangles=0;
 for(const car of manifest.vehicles){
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
 const html=readFileSync('dist/index.html','utf8'),main=readFileSync('src/main.js','utf8');
 for(const id of ['garageOpen','garageModel','garagePresets','garageApply','garageThumb','garageSelection','advancedSettings','advancedOpen','garageLiveryBadge'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.equal(LIVERY_PRESETS.length,10);assert.match(main,/show\('garagePanel'\)/);
 assert.match(main,/garageConfig\.model/);
 assert.match(main,/alternateParts&&c\.id===physicalRace\.playerIndex/);
});
