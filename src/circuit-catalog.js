// Authored nested switchbacks, serpentine loops and grade-separated flyovers.
// The original Cascade Cove course and legacy editor starter layouts are retained.
import {CatmullRomCurve3,Vector3} from 'three';
const define=(id,name,description,weather,biome,points,opts={})=>Object.freeze({id,name,description,weather,biome,points,...opts});
export const CIRCUITS=Object.freeze([
 define('cascade','Cascade Cove','Ocean cliffs · elevated crossover · waterfall jump','sun','cascade',null),
 define('alpine','Glacier Pass','High mountain terraces · five nested switchbacks · snowbound descents','snow','alpine',[[-103.2,-83,2],[-44.5,-88,6],[26.7,-86,12],[83.7,-80,18],[104.1,-63,20],[93.5,-39,20],[40.0,-36,18],[-25.8,-39,14],[-46.3,-23,12],[-37.4,-4,12],[-4.5,4,13],[52.5,4,17],[91.7,10,20],[105.9,30,22],[90.8,51,21],[42.7,49,17],[-15.1,52,12],[-37.4,71,10],[-22.2,92,8],[36,91,5],[90,94,3],[112,112,2],[94,135,2],[48,140,2],[-34.7,128,1],[-99.7,107,0],[-117.5,65,0],[-116.6,-25,0]],{width:10,seed:177,authoredTopology:true,stuntCount:3,editorPoints:[[-72,-38,6.02],[-27,-55,9.46],[33,-62,16.34],[74,-38,22.36],[68,-7,21.50],[43,8,15.48],[39,30,12.90],[34,49,11.18],[12,63,8.60],[-38,50,3.44],[-77,18,3.44]]}),
 define('neon','Neon Midnight','Midnight city interchange · two grade-separated flyovers · tight hairpins','night','neon',[[-108.0,-68.4,1],[-60.3,-78.3,1],[-16.2,-67.5,1],[23.4,-39.6,1],[58.5,-10.8,1],[89.1,19.8,1],[112.5,47.7,1],[99.9,70.2,1],[75.6,67.5,1],[58.5,45.0,1],[24.3,23.4,1],[2.7,27.9,1],[-11.7,50.4,1],[5.4,72.0,1],[36.0,83.7,1],[84.6,103.5,1],[131.4,84.6,1],[143.1,36.0,1],[130.5,-26.1,1],[82.8,-45.9,1],[46.8,-52.2,1],[5.4,-31.5,1],[-38.7,0.9,1],[-72.0,20.7,1],[-95.4,35.1,1],[-106.2,18.0,1],[-99.0,-4.5,1],[-76.5,-18.0,1],[-56.7,-13.5,1],[-38.7,3.6,1],[-45.9,31.5,1],[-73.8,59.4,1],[-100.8,72.0,1],[-131.4,57.6,1],[-139.5,20.7,1],[-134.1,-22.5,1],[-126.9,-51.3,1]],{width:11,seed:81,authoredTopology:true,stuntCount:3,editorPoints:[[-80,-48,0],[-23,-48,0],[25,-18,0],[75,-18,0],[88,11,0],[57,56,0],[5,62,0],[-34,37,0],[-55,12,0],[-88,2,0]],bridges:true}),
 define('vineyard','Golden Harvest','Golden terraced vineyards · winding infield · asphalt and farm gravel','sun','vineyard',[[-104.88,-72.2,2],[-61.75,-95.0,4],[4.27,-93.1,8],[69.35,-82.65,8],[101.46,-59.85,5],[98.89,-34.2,4],[63.46,-25.65,4],[21.95,-46.55,6],[-16.91,-41.8,9],[-36.38,-20.9,10],[-16.91,0.0,10],[25.36,2.85,11],[67.64,16.15,10],[86.26,40.85,8],[65.93,60.8,5],[29.64,57.95,3],[-6.74,38.0,5],[-48.16,33.25,8],[-69.35,49.4,8],[-57.47,74.1,8],[-19.47,89.3,7],[33.25,90.25,6],[84.55,94.05,5],[107.35,110.2,4],[89.3,131.1,4],[38.0,137.75,4],[-43.98,119.7,3],[-96.42,93.1,2],[-107.35,42.75,2],[-87.97,9.5,2],[-74.38,-19.0,2],[-91.29,-39.9,2],[-112.48,-32.3,2]],{width:10,seed:419,authoredTopology:true,stuntCount:3,editorPoints:[[-76,-26,4],[-48,-61,9],[15,-62,12],[68,-43,5],[84,1,3],[57,39,8],[12,56,13],[-16,28,12],[-64,50,7],[-83,13,3]],surface:'mixed'}),
 define('rainforest','Rainforest Run','Crossing elevated rainforest route · rain and gravel · wet hairpins','rain','rainforest',[[-98.4,105.4,3],[-130.3,83.0,4],[-112.3,48.1,5],[-62.2,16.6,6],[-5.5,-15.8,6],[48.6,-48.1,6],[91.2,-82.2,6],[76.5,-106.2,6],[35.5,-110.4,6],[10.6,-91.3,6],[11.6,-62.2,6],[-15.5,-45.6,6],[-43.8,-65.6,6],[-34.4,-94.6,6],[-63.9,-106.2,6],[-98.7,-81.3,5],[-88.5,-44.0,4],[-49.6,-16.6,4],[-1.8,12.4,4],[39.5,41.5,4],[73.9,73.0,4],[57.9,102.9,3],[15.9,114.5,3],[-12.6,96.3,3],[1.3,63.1,3],[-19.5,44.8,3],[-54.9,64.7,3],[-59.8,98.8,3],[-81.4,113.7,3]],{width:10,seed:281,authoredTopology:true,stuntCount:3,editorPoints:[[-77,-34,4],[-47,-65,5],[2,-49,8],[38,-66,11],[72,-40,14],[51,2,5],[83,34,4],[50,65,8],[-10,51,12],[-55,65,9],[-82,24,4]],surface:'mixed',bridges:true}),
 define('canyon','Red Rock Rally','Loose gravel canyon road · mesas · diagonal switchbacks and chicanes','sun','canyon',[[-125,-89,4],[-61,-100,9],[-3,-79,14],[55,-41,18],[100,-33,20],[127,-9,18],[105,15,16],[45,9,12],[7,-13,10],[-35,-12,8],[-61,7,6],[-44,28,7],[11,39,8],[76,60,9],[110,91,10],[85,113,9],[22,124,8],[-52,115,6],[-111,89,4],[-130,42,5],[-110,-18,7],[-85,-39,7],[-92,-64,6],[-119,-53,4],[-139,-65,4]],{width:10.4,seed:942,gravel:true,authoredTopology:true,stuntCount:3,editorPoints:[[-91,-44,7],[-49,-57,12],[7,-27,17],[41,-52,20],[84,-42,25],[93,7,20],[52,15,15],[34,58,8],[-21,65,3],[-64,39,5],[-91,5,6]]}),
 define('docks','Harbour Rush','Quayside chicanes · deep infield hairpins · container-yard straights','sun','docks',[[-102.31,-82.65,0.8],[-49.88,-93.1,0.8],[11.02,-91.2,0.8],[75.24,-86.45,0.8],[106.49,-65.55,0.8],[106.49,-40.85,0.8],[87.97,-26.6,0.8],[40.56,-28.5,0.8],[-5.89,-28.5,0.8],[-21.95,-10.45,0.8],[-6.74,7.6,0.8],[44.84,7.6,0.8],[84.55,16.15,0.8],[102.31,39.9,0.8],[84.55,60.8,0.8],[47.31,63.65,0.8],[18.62,46.55,0.8],[-14.34,44.65,0.8],[-36.38,65.55,0.8],[-18.62,86.45,0.8],[25.36,90.25,0.8],[74.1,89.3,0.8],[111.15,98.8,0.8],[117.8,117.8,0.8],[88.35,137.75,0.8],[16.15,140.6,0.8],[-26.22,123.5,0.8],[-86.26,106.4,0.8],[-112.48,65.55,0.8],[-109.91,2.85,0.8],[-72.67,-21.85,0.8],[-54.15,-46.55,0.8],[-71.06,-63.65,0.8],[-101.46,-52.25,0.8]],{width:11,seed:823,authoredTopology:true,stuntCount:3,editorPoints:[[-94,-39,.8],[-62,-59,.8],[28,-59,.8],[78,-39,.8],[86,0,.8],[53,23,.8],[48,57,.8],[-24,58,.8],[-48,29,.8],[-89,21,.8]]}),
 define('zen','Sakura Gardens','Nested garden spiral · sweeping pagoda bends · hairpin courtyards','sun','zen',[[-128,-70,1],[-96,-105,1],[-43,-113,3],[16,-108,4],[77,-94,6],[113,-64,7],[130,-16,6],[121,34,4],[92,75,3],[49,97,2],[3,98,2],[-37,72,3],[-38,41,4],[-7,23,5],[29,33,6],[64,43,7],[87,15,6],[72,-17,4],[36,-30,3],[-10,-35,2],[-43,-60,2],[-71,-49,1],[-75,-18,1],[-65,12,1],[-92,43,1],[-125,45,1],[-137,12,1],[-136,-35,1]],{width:9.8,seed:376,authoredTopology:true,stuntCount:3,editorPoints:[[-79,-24,1],[-63,-61,3],[-10,-61,7],[16,-32,5],[66,-42,3],[83,-7,2],[67,38,3],[23,55,7],[-20,25,6],[-64,51,2],[-83,17,1]]}),
 define('autumn','Maple Ridge','Asymmetric forest flyover · dirt sections · elevated hillside hairpins','sun','autumn',[[-103.4,-70.6,4],[-91.0,-116.1,5],[-59.7,-122.5,7],[-28.8,-91.2,9],[2.3,-43.7,12],[36.0,4.7,14],[72.6,55.2,15],[109.4,95.7,15],[136.8,66.8,14],[117.4,33.6,13],[76.3,26.7,12],[59.8,-4.6,11],[87.8,-29.5,10],[134.0,-20.3,8],[147.7,-59.5,6],[107.5,-90.4,5],[58.5,-77.3,5],[4.5,-34.7,6],[-39.4,6.6,7],[-79.2,38.9,8],[-114.2,46.6,7],[-124.9,11.6,6],[-104.9,-8.3,5],[-68.2,8.2,5],[-46.5,-4.9,5],[-62.6,-33.6,5],[-97.2,-41.0,5]],{width:10.2,seed:691,authoredTopology:true,stuntCount:3,editorPoints:[[-76,-33,4.20],[-44,-58,6.72],[2,-65,15.96],[58,-48,18.48],[83,-17,14.28],[64,14,7.56],[73,36,5.88],[62,53,4.20],[28,61,2.52],[-3,31,3.36],[-50,57,6.72],[-83,24,7.56]],surface:'mixed',bridges:true}),
 define('island','Lagoon Sprint','Two island lobes · raised coastal crossing · serpentine beaches and gravel','sun','island',[[-121.0,-87.7,2],[-85.4,-109.0,3],[-48.0,-91.4,4],[-9.6,-43.3,5],[27.3,8.6,5],[61.9,64.0,5],[101.9,97.8,6],[122.9,65.8,6],[106.5,32.6,6],[73.7,37.0,6],[50.1,17.8,6],[56.4,-13.6,6],[85.5,-29.6,5],[118.3,-14.2,4],[125.6,-56.6,3],[97.4,-93.8,3],[59.1,-81.5,4],[22.8,-40.4,5],[-14.4,4.0,6],[-49.9,42.9,6],[-89.3,76.6,5],[-122.9,54.8,4],[-134.4,16.0,3],[-106.6,-6.3,3],[-73.0,8.4,3],[-55.7,-12.8,3],[-77.8,-46.0,3],[-117.1,-43.9,3],[-133.4,-65.8,2]],{width:10,seed:529,authoredTopology:true,stuntCount:3,editorPoints:[[-76,-28,3],[-46,-58,5],[12,-52,10],[49,-65,12],[82,-31,6],[68,3,3],[85,30,4],[78,46,5],[51,56,7],[6,57,12],[-30,36,8],[-76,47,5],[-90,12,2]],surface:'mixed',bridges:true})
]);
export function getCircuit(id){return CIRCUITS.find(c=>c.id===id)||CIRCUITS[0];}
export function makeCircuitRoute(spec){
 if(!spec?.points)throw new Error('Cascade uses its original authored route');
 // Resample a centripetal closed spline by planar arc length; equal sample
 // spacing is the contract expected by lap counting, AI and track projection.
 const custom=String(spec.id||'').startsWith('custom-');
 const points=custom?spec.points.filter((p,i,a)=>Math.hypot(p[0]-a[(i+a.length-1)%a.length][0],p[1]-a[(i+a.length-1)%a.length][1])>.04):spec.points;
 if(points.length<3)throw Error('Need three different points');
 const curve=new CatmullRomCurve3(points.map(([x,z,y=.8])=>new Vector3(x,y,z)),true,'centripetal');
 const authored=spec.authoredTopology===true&&!custom;
 const raw=Array.from({length:6000},(_,i)=>curve.getPoint(i/6000));
 const dense=Array.from({length:6001},(_,i)=>{const p=new Vector3();for(let j=-120;j<=120;j+=12)p.add(raw[(i+j+6000)%6000]);return p.multiplyScalar(1/21);});
 const distances=[0];for(let i=1;i<dense.length;i++)distances.push(distances[i-1]+Math.hypot(dense[i].x-dense[i-1].x,dense[i].z-dense[i-1].z));
 let length=distances.at(-1);const n=1000,samples=[];let j=1;
 for(let i=0;i<n;i++){const d=i/n*length;while(distances[j]<d)j++;const t=(d-distances[j-1])/(distances[j]-distances[j-1]),p=dense[j-1].clone().lerp(dense[j],t);samples.push({x:p.x,y:p.y,z:p.z,nx:0,nz:0,bank:0});}
 if(authored)length=smoothByMetres(samples,length,5);
 const roadWidth=spec.width||10;
 if(custom){
  if(!Number.isFinite(length)||length<20)throw Error('Route is too short');
  // Retain the exact saved handles. Only the generated driving ribbon is
  // eased where necessary; a severe hairpin is no longer a save error.
  const target=roadWidth*.5+1.6;
  for(const sigma of [3,5,7,9,12,15,18,20,22,24,26]){
   if(routeMinRadius(samples,length)>=target)break;
   const snapshot=samples.map(p=>({...p})),previousLength=length,topology=findCrossings(samples,length,true).length;
   length=easeCustomBends(samples,length,Math.min(sigma,length*.045),target);
   // Do not erase a figure-eight or one of the user's crossing branches
   // simply to make a hairpin gentler.
   if(findCrossings(samples,length,true).length!==topology){samples.splice(0,n,...snapshot);length=previousLength;break;}
  }
  // Cap steep authored elevation changes only, leaving the plan untouched.
  capCustomGrade(samples,length,.22);
  rotateCustomSeam(samples,length,roadWidth);
 }

 for(let i=0;i<n;i++){const p=samples[i],a=samples[(i+n-1)%n],b=samples[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);p.nx=dz/l;p.nz=-dx/l;const aa=samples[(i+n-12)%n],bb=samples[(i+12)%n];const cross=(p.x-aa.x)*(bb.z-p.z)-(p.z-aa.z)*(bb.x-p.x);p.bank=Math.max(-.055,Math.min(.055,cross*.003));}
 const customBridges=custom?raiseCustomCrossings(samples,length,roadWidth):null;
 const crossings=authored&&spec.bridges?raiseCrossings(samples,length,roadWidth):customBridges?.crossings||[];
 const count=Math.max(0,Math.min(custom?5:authored?4:2,Math.round(Number.isFinite(spec.stuntCount)?spec.stuntCount:2)));
 const level=Math.max(1,Math.min(3,Math.round(Number.isFinite(spec.stuntLevel)?spec.stuntLevel:2)));
 // Preserve legacy two-ramp courses exactly; opt in to the denser, physically
 // spaced placement for larger counts or a different ramp height.
 const stunts=custom&&(count>2||level!==2)?addCustomStuntCrests(samples,length,count,crossings,level):addStuntCrests(samples,length,count,crossings);
 return {samples,length,width:spec.width||10,n,stuntGap:false,id:spec.id,gravel:!!spec.gravel,weather:spec.weather,biome:spec.biome,surface:spec.surface,stunts,crossings,bridgeSpans:custom?mergeBridgeSpans(crossings):crossings,...(custom?{bridgeComplete:customBridges.complete,expectedCrossings:customBridges.expected}:{} )};
}


