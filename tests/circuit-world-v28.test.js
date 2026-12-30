import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {starterCircuit,validateCustomCircuit} from '../src/circuit-editor.js';
const texture=new T.Texture();
const scan={map:texture,normalMap:texture,roughnessMap:texture,normalScale:new T.Vector2(.68,.68)};
const landTextures={sand:texture,grass:texture,rock:texture};
function terrainSampler(terrain){
 const a=terrain.geometry.attributes.position,N=132,row=N+1,x0=a.getX(0),z0=a.getZ(0),dx=(a.getX(N)-x0)/N,dz=(a.getZ(a.count-1)-z0)/N;
 return (x,z)=>{const u=(x-x0)/dx,v=(z-z0)/dz,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,idx=j*row+i,y0=a.getY(idx),y1=a.getY(idx+1),y2=a.getY(idx+row),y3=a.getY(idx+row+1);
 return f+g<=1?y0+(y1-y0)*f+(y2-y0)*g:y3+(y2-y3)*(1-f)+(y1-y3)*(1-g)};
}
test('built-in themes all valid editor routes',()=>{for(const v of CIRCUITS)assert.ok(validateCustomCircuit(starterCircuit(v.id,'theme')).ok,v.id);});
for(const spec of CIRCUITS.slice(1))test(spec.id+' builds physically coherent textured 3D scenery',()=>{
 const t=makeCircuitRoute(spec),scene=new T.Scene(),w=createCircuitWorld(scene,t,spec,{scan,landTextures,foliage:texture}),ground=terrainSampler(w.terrain),a=w.road.geometry.attributes.position;
 assert.equal(a.count,5000);let maxTerrain=-Infinity;
 for(let i=0;i<t.n;i++)for(let k=0;k<5;k++){
  const p=t.samples[i],l=t.width*(-.5+.25*k),x=p.x+l*p.nx,y=p.y+l*p.bank,z=p.z+l*p.nz,j=i*5+k;
  assert.ok(Math.abs(a.getX(j)-x)<1e-5&&Math.abs(a.getY(j)-y)<1e-5&&Math.abs(a.getZ(j)-z)<1e-5);
  maxTerrain=Math.max(maxTerrain,ground(x,z)-y);assert.ok(w.road.geometry.attributes.normal.getY(j)>.85,'road normals face upward');
 }
 assert.ok(maxTerrain<-.06,'terrain intersects driveable road');
 const closures=w.group.children.filter(o=>o.name==='Roadside embankment closure');assert.equal(closures.length,2);
 const counts={draw:0,tri:0};scene.traverse(o=>{if(o.isMesh){counts.draw++;counts.tri+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.count||1);assert.ok(o.material.isMaterial);}});
 // V32 adds landmark fittings, botanical banks and viewing hubs. This
 // legacy desktop fixture counts every mesh, including culled/empty LODs.
 // Measured maximum: 97 mesh objects and 657,968 nominal triangles.
 // Keep a narrow structural margin; V30 and camera QA retain separate visible limits.
 assert.ok(counts.draw<105&&counts.tri<680000);
 assert.ok(w.terrain.material.map&&w.road.material.map);
 const water=w.group.children.find(o=>o.name===spec.biome+' animated water');
 if(water)assert.ok(water.position.y<Math.min(...t.samples.map(p=>p.y-Math.abs(p.bank)*t.width*.5)));
 w.update(1.7);w.setWeather('rain');w.update(2);w.setWeather('snow');
 console.log(spec.id,counts.draw,counts.tri,'terrain clearance',(-maxTerrain).toFixed(3));
});
test('flat wide custom coastal course stays above water',()=>{
 const spec={...starterCircuit('island','oval'),points:starterCircuit('island','oval').points.map(([x,z])=>[x,z,0]),width:12};
 const track=makeCircuitRoute(spec),world=createCircuitWorld(new T.Scene(),track,spec,{scan,landTextures,foliage:texture}),water=world.group.children.find(o=>o.name==='island animated water');
 assert.ok(water.position.y<Math.min(...track.samples.map(p=>p.y-Math.abs(p.bank)*track.width*.5))-.1);
});
