import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as T from 'three';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,RAMP,JUMP_LANDING,inJumpGap,rampElevation} from '../src/race-engine.js';
import {KERB_PROFILE,KERB_SECTORS,KERB_FINISH,kerbBlocks,kerbGeometryData,makeKerbGeometry,makeKerbMaterial,createRoundedKerbs,hideAuthoredKerbs} from '../src/rounded-kerbs.js';
import {createBridgeVisibility} from '../src/bridge-visibility.js';
import {createSeasonResponse} from '../src/weather-detail.js';
import {addAtmosphere} from '../src/atmosphere.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));track.stuntGap=true;
const data=kerbGeometryData(track),geoms=data.map(makeKerbGeometry),M=KERB_PROFILE.length;
test('two static color batches of closed rounded blocks cover only the original regular/ramp/landing spans',()=>{
 let tri=0;for(const g of geoms)tri+=g.index.count/3;
 assert.ok(tri<80000,tri);assert.equal(kerbBlocks(track).length,542);
 for(const side of [-1,1]){
  const seq=kerbBlocks(track).filter(b=>b.side===side);
  for(const [name,min,max] of [['circuit',79,960],['launch',960,994],['landing',13,79]]){
   const blocks=seq.filter(b=>b.name===name);assert.equal(blocks[0].start,min);assert.equal(blocks.at(-1).end,max);
   for(let i=0;i<blocks.length;i++){const b=blocks[i];assert.ok(b.rings.every(p=>!inJumpGap(p)));assert.ok(b.rings[0]>b.start&&b.rings.at(-1)<b.end);
    if(i){assert.equal(blocks[i-1].end,b.start);assert.notEqual(blocks[i-1].color,b.color);}
   }
  }
 }
});
test('every segment retains correct signed lane envelope, true ramp/grade/bank and raised smooth cross-section',()=>{
 for(let group=0;group<2;group++){
  const g=geoms[group],d=data[group],p=g.attributes.position,n=g.attributes.normal;let checked=0,maximum=0;
  for(const b of d.blocks){
   for(let ring=0;ring<b.rings.length;ring++){
    const u=b.rings[ring],c=routePose(track,u);
    for(let k=0;k<M;k++){
     const ix=b.base+ring*M+k,x=p.getX(ix),y=p.getY(ix),z=p.getZ(ix);
     const lateral=(x-c.x)*c.nx+(z-c.z)*c.nz;
     assert.ok(lateral*b.side>=b.inner-.00003&&lateral*b.side<=b.outer+.00003);
     const rise=y-(routePose(track,u,lateral).y+rampElevation(u));assert.ok(rise>=-.0181&&rise<=.2191,JSON.stringify({b:b.name,rise}));
     maximum=Math.max(rise,maximum);checked++;
     assert.ok(Math.abs(Math.hypot(n.getX(ix),n.getY(ix),n.getZ(ix))-1)<1e-5);
    }
   }
  }
  assert.ok(checked>18000&&maximum>.215);
 }
});
test('all top triangles and end cap normals point outward; all blocks are watertight, no degenerate triangles',()=>{
 for(let group=0;group<2;group++){
  const g=geoms[group],d=data[group],p=g.attributes.position,n=g.attributes.normal;
  const vec=i=>new T.Vector3().fromBufferAttribute(p,i),norm=i=>new T.Vector3().fromBufferAttribute(n,i);
  let i0=0;
  for(const b of d.blocks){
   const R=b.rings.length,dir=vec(b.base+M).sub(vec(b.base)).normalize(),edges=new Map();
   for(let r=1;r<R-1;r++)for(let k=4;k<=7;k++)assert.ok(n.getY(b.base+r*M+k)>.2);
   for(let j=0;j<2;j++)assert.ok(norm(b.base+R*M+j).dot(dir)*(j?1:-1)>.4,'bad cap normal');
   for(let i=i0;i<i0+b.indexCount;i+=3){
    let a=g.index.getX(i),c=g.index.getX(i+1),e=g.index.getX(i+2);
    assert.ok(new T.Vector3().crossVectors(vec(c).sub(vec(a)),vec(e).sub(vec(a))).length()>.000001);
    for(let [x,y] of [[a,c],[c,e],[e,a]]){const key=x<y?x+','+y:y+','+x;edges.set(key,(edges.get(key)||0)+1);}
   }
   assert.ok([...edges.values()].every(v=>v===2),'open block shell');
   i0+=b.indexCount;
  }
  assert.equal(i0,g.index.count);
 }
});
test('the original flat curbs are hidden, glossy dielectrics weather correctly and exact branch cutaways + atmosphere compose',()=>{
 const root=new T.Scene(),old=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({name:'Curb red'}));
 root.add(old);assert.equal(hideAuthoredKerbs(root),1);assert.equal(old.visible,false);
 const {group,setWeather}=createRoundedKerbs(root,track);assert.equal(group.children.length,KERB_SECTORS);
 const material=group.children[0].levels[0].object.children[0].material;assert.equal(material.metalness,0);assert.ok(material.clearcoat>.8&&material.roughness<.4&&material.clearcoatRoughness<.14);
 setWeather('rain');assert.ok(material.roughness<KERB_FINISH.roughness);
 setWeather('snow');assert.ok(material.roughness>KERB_FINISH.roughness&&material.clearcoat<.3);
 setWeather('sun');
 createSeasonResponse(root);createBridgeVisibility(root,track);addAtmosphere(root);
 const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};material.onBeforeCompile(s);
 assert.match(s.vertexShader,/kerbArc/);assert.match(s.fragmentShader,/#define DM_BRANCH_ROAD/);
 assert.match(s.fragmentShader,/if\(dmPass<\.008/);assert.match(s.fragmentShader,/dmAirAmount/);
 assert.match(s.fragmentShader,/wxCoverage/);assert.equal(material.transparent,false);assert.equal(material.depthWrite,true);
});
test('spatially culled far LOD remains rounded, co-located and cheaper, with full detail near the driver',()=>{
 const low=kerbGeometryData(track,{detail:'far'}),ft=low.reduce((a,d)=>a+d.indices.length/3,0);
 assert.ok(ft<geoms.reduce((a,g)=>a+g.index.count/3,0)*.72);
 for(let c=0;c<2;c++){assert.equal(low[c].blocks.length,data[c].blocks.length);for(let j=0;j<low[c].blocks.length;j++){
  const a=low[c].blocks[j],b=data[c].blocks[j];assert.equal(a.start,b.start);assert.equal(a.end,b.end);assert.equal(a.inner,b.inner);assert.equal(a.outer,b.outer);assert.equal(a.rings[0],b.rings[0]);assert.equal(a.rings.at(-1),b.rings.at(-1));
 }}
 for(const d of low){
  const g=makeKerbGeometry(d),p=g.attributes.position,n=g.attributes.normal;
  const v=i=>new T.Vector3().fromBufferAttribute(p,i);let start=0;
  for(const b of d.blocks){
   const R=b.rings.length,M=(b.vertexCount-2)/R,dir=v(b.base+M).sub(v(b.base)).normalize(),edges=new Map();
   for(let cap=0;cap<2;cap++)assert.ok(new T.Vector3().fromBufferAttribute(n,b.base+R*M+cap).dot(dir)*(cap?1:-1)>.4);
   for(let i=start;i<start+b.indexCount;i+=3){
    const a=g.index.getX(i),c=g.index.getX(i+1),e=g.index.getX(i+2);
    assert.ok(new T.Vector3().crossVectors(v(c).sub(v(a)),v(e).sub(v(a))).length()>.000001);
    for(const [x,y] of [[a,c],[c,e],[e,a]]){const key=x<y?x+','+y:y+','+x;edges.set(key,(edges.get(key)||0)+1);}
   }
   assert.ok([...edges.values()].every(c=>c===2));start+=b.indexCount;
  }
 }
 const scene=new T.Scene(),{group}=createRoundedKerbs(scene,track);scene.updateMatrixWorld(true);
 const cam=new T.PerspectiveCamera(47,16/9,.15,420),q=routePose(track,325);
 cam.position.set(q.x,q.y+22*Math.sin(.655),q.z-22*Math.cos(.655));cam.lookAt(q.x,q.y,q.z);cam.updateMatrixWorld(true);
 for(const lod of group.children)lod.update(cam);
 assert.equal(group.children[2].getCurrentLevel(),0,'near curve must keep all high detail');
 assert.ok(group.children.some(l=>l.getCurrentLevel()===1),'distant sectors use a coarse level');
});