function routeMinRadius(samples,length){
 const n=samples.length,look=Math.max(1,Math.round(2/(length/n)));let min=Infinity;
 for(let i=0;i<n;i++){
  const a=samples[(i+n-look)%n],p=samples[i],b=samples[(i+look)%n],dx=p.x-a.x,dz=p.z-a.z,ex=b.x-p.x,ez=b.z-p.z,area=Math.abs(dx*ez-dz*ex);
  if(area>1e-8)min=Math.min(min,Math.hypot(dx,dz)*Math.hypot(ex,ez)*Math.hypot(b.x-a.x,b.z-a.z)/(2*area));
 }
 return min;
}
// Gaussian ease limited to the offending bend and a short falloff; long
// straights, the rest of the layout, and saved control points stay put.
function easeCustomBends(samples,length,metres,target){
 const n=samples.length,step=length/n,look=Math.max(1,Math.round(2/step)),bad=[];
 for(let i=0;i<n;i++){
  const a=samples[(i+n-look)%n],p=samples[i],b=samples[(i+look)%n],dx=p.x-a.x,dz=p.z-a.z,ex=b.x-p.x,ez=b.z-p.z,area=Math.abs(dx*ez-dz*ex);
  if(area>1e-8&&Math.hypot(dx,dz)*Math.hypot(ex,ez)*Math.hypot(b.x-a.x,b.z-a.z)/(2*area)<target)bad.push(i);
 }
 if(!bad.length)return length;
 const sigma=metres/step,range=Math.min(n/2|0,Math.ceil(sigma*3.5)),weights=[];
 for(let k=-range;k<=range;k++)weights.push(Math.exp(-.5*(k/sigma)**2));
 const sum=weights.reduce((a,b)=>a+b,0),dense=[];
 for(let i=0;i<n;i++){
  const p=samples[i],near=Math.min(...bad.map(b=>stationGap(i,b,n))),blend=smoothstep(1-near/Math.max(1,sigma*3));
  if(!blend){dense.push({...p});continue;}
  let x=0,y=0,z=0;
  for(let k=-range;k<=range;k++){const q=samples[(i+k+n)%n],w=weights[k+range]/sum;x+=q.x*w;y+=q.y*w;z+=q.z*w;}
  dense.push({x:p.x+(x-p.x)*blend,y:p.y+(y-p.y)*blend,z:p.z+(z-p.z)*blend});
 }
 dense.push(dense[0]);const arc=[0];for(let i=1;i<=n;i++)arc.push(arc[i-1]+Math.hypot(dense[i].x-dense[i-1].x,dense[i].z-dense[i-1].z));
 length=arc[n];let j=1;
 for(let i=0;i<n;i++){const d=i*length/n;while(arc[j]<d)j++;const a=dense[j-1],b=dense[j],u=(d-arc[j-1])/Math.max(1e-8,arc[j]-arc[j-1]);Object.assign(samples[i],{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u});}
 return length;
}
function capCustomGrade(samples,length,grade){
 const n=samples.length,step=length/n*grade;
 for(let k=0;k<2*n;k++){const i=k%n,j=(i+n-1)%n;samples[i].y=Math.min(samples[i].y,samples[j].y+step);}
 for(let k=2*n-1;k>=0;k--){const i=k%n,j=(i+1)%n;samples[i].y=Math.min(samples[i].y,samples[j].y+step);}
}
function rotateCustomSeam(samples,length,width){
 const raw=findCrossings(samples,length,true),n=samples.length,step=length/n;
 if(!raw.length)return;
 const clear=i=>raw.every(c=>{const half=(width*.5+3.2)/(Math.max(.26,c.sin)*step)+3;return stationGap(i,c.a,n)>half&&stationGap(i,c.b,n)>half;});
 if(clear(0))return;
 let best=0;for(let i=1;i<n;i++)if(clear(i)){best=i;break;}if(best)samples.push(...samples.splice(0,best));
}
function mergeBridgeSpans(crossings){
 const out=[];
 for(const s of [...crossings].sort((a,b)=>a.start-b.start)){
  const p=out.at(-1);
  if(p&&s.start<=p.end){p.end=Math.max(p.end,s.end);p.lowerStart=Math.min(p.lowerStart,s.lowerStart);p.lowerEnd=Math.max(p.lowerEnd,s.lowerEnd);p.clearance=Math.min(p.clearance,s.clearance);}
  else out.push({...s});
 }
 return out;
}

