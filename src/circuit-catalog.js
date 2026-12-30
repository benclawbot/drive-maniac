// Original closed-loop course layouts; the coastal stunt course is retained verbatim.
import {CatmullRomCurve3,Vector3} from 'three';
const define=(id,name,description,weather,biome,points,opts={})=>Object.freeze({id,name,description,weather,biome,points,...opts});
export const CIRCUITS=Object.freeze([
 define('cascade','Cascade Cove','Ocean cliffs · elevated crossover · waterfall jump','sun','cascade',null),
 define('alpine','Glacier Pass','Snowbound switchbacks · chalet valley · high alpine ridges','snow','alpine',[[-72,-38,6.02],[-27,-55,9.46],[33,-62,16.34],[74,-38,22.36],[68,-7,21.50],[43,8,15.48],[39,30,12.90],[34,49,11.18],[12,63,8.60],[-38,50,3.44],[-77,18,3.44]],{width:10,seed:177}),
 define('neon','Neon Midnight','Lit boulevard · glass towers · midnight sprint','night','neon',[[-80,-48,0],[-23,-48,0],[25,-18,0],[75,-18,0],[88,11,0],[57,56,0],[5,62,0],[-34,37,0],[-55,12,0],[-88,2,0]],{width:11,seed:81}),
 define('vineyard','Golden Harvest','Rolling vineyards · sunflowers · rustic farm lanes','sun','vineyard',[[-76,-26,4],[-48,-61,9],[15,-62,12],[68,-43,5],[84,1,3],[57,39,8],[12,56,13],[-16,28,12],[-64,50,7],[-83,13,3]],{width:10,seed:419}),
 define('rainforest','Rainforest Run','Tropical canopy · reflective ponds · rain-soaked road','rain','rainforest',[[-77,-34,4],[-47,-65,5],[2,-49,8],[38,-66,11],[72,-40,14],[51,2,5],[83,34,4],[50,65,8],[-10,51,12],[-55,65,9],[-82,24,4]],{width:10,seed:281}),
 define('canyon','Red Rock Rally','Terracotta cliffs · loose gravel · arid switchbacks','sun','canyon',[[-91,-44,7],[-49,-57,12],[7,-27,17],[41,-52,20],[84,-42,25],[93,7,20],[52,15,15],[34,58,8],[-21,65,3],[-64,39,5],[-91,5,6]],{width:10.4,seed:942,gravel:true}),
 define('docks','Harbour Rush','Industrial quays · container cranes · fast waterside straights','sun','docks',[[-94,-39,.8],[-62,-59,.8],[28,-59,.8],[78,-39,.8],[86,0,.8],[53,23,.8],[48,57,.8],[-24,58,.8],[-48,29,.8],[-89,21,.8]],{width:11,seed:823}),
 define('zen','Sakura Gardens','Cherry blossom groves · pagodas · ornamental ponds','sun','zen',[[-79,-24,1],[-63,-61,3],[-10,-61,7],[16,-32,5],[66,-42,3],[83,-7,2],[67,38,3],[23,55,7],[-20,25,6],[-64,51,2],[-83,17,1]],{width:9.8,seed:376}),
 define('autumn','Maple Ridge','Flaming autumn forest · lake · scenic crest and sweeping bends','sun','autumn',[[-76,-33,4.20],[-44,-58,6.72],[2,-65,15.96],[58,-48,18.48],[83,-17,14.28],[64,14,7.56],[73,36,5.88],[62,53,4.20],[28,61,2.52],[-3,31,3.36],[-50,57,6.72],[-83,24,7.56]],{width:10.2,seed:691}),
 define('island','Lagoon Sprint','Turquoise lagoon · palms · bright coastal hairpins','sun','island',[[-76,-28,3],[-46,-58,5],[12,-52,10],[49,-65,12],[82,-31,6],[68,3,3],[85,30,4],[78,46,5],[51,56,7],[6,57,12],[-30,36,8],[-76,47,5],[-90,12,2]],{width:10,seed:529})
]);
export function getCircuit(id){return CIRCUITS.find(c=>c.id===id)||CIRCUITS[0];}
export function makeCircuitRoute(spec){
 if(!spec?.points)throw new Error('Cascade uses its original authored route');
 // Resample a centripetal closed spline by planar arc length; equal sample
 // spacing is the contract expected by lap counting, AI and track projection.
 const curve=new CatmullRomCurve3(spec.points.map(([x,z,y=.8])=>new Vector3(x,y,z)),true,'centripetal');
 const raw=Array.from({length:6000},(_,i)=>curve.getPoint(i/6000));
 const dense=Array.from({length:6001},(_,i)=>{const p=new Vector3();for(let j=-120;j<=120;j+=12)p.add(raw[(i+j+6000)%6000]);return p.multiplyScalar(1/21);});
 const distances=[0];for(let i=1;i<dense.length;i++)distances.push(distances[i-1]+Math.hypot(dense[i].x-dense[i-1].x,dense[i].z-dense[i-1].z));
 const length=distances.at(-1),n=1000,samples=[];let j=1;
 for(let i=0;i<n;i++){const d=i/n*length;while(distances[j]<d)j++;const t=(d-distances[j-1])/(distances[j]-distances[j-1]),p=dense[j-1].clone().lerp(dense[j],t);samples.push({x:p.x,y:p.y,z:p.z,nx:0,nz:0,bank:0});}
 for(let i=0;i<n;i++){const p=samples[i],a=samples[(i+n-1)%n],b=samples[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);p.nx=dz/l;p.nz=-dx/l;const aa=samples[(i+n-12)%n],bb=samples[(i+12)%n];const cross=(p.x-aa.x)*(bb.z-p.z)-(p.z-aa.z)*(bb.x-p.x);p.bank=Math.max(-.055,Math.min(.055,cross*.003));}
 const stunts=addStuntCrests(samples,length,Math.max(0,Math.min(2,Math.round(Number.isFinite(spec.stuntCount)?spec.stuntCount:2))));
 return {samples,length,width:spec.width||10,n,stuntGap:false,id:spec.id,gravel:!!spec.gravel,weather:spec.weather,biome:spec.biome,stunts};
}

// Two physically raised launch/catch features per route, selected by measured
// geometry rather than fixed points. Continuous road keeps recovery playable.
function addStuntCrests(samples,length,count=2){
 if(count===0)return [];
 const n=samples.length,step=length/n,up=Math.max(8,Math.round(12/step)),down=Math.max(10,Math.round(15/step)),base=samples.map(p=>p.y),choices=[];
 for(let lip=180+up;lip<n-down-12;lip+=3){
  const start=lip-up,end=lip+down;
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
