// Route-conforming close-range landscape. Unlike a world-level scatter,
// every 12-16m roadside segment has its own visible planting/landform palette.
// No decorative object enters the driving envelope or spans a lower road.
import * as T from 'three';
import {installVertexWind,bakeWindWeights} from './nature-motion.js';
import {tuftSource,bloomSource} from './track-dressing.js';
import {fernKit,flowerBankKit,agaveKit,reedKit} from './botanical-microkits.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const tau=Math.PI*2,clamp=T.MathUtils.clamp;
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),mod=(i,n)=>(i%n+n)%n;
const palettes={
 alpine:{grass:[0xb7c7c9,0xc9d5d4,0x8fa7a2],shrub:[0x759087,0x91ada5],rock:[0x91a0a6,0xd6e7ef,0xb6cbd4]},
 neon:{grass:[0x678d6c,0x7ca375,0x598567],shrub:[0x416f51,0x56885b,0x84b377],rock:[0x758c9d,0xb3c9c9]},
 vineyard:{grass:[0x799e36,0xb6c34c,0xd5b349,0x8f9b35],shrub:[0x4c8429,0x75ad35,0x8ebc3e],rock:[0xb4a480,0x948764]},
 rainforest:{grass:[0x4d9e3e,0x7aba47,0x2b7841],shrub:[0x2b7a35,0x579b39,0x77b842],rock:[0x718e78,0x778f83]},
 canyon:{grass:[0xa59b4f,0xb5a069,0xc1a16b],shrub:[0x7f9149,0xa29c52],rock:[0xb76f42,0xc88a53,0x9f5838,0xdd9b63]},
 docks:{grass:[0x719567,0x9eb185],shrub:[0x537849,0x729b5b],rock:[0x6b8189,0xb2b6aa]},
 zen:{grass:[0x80b85d,0x91c270,0x72954a],shrub:[0x5a9849,0x73b458,0x8daf61],rock:[0x879987,0xabb5a1]},
 autumn:{grass:[0xb09a42,0xdba247,0x7a913e,0xae782f],shrub:[0xbf742e,0x9aa044,0xb44f22,0xe2a33b],rock:[0x887b68,0xaa916c]},
 island:{grass:[0x84bd45,0xa8ce68,0x699d3a],shrub:[0x5e9e43,0x74ac49,0xa5c652],rock:[0xc9b28a,0x9ba38a,0xebd1a2]}
};
const flowers=[0xffd337,0xfff1ad,0xf04d90,0xb374f2,0xff9d43];
const forest=new Set(['rainforest','autumn','alpine','zen','island']);
function pose(track,i,l){
 const n=track.n,k=Math.floor(i),u=i-k,a=track.samples[mod(k,n)],b=track.samples[mod(k+1,n)],nx=T.MathUtils.lerp(a.nx,b.nx,u),nz=T.MathUtils.lerp(a.nz,b.nz,u),norm=Math.hypot(nx,nz)||1;
 return {x:T.MathUtils.lerp(a.x,b.x,u)+nx*l/norm,z:T.MathUtils.lerp(a.z,b.z,u)+nz*l/norm,y:T.MathUtils.lerp(a.y,b.y,u),yaw:Math.atan2(b.x-a.x,b.z-a.z)};
}
const onBridge=(track,i)=>(track.crossings||[]).some(s=>i>=s.start-.8&&i<=s.end+.8);
export function planVegetationCorridor(track,spec,near,ground,{mobile=false,blocked=()=>false}={}){
 const rng=rand((spec.seed||1729)+48171),p=palettes[spec.biome]||palettes.island,b=spec.biome,n=track.n,unit=track.length/n,h=track.width*.5,trees=[],details=[],sections=[];
 const step=Math.max(4,Math.round((b==='rainforest'?12.0:14.5)/unit));
 const treeBins=new Map(),treeCell=5;
 const cell=(x,z)=>Math.floor(x/treeCell)+','+Math.floor(z/treeCell),pick=a=>a[Math.floor(rng()*a.length)];
 let reserved=0,water=0,bridge=0;
 function candidate(i,side,off,r,height=0){
  i=mod(i,n);
  if(onBridge(track,i)){bridge++;return null;}
  const q=pose(track,i,side*off),y=ground(q.x,q.z);
  if(!Number.isFinite(y)||ground.within?.(q.x,q.z,r)===false)return null;
  // Terrain may be a legitimate shoreline. Never make plants float above it.
  if(y<-.04){water++;return null;}
  const road=near(q.x,q.z);
  if(road.d<h+r+.38||Math.abs(y-q.y)>7.2||y-height>q.y+6.5)return null;
  if(blocked(q.x,q.z,r+.28)){reserved++;return {blocked:true};}
  const x=q.x,z=q.z;
  return {x,y,z,station:i,side,yaw:q.yaw};
 }
 function trySite(i,side,off,r,extra=0){
  const variations=[[0,0],[.9,1.15],[-1.1,1.1],[1.8,2.1],[-1.8,2.1],[0,3.4]];
  for(const [di,df] of variations){const a=candidate(i+di/unit,side,off+df,r,extra);if(a&&!a.blocked)return a;}
  return null;
 }
 function plantTree(sec,k){
  const sg=sec.side,start=sec.index,kind=b==='alpine'?'pine':b==='island'?'palm':b==='rainforest'&&k%3===1?'palm':b==='vineyard'&&k%3===1?'pine':'deciduous';
  // In-field outer clusters are taller than the nearest race-side trees.
  const s=b==='alpine'?4.6+rng()*2.4:b==='rainforest'?5.1+rng()*2.6:b==='canyon'?2.3+rng()*1.4:b==='vineyard'?4.1+rng()*1.9:4.3+rng()*2.2;
  const i=start+(k===0?step*.2:step*.64)+(rng()-.5)*step*.20,off=h+Math.max(4.2,s*.61+2.15)+(k%2?2.6:0),r=s*.47;
  const q=trySite(i,sg,off,r,s*.15);if(!q)return false;
  const x=Math.floor(q.x/treeCell),z=Math.floor(q.z/treeCell);
  for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if((treeBins.get(x+dx+','+(z+dz))||[]).some(v=>Math.hypot(q.x-v.x,q.z-v.z)<(s+v.s)*.33))return false;
  const row={...q,s,kind,yaw:q.yaw+(rng()-.5)*tau,corridor:true};
  if(!treeBins.has(cell(q.x,q.z)))treeBins.set(cell(q.x,q.z),[]);treeBins.get(cell(q.x,q.z)).push(row);trees.push(row);sec.trees++;return true;
 }
 function detail(sec,kind,i,off,scale,col,yaw=null,radius=.36){
  // Curved fern fronds extend much farther than their small root. Reserve
  // the actual scaled canopy footprint for every fern, including the outer bank.
  const clearance=kind==='fern'?Math.max(radius,scale*.86):kind==='vine'?Math.max(radius,scale*1.48):radius;
  const q=trySite(i,sec.side,off,clearance);if(!q)return false;
  const angle=yaw==null?q.yaw+(rng()-.5)*.55:yaw;
  details.push({...q,kind,s:scale,c:col,yaw:kind==='vine'?q.yaw:angle,section:sec.id});sec.details++;return true;
 }
 const noGreen=b==='neon'||b==='docks';
 for(let i=0;i<n;i+=step)for(const side of [-1,1]){
  const sec={id:sections.length,index:i,side,details:0,trees:0,landmark:false,bridge:onBridge(track,i+step*.5)};sections.push(sec);
  if(sec.bridge)continue;
  const pre=reserved;
  const treeCount=forest.has(b)?(mobile?1:2):b==='vineyard'?(mobile?1:2):b==='canyon'?(i%Math.max(1,step*4)===0?1:0):(i%Math.max(1,step*3)===0?1:0);
  for(let k=0;k<treeCount;k++)plantTree(sec,k);
  // Dense close edge: real clusters every ~1.8m, but only visible sections
  // submit geometry. This is the main visual fill in a portrait chase view.
  const gap=Math.max(1,(mobile?2.2:1.65)/unit);
  for(let j=.25;j<step-.15;j+=gap){
   const station=i+j+(rng()-.5)*gap*.30;
   if(noGreen){
    if((Math.floor(j/gap)+sec.id)%3===0){
     const size=.85+rng()*.16;
    // Keep the working quay open between short groups of wheel stops.
    // Align fittings with the kerb and reserve the whole assembly once.
    const dock=b==='docks'&&sec.id%5!==0;
    const color=dock?0x343d45:b==='neon'?0x8294a8:0x71868b;
    if(detail(sec,dock?'stop':'planter',station,h+2.75,size,color,null,1.02)){
     const base=details.at(-1);
     base.yaw=pose(track,base.station,0).yaw+Math.PI*.5;
     details.push({...base,kind:dock?'reflector':'hedge',c:dock?0xf2b42b:pick(p.shrub)});sec.details++;
    }
    }
    continue;
   }
   let kind='grass';
   if((b==='alpine'||b==='canyon')&&(Math.floor(j/gap)%2===0))kind='rock';
   if((b==='rainforest'||b==='zen'||b==='island'||b==='autumn')&&Math.floor(j/gap)%2===0)kind='fern';
   if(b==='vineyard'&&(sec.id+Math.floor(j/gap))%3===0)kind='wheat';
   const clr=kind==='rock'?pick(p.rock):pick(p.grass),scale=kind==='fern'?1.25+rng()*.75:kind==='rock'?.55+rng()*.5:1.15+rng()*.60;
   detail(sec,kind,station,h+1.45+rng()*1.0,scale,clr,null,kind==='rock'?.58:.45);
   // Alternating outer brush/leaf clusters; never an identical flower strip.
   if((Math.floor(j/gap)+sec.id)%2===0){
    const subtype=b==='canyon'?'cactus':b==='alpine'?'rock':b==='rainforest'?'fern':b==='autumn'?'litter':b==='vineyard'?'flower':b==='zen'?'flower':'hedge';
    detail(sec,subtype,station+.32/unit,h+3.3+rng()*1.35,subtype==='rock'?.82+rng()*.62:subtype==='cactus'?.70+rng()*.40:1.02+rng()*.56,subtype==='rock'?pick(p.rock):subtype==='flower'?pick(flowers):pick(p.shrub),null,.65);
   }
  }
  if(b==='vineyard'){
   // Actual terraced crop beds in two close parallel rows. The user sees
   // planted vines with stakes and furrows, not featureless yellow mounds.
   const rowStep=Math.max(1.45,(mobile?2.9:2.25)/unit),rows=mobile?2:3;
   for(let row=0;row<rows;row++)for(let j=.8+row*.32;j<step-1.1;j+=rowStep){
    const off=h+3.25+row*2.95+(sec.id%2)*.28,station=i+j;
    const k=(sec.id+Math.floor(i/step)+row)%5===0?'wheat':'vine';
    detail(sec,k,station,off,k==='vine'?.98+rng()*.22:1.36+rng()*.34,pick(k==='vine'?p.shrub:[0xdac05d,0xc59940,0xe6d268]),null,k==='vine'?.85:.62);
   }
  }else if(!noGreen){
   for(let k=0;k<(mobile?2:3);k++){
    const station=i+step*(.26+.25*k),off=h+4.1+(k%2)*2.6;
    const kind=b==='alpine'||b==='canyon'?'rock':b==='rainforest'||b==='autumn'?'hedge':b==='zen'?'hedge':b==='island'?'rock':'hedge';
    detail(sec,kind,station,off,1.02+rng()*.72,kind==='rock'?pick(p.rock):pick(p.shrub),null,.94);
   }
  }
  sec.landmark=reserved>pre&&sec.details<3;
 }
 // Orchard edges on Golden Harvest use a second row of smaller trees.
 // This fills the forward chase view when the near row is reserved by a
 // market stall/activity bay, while maintaining actual road clearance.
 if(b==='vineyard'){
  const orch=rand((spec.seed||1729)+88811);
  for(const sec of sections){
   if(sec.bridge)continue;
   const s=3.8+orch()*1.9;
   const q=trySite(sec.index+step*(.42+.17*orch()),sec.side,h+9.4+orch()*2.7,s*.56);
   if(!q||near(q.x,q.z).d<h+2.1+s*.61)continue;
   const xx=Math.floor(q.x/treeCell),zz=Math.floor(q.z/treeCell);
   let spaced=true;
   for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if((treeBins.get(xx+dx+','+(zz+dz))||[]).some(v=>Math.hypot(q.x-v.x,q.z-v.z)<(s+v.s)*.39))spaced=false;
   if(!spaced)continue;
   const item={...q,s,kind:'deciduous',yaw:orch()*tau,corridor:true,field:true};
   trees.push(item);if(!treeBins.has(cell(q.x,q.z)))treeBins.set(cell(q.x,q.z),[]);treeBins.get(cell(q.x,q.z)).push(item);sec.trees++;
  }
 }
 // Preserve the authored woody positioning RNG before adding new floral banks.
 for(const sec of sections){if(sec.bridge)continue;
  // Per-section botanical banks: clusters have their own sculpted
  // flowers, stems and leaf meshes, not colored triangles on plain grass.
  if(!noGreen){
   const k=b==='canyon'?'agave':b==='alpine'?'grass':b==='rainforest'||b==='island'?'reedbank':'flowerbank';
   for(let j=0;j<2;j++){
    const station=sec.index+step*(.31+j*.38),off=h+3.4+(j%2)*1.15;
    detail(sec,k,station,off,(b==='vineyard'?1.75:1.50)+rng()*.46,b==='alpine'?pick(p.grass):0xffffff,null,.85);
   }
  }
 }
 // Mid-distance parcels carry the composition above the racing line. They
 // are in world space (not repeated offsets from the road), so rows terminate
 // along real topography and junctions instead of wrapping every hairpin.
 const midground=[];
 const bounds=track.samples.reduce((r,q)=>[Math.min(r[0],q.x),Math.max(r[1],q.x),Math.min(r[2],q.z),Math.max(r[3],q.z)],[Infinity,-Infinity,Infinity,-Infinity]);
 function fieldSite(x,z,r,margin=12){
  if(ground.within?.(x,z,r)===false)return null;
  const q=near(x,z),y=ground(x,z);
  if(!Number.isFinite(y)||y<.10||q.d<Math.max(margin,h+5+r)||q.d>(b==='vineyard'?90:58)||blocked(x,z,r+.3))return null;
  if(Math.abs(ground(x+r,z)-y)>r*.85||Math.abs(ground(x-r,z)-y)>r*.85||Math.abs(ground(x,z+r)-y)>r*.85||Math.abs(ground(x,z-r)-y)>r*.85)return null;
  return {x,y,z,station:q.index??130,side:0,section:-1};
 }
 const fr=rand((spec.seed||1729)+7613),pickField=a=>a[Math.floor(fr()*a.length)];
 if(b==='vineyard'){
  // Alternating terrain-following vineyard and wheat parcels, angled by
  // district, with headlands and a real cultivated strip under every row.
  const size=30;
  for(let X=Math.floor((bounds[0]-92)/size);X<=Math.ceil((bounds[1]+92)/size);X++)for(let Z=Math.floor((bounds[2]-92)/size);Z<=Math.ceil((bounds[3]+92)/size);Z++){
   const angle=(.12+(((X*7+Z*13)%5+5)%5)*.13),tx=Math.sin(angle),tz=Math.cos(angle),nx=tz,nz=-tx,ox=X*size+size*.50,oz=Z*size+size*.50;
   const wheat=((X*23+Z*19)%7+7)%7<2,spacing=wheat?3.1:3.20;
   for(let u=-12.8;u<=12.8;u+=spacing)for(let v=-12.6;v<=12.6;v+=2.8){
    const phase=((X*3+Z*5)%7+7)%7*.71,warp=.85*Math.sin(v*.12+phase),slope=.102*Math.cos(v*.12+phase);
    const x=ox+(u+warp)*nx+v*tx,z=oz+(u+warp)*nz+v*tz;
    if(Math.abs(x-ox)>size*.5-1.2||Math.abs(z-oz)>size*.5-1.2)continue;
    const q=fieldSite(x,z,1.8);if(!q)continue;
    const kind=wheat?'fieldwheat':'fieldvine',c=wheat?pickField([0xd8bd56,0xc5a04b,0xe5cb6b,0xd2a74e]):pickField([0xf0ffc5,0xdfffbb,0xe9f3ab,0xf5ffcc,0xccea99]);
    midground.push({...q,kind,c,s:.96+fr()*.12,yaw:angle+Math.atan(slope),field:true});
   }
  }
 }else{
  // Groves and parkland occupy sloping terrain between road-side dressing
  // and distant scenery. Dense irregular patches alternate with clearings.
  const desert=b==='canyon'||b==='alpine',urban=b==='neon'||b==='docks',size=urban?23:18;
  for(let X=Math.floor((bounds[0]-54)/size);X<=Math.ceil((bounds[1]+54)/size);X++)for(let Z=Math.floor((bounds[2]-54)/size);Z<=Math.ceil((bounds[3]+54)/size);Z++){
   if(fr()<(urban?.61:.16))continue;
   const cx=(X+.25+fr()*.50)*size,cz=(Z+.25+fr()*.50)*size;
   const count=urban?4:desert?7:9;
   for(let k=0;k<count;k++){
    const radius=Math.sqrt(fr())*(urban?5:8.7),a=k*2.39996+fr()*.62,x=cx+Math.cos(a)*radius,z=cz+Math.sin(a)*radius;
    const s=desert?1.6+fr()*2.4:urban?1.45+fr()*1.1:2.1+fr()*1.6,q=fieldSite(x,z,s*.69,14);
    if(!q)continue;
    const kind=desert?'outcrop':'grove',c=desert?pickField(p.rock):pickField(p.shrub);
    midground.push({...q,kind,c,s,yaw:fr()*tau,field:true});
    if(!desert&&!urban&&k%3===0){
     const treeSize=(b==='rainforest'?5.5:4.5)+fr()*3.2,tree=fieldSite(x,z,treeSize*.46,14);
     if(!tree)continue;
     const xx=Math.floor(x/treeCell),zz=Math.floor(z/treeCell);
     let spaced=true;for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if((treeBins.get(xx+dx+','+(zz+dz))||[]).some(v=>Math.hypot(x-v.x,z-v.z)<(treeSize+v.s)*.44))spaced=false;
     if(spaced){const item={...tree,s:treeSize,kind:b==='island'?'palm':b==='rainforest'&&fr()<.40?'palm':'deciduous',yaw:fr()*tau,corridor:true,field:true};trees.push(item);if(!treeBins.has(cell(x,z)))treeBins.set(cell(x,z),[]);treeBins.get(cell(x,z)).push(item);}
    }
   }
  }
 }
 return {midground,trees,details,sections,step,unit,stats:{segments:sections.length,trees:trees.length,details:details.length,midground:midground.length,covered:sections.filter(s=>s.details>=3||s.trees||s.landmark||s.bridge).length,reserved,water,bridge}};
}
function geoMerge(parts){return mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g),false);}
const gTransform=(g,x,y,z,sx=1,sy=sx,sz=sx)=>{g.scale(sx,sy,sz);g.translate(x,y,z);return g;};
function leafCluster(atlas=true,complexity=1,dense=true){
 const p=[],n=[],uv=[],c=[],idx=[],R=rand(20179),N=dense?(complexity===1?36:17):(complexity===1?20:11);
 for(let j=0;j<N;j++){
  const a=j*2.39996,h=.12+R()*.72,rr=(.18+.34*R())*Math.sin(Math.PI*(.12+h*.78)),cx=Math.cos(a)*rr,cz=Math.sin(a)*rr,cy=h*.84;
  const u=V(Math.cos(a+.3),.14*Math.sin(a),Math.sin(a+.3)).normalize(),v=V(-u.z*.35,.93,u.x*.35).normalize(),nor=V(cx,cy+.08,cz).normalize(),span=.18+.12*R(),ax=(j%2)*.5,ay=(Math.floor(j/2)%2)*.5;
  if(atlas){
   const k=p.length/3;for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const q=V(cx,cy,cz).addScaledVector(u,x*span).addScaledVector(v,y*span*.75);p.push(...q.toArray());n.push(...nor.toArray());uv.push(ax+.016+(x+1)*.234,ay+.015+(y+1)*.234);const f=.72+R()*.27;c.push(f,f,f);}
   idx.push(k,k+1,k+2,k,k+2,k+3);
  }else{
   // True curved leaf surfaces in the untextured compatibility fixture.
   const k=p.length/3;for(const [x,y] of [[0,-1],[-.63,-.1],[-.50,.55],[0,1],[.50,.55],[.63,-.1],[0,0]]){const q=V(cx,cy,cz).addScaledVector(u,x*span).addScaledVector(v,y*span);if(x===0&&y===0)q.addScaledVector(nor,.045);p.push(...q.toArray());n.push(...nor.toArray());uv.push((x+1)*.5,(y+1)*.5);c.push(.80,.91,.72);}
   for(let i=0;i<6;i++)idx.push(k+i,k+(i+1)%6,k+6);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);return g;
}
function fernGeometry(high=true){
 const p=[],c=[],idx=[],N=high?7:5,M=high?6:4;
 for(let k=0;k<N;k++){const a=k*2.39996,L=.56+.16*Math.sin(k*9.76),ux=Math.cos(a),uz=Math.sin(a);
  for(let j=1;j<=M;j++){const t=j/(M+1),h=.36*Math.sin(t*Math.PI*.87),r=L*t,s=.17*Math.sin(Math.PI*t);
   for(const sign of [-1,1]){const x=r*ux,z=r*uz,xx=x-sign*uz*s+ux*.075,zz=z+sign*ux*s+uz*.075,k=p.length/3;p.push(x,h,z,xx,h-.025,zz,x+ux*.085,h+.018,z+uz*.085);idx.push(k,k+1,k+2);c.push(.54,.77,.39,.81,.98,.58,.67,.88,.47);}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
// Counter-clockwise from outside. Both LODs share the same asymmetric
// silhouette, with a buried foot, chipped shoulders and a sloping cap.
export function stoneGeometry(high=true){
 const sides=high?9:6,levels=high?[-.24,.08,.32,.53,.62]:[-.24,.24,.58];
 const widths=high?[.40,.54,.51,.39,.22]:[.42,.54,.29],p=[],uv=[],idx=[];
 for(let j=0;j<levels.length;j++){
  const t=j/(levels.length-1);
  for(let i=0;i<sides;i++){
   const a=i*tau/sides,x=Math.cos(a),z=Math.sin(a);
   const r=widths[j]*(.94+.10*Math.sin(3*a+.7)+.07*Math.cos(5*a+t));
   p.push(x*r+t*.095,levels[j]+t*(.085*x-.048*z+.032*Math.sin(a*3+j)),z*r);
   uv.push(.5+x*r,.5+z*r+.32*t);
  }
 }
 const bottom=p.length/3,top=bottom+1,last=bottom-sides;
 p.push(0,-.27,0,.09,.66,0);uv.push(.5,.5,.5,.82);
 for(let i=0;i<sides;i++){
  const next=(i+1)%sides;
  for(let j=0;j<last;j+=sides){
   const a=j+i,b=j+next;
   idx.push(a,a+sides,b, b,a+sides,b+sides);
  }
  idx.push(bottom,i,next,top,last+next,last+i);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();
 // A shaded mineral foot and a lighter weathered cap avoid uniform blobs.
 const shade=[];
 for(let i=0;i<p.length;i+=3){
  const value=.53+.50*clamp((p[i+1]+.06)*1.72,0,1)+.08*Math.sin(p[i]*17+p[i+2]*12);
  shade.push(value,value,value);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(shade,3));
 return g;
}
function cactusGeometry(high=true){
 return geoMerge([gTransform(new T.CapsuleGeometry(.10,.68,high?4:2,high?10:7),0,.43,0),
  ...[-1,1].flatMap(s=>[gTransform(new T.CapsuleGeometry(.075,.21,high?3:2,7),s*.20,.47,0),gTransform(new T.CylinderGeometry(.074,.078,.22,7).rotateZ(Math.PI*.5),s*.13,.35,0)])]);
}
function quayStop(reflectors){
 const pieces=[];
 for(const sign of [-1,1]){
  const x=sign*.58;
  if(reflectors){
   pieces.push(gTransform(new T.BoxGeometry(.35,.26,.46),x,.18,0));
  }else{
   pieces.push(gTransform(new T.BoxGeometry(.41,.22,.55),x,-.012,0),
    gTransform(new T.CylinderGeometry(.053,.065,.055,6),x,.323,0));
  }
 }
 if(!reflectors)pieces.push(gTransform(new T.BoxGeometry(1.88,.24,.44),0,.18,0));
 return geoMerge(pieces);
}
function planterGeometry(){
 return geoMerge([
  gTransform(new T.BoxGeometry(1.54,.46,.88),0,.10,0),
  ...[-1,1].flatMap(s=>[gTransform(new T.BoxGeometry(1.66,.13,.09),0,.38,s*.43),
                        gTransform(new T.BoxGeometry(.09,.13,.80),s*.78,.38,0)])
 ]);
}
// A cordon-trained grapevine segment: a narrow elevated foliage wall,
// visible woody trunks, upright trellis and a connecting wire. The long
// local Z axis is the cultivation row. No opaque leaf card or soil panel.
export function vineRowGeometry(high=true){
 const pos=[],col=[],uv=[],idx=[],rng=rand(92017),color=new T.Color(),rings=high?7:4,sides=high?7:5;
 const push=(x,y,z,c,u=-1,v=0)=>{pos.push(x,y,z);uv.push(u,v);color.setHex(c);col.push(color.r,color.g,color.b);return pos.length/3-1;};
 const greens=[0x30561a,0x456d22,0x709737,0x92a548,0x406626];
 for(let i=0;i<rings;i++){
  const z=-1.43+2.86*i/(rings-1),end=i===0||i===rings-1,shift=(rng()-.5)*.19,base=.94+(rng()-.5)*.20;
  for(let j=0;j<sides;j++){
   const a=2*Math.PI*j/sides,variation=.79+rng()*.36;
   const tone=Math.sin(a)>.45?2+Math.floor(rng()*2):Math.floor(rng()*greens.length);
   push(shift+Math.cos(a)*(.39+(end?-.055:0))*variation,base+Math.sin(a)*.46*variation,z,greens[tone],j/sides,(z+1.43)/2.86);
  }
 }
 for(let i=0;i<rings-1;i++)for(let j=0;j<sides;j++){const a=i*sides+j,b=i*sides+(j+1)%sides,c=(i+1)*sides+j,d=(i+1)*sides+(j+1)%sides;idx.push(a,b,c,b,d,c);}
 for(let j=1;j<sides-1;j++)idx.push(0,j+1,j,(rings-1)*sides,(rings-1)*sides+j,(rings-1)*sides+j+1);
 // Skinny trunks, post and training wire use narrow rectangular prisms.
 function box(x,y,z,w,h,l,c){
  const k=pos.length/3;
  for(const [dx,dy,dz] of [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]])push(x+dx*w*.5,y+dy*h*.5,z+dz*l*.5,c);
  for(const n of [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5])idx.push(k+n);
 }
 box(-.04,.38,-.67,.085,.76,.079,0x5a3d24);
 if(high)box(.03,.36,.68,.073,.72,.080,0x63452a);
 box(0,.70,-1.37,.075,1.40,.068,0x80765a);
 if(high)box(.025,.69,0,.032,.032,2.80,0x6c6249);
 // Individual leaf tips add an irregular crown edge only to the near LOD.
 if(high)for(let i=0;i<12;i++){
  const z=-1.33+2.66*(i+.4)/12,side=i%2?1:-1,x=side*(.31+rng()*.09),y=.97+rng()*.29,k=pos.length/3,c=greens[1+Math.floor(rng()*3)];
  push(x-side*.11,y-.10,z-.09,c,0,0);push(x+side*.15,y-.03,z-.12,c,.3,0);push(x+side*.20,y+.08,z+.02,c,.3,.3);push(x+side*.03,y+.13,z+.13,c,0,.3);idx.push(k,k+1,k+2,k,k+2,k+3);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// Leaf clusters are placed along the row crown, not across its base.
// Near-only atlas sprays break the cordon silhouette into individual leaves.
function vineLeafSprays(atlas,high=true){
 if(!atlas)return new T.BufferGeometry().copy(vineRowGeometry(false));
 const p=[],n=[],uv=[],c=[],idx=[],r=rand(55802),count=high?36:20;
 for(let i=0;i<count;i++){
  const turn=i*2.39996,z=-1.41+2.82*(Math.floor(i/3)+.5)/Math.ceil(count/3),x=Math.cos(turn)*(.28+r()*.1),y=.98+Math.sin(turn)*.30;
  const normal=V(Math.cos(turn),.34+Math.sin(turn),.18*Math.sin(i*3.1)).normalize();
  const u=V(-normal.z,0,normal.x).normalize(),v=normal.clone().cross(u).normalize();
  const span=.19+r()*.13,ax=(i%2)*.5,ay=(Math.floor(i/2)%2)*.5,k=p.length/3;
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   const pos=V(x,y,z).addScaledVector(u,a*span).addScaledVector(v,b*span*.72);p.push(...pos.toArray());n.push(...normal.toArray());uv.push(ax+.016+(a+1)*.234,ay+.015+(b+1)*.234);
   const shade=.70+r()*.29;c.push(shade*.91,shade,shade*.63);
  }idx.push(k,k+1,k+2,k,k+2,k+3);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);return g;
}
function vineSurfaceMaterial(atlas){
 const m=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,map:atlas||null,side:T.DoubleSide,roughness:.87});
 if(atlas){
  m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   // Only the foliage crown has nonnegative U coordinates. Sample the
   // existing leaf scan for micro-color/occlusion, never its blank backing.
   if(vMapUv.x>=0.){
    vec2 uv=fract(vMapUv*vec2(2.8,4.9))*.48+vec2(.01,.01);
    vec4 leaf=texture2D(map,uv);
    float detail=dot(leaf.rgb,vec3(.21,.72,.07));
    float leafShade=mix(.70,clamp(.75+detail*.81,.82,1.18),leaf.a);
    diffuseColor.rgb*=leafShade;
   }
   #endif`);};m.customProgramCacheKey=()=> 'dm33-vine-scan-surface';}
 return m;
}
function tintMaterial(tex,vertexColors=false,alpha=false){
 const m=new T.MeshStandardMaterial({color:0xffffff,map:tex||null,vertexColors,alphaTest:alpha?.29:0,alphaToCoverage:alpha,side:alpha||vertexColors?T.DoubleSide:T.FrontSide,roughness:.86,depthWrite:true});
 if(tex){m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec4 dmCorridorSource=texture2D(map,vMapUv);float dmTint=dot(dmCorridorSource.rgb,vec3(.21,.72,.07));
 diffuseColor.rgb*=clamp(.57+dmTint*1.22,.53,1.30);diffuseColor.a*=dmCorridorSource.a;
 #endif`);};m.customProgramCacheKey=()=> 'dm31-verge-tint-'+alpha+'-'+vertexColors;}
 return m;
}
export function createRoadsideVegetation(group,track,spec,near,ground,plan,{mobile=false,leafTex,landTextures={}}={}){
 const root=new T.Group();root.name='Continuous biome-specific roadside landscape';group.add(root);
 const atlas=!!leafTex?.isTexture,plantMat=tintMaterial(null,true,true),gravelMat=tintMaterial(landTextures.rock),leafMat=tintMaterial(atlas?leafTex:null,true,atlas),vineMat=vineSurfaceMaterial(atlas?leafTex:null),hardMat=tintMaterial(landTextures.rock);
 gravelMat.vertexColors=true;
 plantMat.userData.weatherSurface='meadow';gravelMat.userData.weatherSurface='rock';leafMat.userData.weatherSurface='canopy';vineMat.userData.weatherSurface='meadow';hardMat.userData.weatherSurface='trackside';
 // Keep single-sided rocks. Relief in the texture and flatter normals
 // distinguish the broken stone faces from the foliage beside them.
 gravelMat.flatShading=spec.biome==='canyon';
 const defaults={
  grass:[tuftSource(7812),tuftSource(12),plantMat,42],wheat:[tuftSource(7841),tuftSource(71),plantMat,58],
  fern:[fernKit(true),fernKit(false),plantMat,48],flower:[bloomSource(),bloomSource(),plantMat,37],
  hedge:[leafCluster(atlas,1),leafCluster(atlas,0),leafMat,70],vine:[vineRowGeometry(true),vineRowGeometry(false),vineMat,70],
  flowerbank:[flowerBankKit(spec.biome==='vineyard'?'sunflower':spec.biome,true),flowerBankKit(spec.biome==='vineyard'?'sunflower':spec.biome,false),plantMat,76],
  agave:[agaveKit(true),agaveKit(false),plantMat,75],
  reedbank:[reedKit(true),reedKit(false),plantMat,76],
  litter:[tuftSource(31091),tuftSource(23),plantMat,27],
  rock:[stoneGeometry(true),stoneGeometry(false),gravelMat,76],gravel:[stoneGeometry(false),stoneGeometry(false),gravelMat,40],
  cactus:[cactusGeometry(true),cactusGeometry(false),new T.MeshStandardMaterial({color:0xffffff,roughness:.84}),64],
  fieldvine:[vineRowGeometry(true),vineRowGeometry(false),vineMat,150],
  vineleaves:[vineLeafSprays(atlas,true),vineLeafSprays(atlas,false),leafMat,48],
  fieldwheat:[tuftSource(7841),tuftSource(71),plantMat,150],
  fieldcrown:[tuftSource(430),tuftSource(271),plantMat,108],
  grove:[leafCluster(atlas,1),leafCluster(atlas,0),leafMat,106],
  outcrop:[stoneGeometry(true),stoneGeometry(false),gravelMat,106],
  stop:[quayStop(false),quayStop(false),hardMat,72],
  reflector:[quayStop(true),quayStop(true),hardMat,72],
  planter:[planterGeometry(),planterGeometry(),hardMat,85]
 };
 const records=new Map(),d=new T.Object3D(),tint=new T.Color(),R=rand((spec.seed||171)+720),bins=[];
 for(const q of [...plan.details,...(plan.midground||[])]){const e={...q,sx:q.s,sy:q.s,sz:q.s};
  if(q.kind==='stop'||q.kind==='reflector'){
   const run=.6*q.s,dx=Math.cos(q.yaw)*run,dz=-Math.sin(q.yaw)*run;
   const rise=ground(q.x+dx,q.z+dz)-ground(q.x-dx,q.z-dz);
   e.roll=Number.isFinite(rise)?Math.atan2(rise,2*run):0;
  }
  if(q.kind==='fieldvine'||q.kind==='vine'){
   e.sx=q.kind==='fieldvine'?.96:.83;e.sy=q.s;e.sz=q.kind==='fieldvine'?.99:.93;
   if(q.kind==='vine')e.c=0xffffff;
   const dx=Math.sin(q.yaw)*1.35,dz=Math.cos(q.yaw)*1.35;
   const rise=ground(q.x+dx,q.z+dz)-ground(q.x-dx,q.z-dz);e.pitch=Number.isFinite(rise)?-Math.atan2(rise,2.7):0;
  }
  if(q.kind==='fieldwheat'){e.sx=q.s*2.3;e.sy=q.s*2.15;e.sz=q.s*3.1;}
  if(q.kind==='grove'){e.sx=q.s*1.45;e.sy=q.s*.79;e.sz=q.s*1.29;}
  if(q.kind==='outcrop'){e.sx=q.s*1.54;e.sy=q.s*(spec.biome==='canyon'?.84:1.02);e.sz=q.s*1.21;}
  if(q.kind==='hedge'){
   const potted=spec.biome==='neon'||spec.biome==='docks';
   e.sx=q.s*(potted?1.75:1.06);e.sy=q.s*(potted?1.12:.88);e.sz=q.s*(potted?.98:1.25);
   if(potted)e.y+=q.s*.28;
  }
  if(q.kind==='wheat'){e.sx=q.s*.71;e.sy=q.s*2.05;e.sz=q.s*.94;}
  if(q.kind==='grass'){e.sx=q.s*.85;e.sy=q.s*.94;e.sz=q.s*.85;}
  if(q.kind==='litter'){e.sx=q.s;e.sy=q.s*.15;e.sz=q.s;}
  if(q.kind==='rock'){e.sx=q.s*(1.10+R()*.51);e.sy=q.s*(.55+R()*.39);e.sz=q.s*(.83+R()*.44);}
  if(q.kind==='rock'||q.kind==='outcrop'){
   // A bank can fall away beneath the downhill lip. Sink a little extra
   // into steep ground and break the regular road-aligned repetitions.
   const r=.44*Math.max(e.sx,e.sz);
   const low=Math.min(ground(e.x-r,e.z),ground(e.x+r,e.z),ground(e.x,e.z-r),ground(e.x,e.z+r));
   e.y-=Math.min(.24*e.sy,Math.max(0,e.y-low)*.52);
   e.yaw+=Math.sin(q.x*2.7+q.z*3.1)*1.35;
  }
  if(!records.has(e.kind))records.set(e.kind,[]);records.get(e.kind).push(e);
  if(atlas&&(q.kind==='vine'||q.kind==='fieldvine')){if(!records.has('vineleaves'))records.set('vineleaves',[]);records.get('vineleaves').push({...e,kind:'vineleaves',c:0xb8d65b});}
  // Cross the wheat tufts to fill gaps without solid yellow mounds.
  if(q.kind==='fieldwheat'){
   if(!records.has('fieldcrown'))records.set('fieldcrown',[]);
   records.get('fieldcrown').push({...q,kind:'fieldcrown',yaw:q.yaw+1.45,c:0xd6a744,sx:q.s*3.15,sy:q.s*1.78,sz:q.s*2.2});
  }
 }
 // V33: Ground color, soil scans and continuous furrows belong to the terrain shader.
 // Never place rectangular soil cards under crops: their pale surfaces look like sheets.
 // The planted meshes keep their existing, terrain-sampled root positions.
 // Build immutable transforms once; per camera update just copy visible
 // transforms and colors into the compact instances. Max 24 material draws.
 for(const [kind,items] of records){
  const specData=defaults[kind];if(!specData)continue;
  const [hi,lo,source,range]=specData,meshes=[];
  const gain={grass:.53,wheat:.52,fieldwheat:.52,fern:.24,flower:.40,flowerbank:.13,agave:.14,reedbank:.19,hedge:.10,grove:.10,vine:.08,fieldvine:.08,vineleaves:.08,fieldcrown:.03}[kind];
  // Only flexible types use this shader, keeping stones, planters, litter and
  // rigid cactus still. Vines include woody posts/wires; mask those by UV.
  const weighted=kind==='vine'||kind==='fieldvine';
  let m=source;
  if(kind==='cactus')m.userData.weatherSurface='meadow';
  if(gain){m=source.clone();m.onBeforeCompile=source.onBeforeCompile;m.customProgramCacheKey=source.customProgramCacheKey;
   if(weighted)for(const g of [hi,lo]){const uv=g.attributes.uv;bakeWindWeights(g,(_x,_y,_z,i)=>uv.getX(i)>=0?1:0);}
   installVertexWind(m,{gain,weighted});
  }
  const compiled=items.map(e=>{
   d.position.set(e.x,e.y-.012,e.z);d.rotation.set(e.pitch||0,e.yaw,e.roll||0,'YXZ');d.scale.set(e.sx,e.sy,e.sz);d.updateMatrix();
   return {matrix:d.matrix.clone(),color:new T.Color(e.c),center:V(e.x,e.y+e.sy*.35,e.z),r:Math.max(e.sx,e.sy,e.sz)*.70+.14,range,station:e.station,side:e.side,kind};
  });
  for(let l=0;l<2;l++){const g=l?lo:hi,o=new T.InstancedMesh(g,m,compiled.length);o.name='Roadside '+kind+' LOD'+l;o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.receiveShadow=true;o.castShadow=false;o.frustumCulled=false;o.count=0;o.visible=false;root.add(o);meshes.push(o);}
  bins.push({kind,compiled,meshes});
 }
 const frustum=new T.Frustum(),pv=new T.Matrix4(),sphere=new T.Sphere(),eye=V(),lastEye=V(Infinity,Infinity,Infinity),look=V(),lastLook=V();let last=-1,stats={visible:0,triangles:0,draws:0,kinds:0,near:0};
 const empty=()=>({visible:0,triangles:0,draws:0,kinds:0,near:0});
 function fill(camera){
  let count=empty();if(camera){camera.updateMatrixWorld();pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);camera.getWorldPosition(eye);}
  for(const {kind,compiled,meshes} of bins){
   let hi=0,lo=0,shown=0;
   for(const p of compiled){
    let lod=1;
    if(camera){
     const distance=p.center.distanceTo(eye),nearRange=(kind==='fieldvine'||kind==='vine'||kind==='vineleaves')?(mobile?13:22):(kind==='flowerbank'||kind==='fern')?(mobile?17:24):(mobile?21:27);
     if(distance>p.range*(mobile?.82:1))continue;
     if(kind==='vineleaves'&&distance>(mobile?29:42))continue;
     sphere.center.copy(p.center);sphere.radius=p.r+1.2;
     if(!frustum.intersectsSphere(sphere))continue;
     // Sub-pixel leaves disappear before distant field forms do. All close
     // roadside details are kept, even on a narrow portrait view.
     if(distance>27&&p.r/distance<(mobile?.010:.0075)&&!['rock','hedge','vine','planter','cactus','wheat','fieldvine','fieldwheat','fieldcrown','grove','outcrop'].includes(kind))continue;
     lod=distance<nearRange?0:1;if(distance<25)count.near++;
    }else{
     // Start with the first road area. The real camera initializes the full
     // visible subset on its first update instead of drawing the entire map.
     if(Math.abs(p.station-130)>45)continue;
    }
    const i=lod?lo++:hi++,o=meshes[lod];o.setMatrixAt(i,p.matrix);o.setColorAt(i,p.color);shown++;
   }
   for(const [l,c] of [[0,hi],[1,lo]]){const o=meshes[l];o.count=c;o.visible=c>0;if(c){o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true;count.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*c;count.draws++;}}
   count.visible+=shown;if(shown)count.kinds++;
  }
  stats=count;
 }
 fill(null);
 return {root,update(t,camera){if(!camera)return;camera.getWorldPosition(eye);camera.getWorldDirection(look);const rotated=lastLook.lengthSq()>0&&look.dot(lastLook)<.992;if(last>=0&&t-last<(mobile?.12:.09)&&eye.distanceToSquared(lastEye)<1.40&&!rotated)return;last=t;lastEye.copy(eye);lastLook.copy(look);fill(camera);},get stats(){return {planned:plan.details.length,sections:plan.sections.length,...stats};},plan};
}