// The authored switchbacks receive a short five-metre spatial smoothing pass.
// Resample again by planar distance, preserving exactly 1000 equal stations.
function smoothByMetres(samples,length,metres){
 const n=samples.length,step=length/n,sigma=metres/step,range=Math.ceil(sigma*3.5),weights=[];
 for(let k=-range;k<=range;k++)weights.push(Math.exp(-.5*(k/sigma)**2));
 const sum=weights.reduce((a,b)=>a+b,0),dense=[];
 for(let i=0;i<n;i++){
  let x=0,y=0,z=0;
  for(let k=-range;k<=range;k++){const q=samples[((i+k)%n+n)%n],w=weights[k+range]/sum;x+=q.x*w;y+=q.y*w;z+=q.z*w;}
  dense.push({x,y,z});
 }
 dense.push(dense[0]);const arc=[0];for(let i=1;i<=n;i++)arc.push(arc[i-1]+Math.hypot(dense[i].x-dense[i-1].x,dense[i].z-dense[i-1].z));
 length=arc[n];let j=1;
 for(let i=0;i<n;i++){const d=i*length/n;while(arc[j]<d)j++;const a=dense[j-1],b=dense[j],u=(d-arc[j-1])/(arc[j]-arc[j-1]);Object.assign(samples[i],{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u});}
 return length;
}
const wrapStation=(p,n)=>((p%n)+n)%n;
const stationGap=(a,b,n)=>Math.min(Math.abs(a-b),n-Math.abs(a-b));
const sampleY=(samples,i)=>{i=wrapStation(i,samples.length);const a=Math.floor(i),f=i-a;return samples[a].y+(samples[(a+1)%samples.length].y-samples[a].y)*f;};
const smoothstep=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
// Exact intersection of two centreline segments; non-neighbours only.
// Metadata exposes upper and lower stations, vertical clearance and the actual
// bridge span (wide enough for the other road + its kerbs at the crossing angle).
function findCrossings(samples,length,custom=false){
 const n=samples.length,step=length/n,raw=[],minArc=custom?Math.max(3,step*3):28;
 for(let i=0;i<n;i++){
  const a=samples[i],b=samples[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z;
  for(let j=i+Math.ceil(minArc/step);j<n;j++){
   if(stationGap(i,j,n)*step<minArc)continue;
   const c=samples[j],d=samples[(j+1)%n];
   if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.min(a.x,b.x)>Math.max(c.x,d.x)||Math.max(a.z,b.z)<Math.min(c.z,d.z)||Math.min(a.z,b.z)>Math.max(c.z,d.z))continue;
   const ex=d.x-c.x,ez=d.z-c.z,k=dx*ez-dz*ex;
   if(Math.abs(k)<1e-9)continue;
   const u=((c.x-a.x)*ez-(c.z-a.z)*ex)/k,v=((c.x-a.x)*dz-(c.z-a.z)*dx)/k;
   if(u<0||u>=1||v<0||v>=1)continue;
   const sin=Math.abs(k)/(Math.hypot(dx,dz)*Math.hypot(ex,ez));
   raw.push({a:i+u,b:j+v,x:a.x+u*dx,z:a.z+u*dz,sin});
  }
 }
 return raw;
}
function raiseCrossings(samples,length,width){
 const n=samples.length,step=length/n,raw=findCrossings(samples,length),bridges=[];
 for(const c of raw){
  if(c.sin<.58)throw Error('Unsafe road crossing angle');
  // Prefer later stations as flyovers if both branches have comparable natural
  // height. This keeps the start grid free of unexpected bridge ramps.
  const ay=sampleY(samples,c.a),by=sampleY(samples,c.b),upper=ay>by+3?c.a:c.b,lower=upper===c.a?c.b:c.a;
  const half=(width*.5+3.2)/(c.sin*step),start=Math.floor(upper-half),end=Math.ceil(upper+half),lowerStart=Math.floor(lower-half),lowerEnd=Math.ceil(lower+half);
  if(start<0||end>=n||lowerStart<0||lowerEnd>=n)throw Error('Bridge spans cross a route seam; rotate authored points');
  let lowerMax=-Infinity,upperMin=Infinity;
  for(let i=lowerStart;i<=lowerEnd;i++)lowerMax=Math.max(lowerMax,samples[i].y);
  for(let i=start;i<=end;i++)upperMin=Math.min(upperMin,samples[i].y);
  const rise=Math.max(0,lowerMax+6.6-upperMin),ramp=Math.max(35,rise*11)/step;
  // Smooth at both bridge abutments; deck is continuous with its approaches.
  for(let i=0;i<n;i++){
   const outside=i<start?start-i:i>end?i-end:0;
   if(outside<=ramp)samples[i].y+=rise*(1-smoothstep(outside/ramp));
  }
  bridges.push({x:c.x,z:c.z,upper,lower,start,end,lowerStart,lowerEnd,sinAngle:c.sin});
 }
 // All heights are measured only after every bridge approach has been raised.
 for(const c of bridges){c.upperY=sampleY(samples,c.upper);c.lowerY=sampleY(samples,c.lower);c.clearance=c.upperY-c.lowerY;if(c.clearance<5.9)throw Error('Unsafe grade-separated clearance');}
 return bridges;
}

