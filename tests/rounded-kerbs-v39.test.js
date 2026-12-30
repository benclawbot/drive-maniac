import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,RAMP,JUMP_LANDING,rampElevation} from '../src/race-engine.js';
import {KERB_PROFILE,KERB_WIDTH_SCALE,KERB_FINISH,kerbRuns,kerbGeometryData,makeKerbGeometry} from '../src/rounded-kerbs.js';
const hero=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));hero.stuntGap=true;
const tracks=[['cascade',hero],...CIRCUITS.slice(1).map(s=>[s.id,makeCircuitRoute(s)])];
test('all ten circuits retain exactly the original lane-facing toe, with 35% less painted width',()=>{
 assert.equal(KERB_WIDTH_SCALE,.65);
 for(const [id,t] of tracks){for(const r of kerbRuns(t)){
  assert.equal(r.inner,t.width*.5-.50,id+' original toe');
  const oldWidth=r.name==='circuit'?1.39:.72;
  assert(Math.abs((r.outer-r.inner)/oldWidth-.65)<1e-10,id+' narrow width');
  if(r.name==='circuit'&&!t.stuntGap){assert.equal(r.start,0);assert.equal(r.end,t.n);}
 }}
 const r=kerbRuns(hero);
 assert.deepEqual(r.map(x=>[x.name,x.start,x.end]),[['circuit',JUMP_LANDING.end,RAMP.start],['launch',RAMP.start,RAMP.end],['landing',JUMP_LANDING.start,JUMP_LANDING.end]]);
});
test('elliptical dome is symmetric, strictly convex and preserves glossy enamel/crown height',()=>{
 const arc=KERB_PROFILE.slice(1,-1);
 assert.equal(arc.length,9);assert.equal(arc[4][0],.5);assert.equal(arc[4][1],.219);
 for(let i=0;i<arc.length;i++){assert(Math.abs(arc[i][0]+arc.at(-1-i)[0]-1)<1e-6);assert(Math.abs(arc[i][1]-arc.at(-1-i)[1])<1e-6);}
 const slopes=[];for(let i=1;i<arc.length;i++)slopes.push((arc[i][1]-arc[i-1][1])/(arc[i][0]-arc[i-1][0]));
 for(let i=1;i<slopes.length;i++)assert(slopes[i]<slopes[i-1], 'flat crown or non-convex transition');
 assert(KERB_FINISH.clearcoat>.9&&KERB_FINISH.roughness<.4);
});
test('narrow domes on all generated closed courses remain road aligned, with unchanged geometry count',()=>{
 for(const [id,t] of tracks){
  const groups=kerbGeometryData(t),far=kerbGeometryData(t,{detail:'far'});
  let total=0,low=0;
  for(let col=0;col<2;col++){
   const d=groups[col],g=makeKerbGeometry(d),pos=g.attributes.position;
   total+=g.index.count/3;low+=far[col].indices.length/3;
   assert(g.boundingSphere.radius>0);
   assert.equal(d.blocks.length,far[col].blocks.length);
   for(const b of d.blocks){
    assert(b.rings[0]>b.start&&b.rings.at(-1)<b.end);
    const r=Math.floor(b.rings.length*.5),u=b.rings[r],q=routePose(t,u),ix=b.base+r*KERB_PROFILE.length;
    const lat=k=>(pos.getX(ix+k)-q.x)*q.nx+(pos.getZ(ix+k)-q.z)*q.nz;
    assert(Math.abs(lat(0)*b.side-b.inner)<.00006,id+' exact inner curb');
    assert(Math.abs(lat(10)*b.side-b.outer)<.00006,id+' exact outer curb');
    const crownLat=lat(5);const h=pos.getY(ix+5)-routePose(t,u,crownLat).y-rampElevation(u,t);
    assert(h>0&&h<=.2192,id+' crown');
   }
  }
  assert(low<total*.82,id+' far LOD budget');
  // Same profile vertex counts as V38 and identical block/ring counts.
  assert.equal(KERB_PROFILE.length,11);
  assert(total<100000,id+' geometry budget '+total);
 }
});
test('Cascade ramp retains complete top support from asphalt toe to the existing outer housing',()=>{
 for(const r of kerbRuns(hero).filter(x=>x.name!=='circuit')){
  const supportOuter=hero.width*.5+.22;assert(r.outer<supportOuter);assert(Math.abs(supportOuter-r.outer-.252)<1e-8);
 }
 const main=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.match(main,/quad\(side,point\(i,sign\*edge,\.020\),point\(i\+1,sign\*edge,\.020\),point\(i\+1,sign\*outer,\.020\),point\(i,sign\*outer,\.020\)\);/);
});
