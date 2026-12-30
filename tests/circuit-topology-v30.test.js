import test from 'node:test';
import assert from 'node:assert/strict';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {projectHeroRoute} from '../src/hero-route.js';
import {routePose} from '../src/race-engine.js';
import {carContact} from '../src/vehicle-collision.js';
const tau=Math.PI*2,wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),gap=(a,b,n)=>Math.min(Math.abs(a-b),n-Math.abs(a-b));
const routes=CIRCUITS.filter(c=>c.id!=='cascade').map(s=>[s,makeCircuitRoute(s)]);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function curveMetrics(t){
 const headings=t.samples.map((p,i)=>Math.atan2(t.samples[(i+1)%t.n].x-p.x,t.samples[(i+1)%t.n].z-p.z));
 let radius=Infinity,maxGrade=0,turning=0,maxGridYaw=0,step=t.length/t.n;
 for(let i=0;i<t.n;i++){
  const a=t.samples[(i+t.n-3)%t.n],p=t.samples[i],b=t.samples[(i+3)%t.n],k=Math.abs((p.x-a.x)*(b.z-p.z)-(p.z-a.z)*(b.x-p.x));
  radius=Math.min(radius,dist(a,p)*dist(p,b)*dist(a,b)/(2*Math.max(k,1e-8)));
  maxGrade=Math.max(maxGrade,Math.abs(t.samples[(i+1)%t.n].y-p.y)/dist(t.samples[(i+1)%t.n],p));
  turning+=Math.abs(wrap(headings[(i+1)%t.n]-headings[i]));
  if(i>=130-24/step&&i<=130)maxGridYaw=Math.max(maxGridYaw,Math.abs(wrap(headings[i]-headings[130])));
 }
 return {radius,maxGrade,turning,maxGridYaw};
}
function exactCrossing(a,b,c,d){
 const dx=b.x-a.x,dz=b.z-a.z,ex=d.x-c.x,ez=d.z-c.z,k=dx*ez-dz*ex;
 if(Math.abs(k)<1e-8)return false;
 const t=((c.x-a.x)*ez-(c.z-a.z)*ex)/k,u=((c.x-a.x)*dz-(c.z-a.z)*dx)/k;return t>=0&&t<1&&u>=0&&u<1;
}
test('nine detailed, longer authored layouts have substantial curves rather than a perimeter ring; three crests apiece',()=>{
 assert.equal(routes.length,9);
 assert.equal(new Set(routes.map(([,t])=>Math.round(t.length))).size>=7,true);
 for(const [s,t] of routes){
  const m=curveMetrics(t);assert.ok(t.length>=1000&&t.length<=1450,s.id+' length');
  assert.ok(m.radius>=t.width*.5+2,s.id+' safe radius '+m.radius);
  assert.ok(m.maxGrade<=.24,s.id+' max grade '+m.maxGrade);
  assert.ok(m.turning>2.0*tau,s.id+' meaningful cumulative curvature '+m.turning);
  assert.ok(m.maxGridYaw<.62,s.id+' start grid is too curved: '+m.maxGridYaw);
  assert.equal(t.n,1000);assert.equal(t.stunts.length,3);
  // Equal stations continue to match race integration and spline projection.
  for(let i=0;i<t.n;i++)assert.ok(Math.abs(dist(t.samples[i],t.samples[(i+1)%t.n])-t.length/t.n)<.025,s.id+' sample '+i);
  console.log(s.name,Math.round(t.length)+'m','radius '+m.radius.toFixed(2)+'m','grade '+(m.maxGrade*100).toFixed(1)+'%','turn '+Math.round(m.turning*180/Math.PI)+'°','grid yaw '+Math.round(m.maxGridYaw*180/Math.PI)+'°')
 }
});
test('exact geometry contains five legal grade-separated crossings across four circuits including two city flyovers',()=>{
 let total=0,tracks=0;
 for(const [s,t] of routes){
  const xs=t.crossings;let exact=0;
  if(xs.length){tracks++;total+=xs.length;}
  const step=t.length/t.n;
  for(let i=0;i<t.n;i++)for(let j=i+Math.ceil(28/step);j<t.n;j++){
   if(gap(i,j,t.n)*step<28)continue;
   const a=t.samples[i],b=t.samples[(i+1)%t.n],c=t.samples[j],d=t.samples[(j+1)%t.n];
   if(exactCrossing(a,b,c,d))exact++;
  }
  assert.equal(exact,xs.length,s.id+' unmarked crossing');
  for(const x of xs){
   assert.ok(x.clearance>=5.9&&x.sinAngle>=.58);
   assert.ok(x.start<x.upper&&x.upper<x.end&&x.lowerStart<x.lower&&x.lower<x.lowerEnd);
   assert.ok((x.end-x.start)*step*x.sinAngle>=t.width+6);
   assert.ok(gap(x.upper,x.lower,t.n)>75);
   assert.ok(Math.abs(routePose(t,x.upper).y-routePose(t,x.lower).y-x.clearance)<1e-6);
   for(const st of t.stunts){assert.ok(st.end<x.start||st.start>x.end);assert.ok(st.end<x.lowerStart||st.start>x.lowerEnd);}
  }
  // Non-neighbor road centerlines must leave room for both full roads. The
  // only exception is a marked, verified vertically-separated crossover.
  for(let i=0;i<t.n;i+=2)for(let j=i+Math.ceil(28/step);j<t.n;j+=2){
   if(gap(i,j,t.n)*step<28)continue;
   const a=t.samples[i],b=t.samples[j],d=dist(a,b);if(d>=t.width+1.4)continue;
   const cross=xs.find(x=>(gap(i,x.upper,t.n)*step<20&&gap(j,x.lower,t.n)*step<20)||(gap(j,x.upper,t.n)*step<20&&gap(i,x.lower,t.n)*step<20));
   assert.ok(cross&&Math.abs(a.y-b.y)>5.0,s.id+' unseparated close route sections '+i+' '+j);
  }
 }
 assert.equal(total,5);assert.equal(tracks,4);assert.equal(routes.find(([s])=>s.id==='neon')[1].crossings.length,2);
});
test('global altitude projection and local arc projection choose the correct roadway, and crossing cars do not collide',()=>{
 for(const [s,t] of routes)for(const c of t.crossings){
  const upper=routePose(t,c.upper),lower=routePose(t,c.lower);
  assert.ok(dist(upper,lower)<1e-6);
  assert.equal(carContact(upper,lower),null);
  for(const [expected,height] of [[c.upper,c.upperY],[c.lower,c.lowerY]]){
   const global=projectHeroRoute(t,c.x,c.z,{altitude:height});assert.ok(gap(global.progress,expected,t.n)<.1,s.id+' altitude snap');
   const local=projectHeroRoute(t,c.x,c.z,{previousIndex:expected,window:22});assert.ok(gap(local.progress,expected,t.n)<.1,s.id+' arc snap');
   for(const offset of [-5,-2,0,2,5])for(const lateral of [-2.5,0,2.5]){
    const p=routePose(t,expected+offset,lateral),q=projectHeroRoute(t,p.x,p.z,{previousIndex:expected+offset,altitude:p.y,window:22});
    assert.ok(gap(q.progress,expected+offset,t.n)<1.5,s.id+' nearby branch snap');assert.ok(Math.abs(q.height-p.y)<.25,s.id+' nearby projected altitude');
   }
  }
 }
});
test('grade-separated authored layouts keep the editor single-level geometry separate',()=>{
 for(const [s] of routes){
  assert.ok(Array.isArray(s.editorPoints));
  const t=makeCircuitRoute({...s,id:'custom-fixture',points:s.editorPoints,stuntCount:2});
  assert.equal(t.crossings.length,0);assert.equal(t.stunts.length,2);assert.ok(t.length<600,s.id+' editor starter preserved');
 }
});