// Custom intersections use the same deck geometry as the authored circuits,
// but generate cyclic approaches and solve every crossing's clearance together.
// Unresolvable, tightly tangled roads remain saved drafts, never at-grade races.
function raiseCustomCrossings(samples,length,width){
 const n=samples.length,step=length/n,raw=findCrossings(samples,length,true),crossings=[];
 for(const c of raw){
  const ay=sampleY(samples,c.a),by=sampleY(samples,c.b),upper=ay>by+3?c.a:c.b,lower=upper===c.a?c.b:c.a;
  const half=(width*.5+3.2)/(Math.max(.26,c.sin)*step),start=Math.floor(upper-half),end=Math.ceil(upper+half),lowerStart=Math.floor(lower-half),lowerEnd=Math.ceil(lower+half);
  if(start<0||end>=n||lowerStart<0||lowerEnd>=n||stationGap(upper,lower,n)<2*half+2)continue;
  crossings.push({x:c.x,z:c.z,upper,lower,start,end,lowerStart,lowerEnd,sinAngle:c.sin});
 }
 const extrema=c=>{let lowerMax=-Infinity,upperMin=Infinity;for(let i=c.lowerStart;i<=c.lowerEnd;i++)lowerMax=Math.max(lowerMax,samples[i].y);for(let i=c.start;i<=c.end;i++)upperMin=Math.min(upperMin,samples[i].y);return {lowerMax,upperMin};};
 for(let pass=0;pass<6;pass++){
  let changed=false;
  for(const c of crossings){
   const {lowerMax,upperMin}=extrema(c),rise=Math.max(0,lowerMax+6.6-upperMin);
   if(rise<.005)continue;if(rise>30||upperMin+rise>100)continue;
   // Keep the lower road's crossing zone out of this lift's approach;
   // otherwise a narrow loop would lift both branches equally.
   let gap=Infinity;for(const a of [c.start,c.end])for(const b of [c.lowerStart,c.lowerEnd])gap=Math.min(gap,stationGap(a,b,n));
   const ramp=Math.max(2,Math.min(Math.max(35,rise*11)/step,gap-1));
   for(let i=0;i<n;i++){const outside=i>=c.start&&i<=c.end?0:Math.min(stationGap(i,c.start,n),stationGap(i,c.end,n));if(outside<=ramp)samples[i].y+=rise*(1-smoothstep(outside/ramp));}
   changed=true;
  }
  if(!changed)break;
 }
 for(const c of crossings){const {lowerMax,upperMin}=extrema(c);c.upperY=sampleY(samples,c.upper);c.lowerY=sampleY(samples,c.lower);c.clearance=c.upperY-c.lowerY;c.minClearance=upperMin-lowerMax;}
 const complete=crossings.length===raw.length&&crossings.every(c=>c.clearance>=5.9&&c.minClearance>=5.9);
 return {crossings,complete,expected:raw.length};
}

