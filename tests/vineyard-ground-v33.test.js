import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {vineRowGeometry} from '../src/roadside-corridor.js';

for(const mobile of [true,false])test('Golden Harvest '+(mobile?'mobile':'desktop')+' crops use continuous textured terrain, no separate soil panels',()=>{
 const spec=CIRCUITS.find(x=>x.id==='vineyard'),track=makeCircuitRoute(spec),scene=new T.Scene(),tex=new T.Texture();
 const world=createCircuitWorld(scene,track,spec,{mobile,foliage:tex,landTextures:{rock:tex,sand:tex,grass:tex,biomeBase:tex,biomeAccent:tex},scan:{map:tex,normalMap:tex,roughnessMap:tex}});
 assert.equal(scene.getObjectByName('Cultivated vineyard earth beds'),undefined);
 const cropMeshes=[];
 scene.traverse(o=>{if(o.isMesh&&/^Roadside (?:vine|fieldvine|wheat|fieldwheat) LOD/.test(o.name))cropMeshes.push(o);});
 assert.ok(cropMeshes.length>=4,'crop geometry is retained');
 assert.ok(world.stats.corridor.planned>3000,'crop and roadside density retained');
 assert.ok(world.terrain.material.map,'continuous textured terrain retained');
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>\n#include <worldpos_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>\n#include <normal_fragment_maps>'};
 world.terrain.material.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/float furrow=/);
 assert.match(shader.fragmentShader,/fieldPatch\*furrow/);
 assert.match(shader.fragmentShader,/sWeight=max\(sWeight,furrow/);
 assert.match(shader.fragmentShader,/spacing=mix\(3.2,3.1,wheat\)/);
 assert.match(shader.fragmentShader,/crossRow=dot\(local,rowNormal\)-.85\*sin\(alongRow\*\.12\+phase\)/);
 const leaf=scene.getObjectByName('Roadside vineleaves LOD0');assert.ok(leaf?.material.map&&leaf.material.alphaTest>.2,'close leaves must alpha-cut the real atlas');
});

for(const high of [true,false])test('grapevine '+(high?'near':'far')+' geometry is an elevated narrow canopy with actual trunks and stakes',()=>{
 const g=vineRowGeometry(high);g.computeBoundingBox();const b=g.boundingBox;
 assert.ok(b.min.y>=-.001&&b.max.y>1.2&&b.max.y<1.7);assert.ok(b.max.z-b.min.z>2.7&&b.max.x-b.min.x<1.25);
 assert.ok(g.attributes.color&&g.attributes.normal&&g.index.count/3<190);
 const p=g.attributes.position;let under=0;for(let i=0;i<p.count;i++)if(p.getY(i)<.1)under++;assert.ok(under<20,'only slender trunks and stakes touch the ground');
});
