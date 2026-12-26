import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
globalThis.ProgressEvent ||= class ProgressEvent{constructor(type,options){this.type=type;Object.assign(this,options);}};
const dir=new URL('../assets/runtime/',import.meta.url);
const parse=async f=>{const b=fs.readFileSync(new URL(f,dir));return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
test('Exported high detail GT3 has five functional original shape groups, far model only for distance',async()=>{
 let h=await parse('gt3-high.glb'),l=await parse('gt3-far.glb');const meta=JSON.parse(fs.readFileSync(new URL('gt3.json',dir)));
 assert.equal(meta.source_faces,meta.high_faces);assert.ok(meta.source_faces>230000);assert.ok(meta.far_faces<meta.source_faces*.3);
 for(let p of ['body','front-left','front-right','rear-left','rear-right']){assert.ok(h.scene.getObjectByName(p));assert.ok(l.scene.getObjectByName(p+'-far'));}
 const box=new T.Box3().setFromObject(h.scene),size=box.getSize(new T.Vector3());assert.ok(size.x>1.9&&size.x<2.1&&size.z>4.4&&size.z<4.7);
});
test('All seven authored runtime GLBs decode and carry required terrain, foliage, ocean and waterfall geometry',async()=>{
 for(const f of ['hero-course.glb','hero-props.glb','hero-water.glb','hero-ocean.glb','hero-botanical.glb','hero-botanical-far.glb']){
  const g=await parse(f);let count=0,vertexColors=0,uv=0;g.scene.traverse(o=>{if(o.isMesh){count++;assert.ok(o.geometry.attributes.position.count>=3);assert.ok(o.geometry.attributes.normal);if(o.geometry.attributes.color)vertexColors++;if(o.geometry.attributes.uv)uv++;}});assert.ok(count>0);if(f==='hero-course.glb'||f==='hero-ocean.glb')assert.ok(vertexColors>0);if(f==='hero-water.glb')assert.ok(uv>0);}
 const meta=JSON.parse(fs.readFileSync(new URL('hero-scene.json',dir)));assert.equal(Object.values(meta.trees).flat().length,270);assert.equal(meta.waterfall_paths.length,2);assert.ok(meta.waterfall_paths.every(p=>p.length>90));
});
test('Distance-only GT3 meshes preserve separate wheel groups and outer dimensions',async()=>{
 const original=(await parse('gt3-high.glb')).scene, distant=(await parse('gt3-distant.glb')).scene;
 for(const part of ['body','front-left','front-right','rear-left','rear-right'])assert.ok(distant.getObjectByName(part+'-far'));
 const size=o=>new T.Box3().setFromObject(o).getSize(new T.Vector3());
 const vs=size(original),ds=size(distant);for(const a of ['x','y','z'])assert.ok(Math.abs(vs[a]-ds[a])/vs[a]<.035);
 const tris=o=>{let n=0;o.traverse(x=>{if(x.isMesh)n+=(x.geometry.index?.count||x.geometry.attributes.position.count)/3;});return n;};
 assert.ok(tris(distant)<tris(original)*.045);
});
test('Distant botanical prototypes retain seven species and less than 7% of original triangles',async()=>{
 const o=(await parse('hero-botanical.glb')).scene,d=(await parse('hero-botanical-distant.glb')).scene;
 assert.equal(d.children.length,7);
 const tris=o=>{let n=0;o.traverse(x=>{if(x.isMesh)n+=(x.geometry.index?.count||x.geometry.attributes.position.count)/3;});return n;};
 assert.ok(tris(d)<tris(o)*.07);
});
const meshNamed=(s,text)=>{let found;s.traverse(o=>{if(o.isMesh&&o.material?.name?.includes(text))found=o;});return found;};
test('Ambient-occlusion bake keeps all terrain vertices and only darkens vertex colors',async()=>{
 const a=meshNamed((await parse('hero-course.glb')).scene,'Hero terrain vertex color').geometry;
 const b=meshNamed((await parse('hero-course-ao.glb')).scene,'Hero terrain vertex color').geometry;
 assert.deepEqual(a.attributes.position.array,b.attributes.position.array);assert.deepEqual(a.index.array,b.index.array);
 let darkened=0;for(let i=0;i<a.attributes.color.array.length;i++){assert.ok(b.attributes.color.array[i]<=a.attributes.color.array[i]+1e-6);if(b.attributes.color.array[i]<a.attributes.color.array[i]-.001)darkened++;}assert.ok(darkened>1000);
});
test('Ocean bathymetry keeps the authored water mesh and includes shallow and deep samples',async()=>{
 const a=meshNamed((await parse('hero-ocean.glb')).scene,'Depth tinted animated ocean').geometry,b=meshNamed((await parse('hero-ocean-depth.glb')).scene,'Depth tinted animated ocean').geometry;
 assert.deepEqual(a.attributes.position.array,b.attributes.position.array);assert.deepEqual(a.index.array,b.index.array);
 const c=b.attributes.color;let shallows=0,deep=0;for(let i=0;i<c.count;i++){const x=c.getX(i);assert.ok(x>=0&&x<=1);if(x<.35)shallows++;if(x>.99)deep++;}assert.ok(shallows>1000&&deep>1000);
});
test('Seven distinct rock variants are compact, angular geometry',async()=>{
 const g=await parse('crag-variants.glb');assert.equal(g.scene.children.length,7);
 for(const o of g.scene.children){assert.ok(o.geometry.index.count/3<550);assert.ok(o.geometry.index.count/3>30);}
});
test('Grounding changes only the Y translations of floating rock nodes, not their geometry',()=>{
 function doc(f){const a=fs.readFileSync(new URL(f,dir));return JSON.parse(a.subarray(20,20+a.readUInt32LE(12)).toString());}
 const a=doc('hero-props.glb'),b=doc('hero-props-grounded.glb');assert.deepEqual(a.meshes,b.meshes);assert.deepEqual(a.accessors,b.accessors);
 let changed=0;for(let i=0;i<a.nodes.length;i++){const aa=structuredClone(a.nodes[i]),bb=structuredClone(b.nodes[i]);if(aa.translation?.[1]!==bb.translation?.[1]){assert.ok(bb.translation[1]<aa.translation[1]);aa.translation[1]=bb.translation[1];changed++;}assert.deepEqual(aa,bb);}assert.ok(changed>0);
});
test('Leaf clusters are reproducible and retain finite spherical normals',async()=>{
 const {leafCards}=await import('../src/foliage.js');const src=meshNamed((await parse('hero-botanical.glb')).scene,'Leaf shade 0').geometry;
 const a=leafCards(src,.095,1541),b=leafCards(src,.095,1541);assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
 assert.ok(a.index.count/3<src.index.count/3*.25);assert.ok(a.attributes.normal.array.every(Number.isFinite));assert.ok(a.attributes.uv.count>0);
});
test('Medium GT3 LOD preserves all five original part slots for full-pack racing',async()=>{
 const h=(await parse('gt3-high.glb')).scene,m=(await parse('gt3-medium.glb')).scene;
 for(const part of ['body','front-left','front-right','rear-left','rear-right'])assert.ok(m.getObjectByName(part+'-far'));
 const count=o=>{let n=0;o.traverse(c=>{if(c.isMesh)n+=c.geometry.index.count/3;});return n;};
 assert.ok(count(m)<count(h)*.105);
 const a=new T.Box3().setFromObject(h).getSize(new T.Vector3()),b=new T.Box3().setFromObject(m).getSize(new T.Vector3());
 for(const k of ['x','y','z'])assert.ok(Math.abs(a[k]-b[k])/a[k]<.04);
});