// Physically raised launch/catch features per route, selected by measured
// geometry rather than fixed points. Continuous road keeps recovery playable.
function addStuntCrests(samples,length,count=2,crossings=[]){
 if(count===0)return [];
 const n=samples.length,step=length/n,up=Math.max(8,Math.round(12/step)),down=Math.max(10,Math.round(15/step)),base=samples.map(p=>p.y),choices=[];
 for(let lip=180+up;lip<n-down-12;lip+=3){
  const start=lip-up,end=lip+down;
  if(crossings.some(c=>start<c.end+10&&end>c.start-10||start<c.lowerEnd+10&&end>c.lowerStart-10))continue;
  let bend=0,grade=0;const a=samples[start],b=samples[end],yaw=Math.atan2(b.x-a.x,b.z-a.z);
  for(let j=start;j<end;j++){const p=samples[j],q=samples[j+1],ang=Math.atan2(q.x-p.x,q.z-p.z);bend=Math.max(bend,Math.abs(Math.atan2(Math.sin(ang-yaw),Math.cos(ang-yaw))));grade=Math.max(grade,Math.abs(base[j+1]-base[j])/step);}
  if(bend>.47||grade>.17)continue;
  let best=null;
  for(let rise=1.12;rise>=.38;rise-=.075){
   const profile=j=>j<=lip?rise*((j-start)/up)**2:rise*((end-j)/down)**2;
   let maxGrade=0;for(let j=start;j<end;j++)maxGrade=Math.max(maxGrade,Math.abs(base[j+1]-base[j]+profile(j+1)-profile(j))/step);
   const launchGrade=(base[lip]-base[lip-1]+profile(lip)-profile(lip-1))/step;
   if(maxGrade<.226&&launchGrade>.088){best={start,lip,end,rise,launchGrade,profile,score:rise*1.2-bend*.7-grade*.4};break;}
  }
  if(best)choices.push(best);
 }
 const picked=[];choices.sort((a,b)=>b.score-a.score||a.lip-b.lip);
 for(const c of choices){if(picked.length===count)break;if(picked.some(p=>Math.abs(p.lip-c.lip)<Math.max(up+down+16,155)))continue;picked.push(c);}
 for(const c of picked)for(let j=c.start;j<=c.end;j++)samples[j].y+=c.profile(j);
 return picked.sort((a,b)=>a.lip-b.lip).map(({start,lip,end,rise,launchGrade})=>({start,lip,end,rise,launchGrade}));
}

// Height tiers specify the crest's rise relative to the existing road, not
// absolute altitude. A longer approach/catch keeps the higher ramps within
// the same tyre-contact grade envelope as the established race engine.
export const CUSTOM_STUNT_LEVELS=Object.freeze([
 Object.freeze({level:1,rise:.70,minRise:.54,approach:9,catch:11}),
 Object.freeze({level:2,rise:1.12,minRise:.84,approach:12,catch:15}),
 Object.freeze({level:3,rise:1.70,minRise:1.35,approach:18,catch:21})
]);
function addCustomStuntCrests(samples,length,count,crossings,level){
 if(!count)return [];
 const n=samples.length,step=length/n,tier=CUSTOM_STUNT_LEVELS[level-1];
 const up=Math.max(8,Math.ceil(tier.approach/step)),down=Math.max(10,Math.ceil(tier.catch/step)),base=samples.map(p=>p.y),choices=[];
 // The starting grid and crossing lanes must remain clear. The continuous
 // catch road never creates a physical hole, even for a slow driver.
 const guard=Math.ceil(5/step),gridStart=Math.max(0,130-Math.ceil(30/step)),gridEnd=Math.min(n-1,130+Math.ceil(12/step));
 for(let lip=up+2;lip<n-down-3;lip+=2){
  const start=lip-up,end=lip+down;
  if(start<=gridEnd&&end>=gridStart)continue;
  if(crossings.some(c=>start<c.end+guard&&end>c.start-guard||start<c.lowerEnd+guard&&end>c.lowerStart-guard))continue;
  let bend=0,grade=0;
  const a=samples[start],b=samples[end],yaw=Math.atan2(b.x-a.x,b.z-a.z);
  for(let j=start;j<end;j++){
   const p=samples[j],q=samples[j+1],ang=Math.atan2(q.x-p.x,q.z-p.z);
   bend=Math.max(bend,Math.abs(Math.atan2(Math.sin(ang-yaw),Math.cos(ang-yaw))));
   grade=Math.max(grade,Math.abs(base[j+1]-base[j])/step);
  }
  if(bend>.47||grade>.17)continue;
  for(let rise=tier.rise;rise>=tier.minRise-1e-6;rise-=.04){
   const profile=j=>j<=lip?rise*((j-start)/up)**2:rise*((end-j)/down)**2;
   let maxGrade=0;
   for(let j=start;j<end;j++)maxGrade=Math.max(maxGrade,Math.abs(base[j+1]-base[j]+profile(j+1)-profile(j))/step);
   const launchGrade=(base[lip]-base[lip-1]+rise-profile(lip-1))/step;
   if(maxGrade<.226&&launchGrade>.088){
    choices.push({start,lip,end,rise,launchGrade,profile,score:rise/tier.rise-bend*.7-grade*.4});break;
   }
  }
 }
 // Exact cardinality-first interval scheduling: place the requested number
 // if the geometry fits, rather than allowing a greedy favourite to exclude
 // two otherwise valid ramps. Among equally populated sets maximize quality.
 const m=choices.length,gap=Math.max(3,Math.ceil(5/step));
 const dp=Array.from({length:m+1},()=>Array(count+1).fill(null));dp[0][0]={score:0,picked:[]};
 for(let i=1;i<=m;i++){
  const c=choices[i-1];let prev=i-1;
  while(prev>0&&choices[prev-1].end+gap>c.start)prev--;
  for(let k=0;k<=count;k++){
   let best=dp[i-1][k];const prior=k?dp[prev][k-1]:null;
   if(prior&&(!best||prior.score+c.score>best.score+1e-9))best={score:prior.score+c.score,picked:[...prior.picked,c]};
   dp[i][k]=best;
  }
 }
 let k=count;while(k>0&&!dp[m][k])k--;
 const picked=dp[m][k]?.picked||[];
 for(const c of picked)for(let j=c.start;j<=c.end;j++)samples[j].y+=c.profile(j);
 return picked.map(({start,lip,end,rise,launchGrade})=>({start,lip,end,rise,launchGrade,level}));
}
