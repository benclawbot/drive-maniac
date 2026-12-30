// Original, non-colliding miniature-world set pieces. All ground placement is
// obtained from the actual scene terrain and all motion uses a bounded clock.
import * as T from 'three';
import {installVertexWind,bakeWindWeights} from './nature-motion.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {START_LINE,inJumpGap,rampElevation} from './race-engine.js';
const TAU=Math.PI*2,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=T.MathUtils.clamp;
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const standard=(color,opts={})=>new T.MeshStandardMaterial({color,roughness:.78,...opts});
const mesh=(parent,g,m,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;};
const color=(v)=>new T.Color(v);
const geom=(g,x,y,z,sx=1,sy=sx,sz=sx)=>{g.scale(sx,sy,sz);g.translate(x,y,z);return g;};
const combine=parts=>mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g),false);
const mod=(i,n)=>(i%n+n)%n;
function bounds(track){let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(const p of track.samples){x0=Math.min(p.x,x0);x1=Math.max(p.x,x1);z0=Math.min(p.z,z0);z1=Math.max(p.z,z1);}return {cx:(x0+x1)/2,cz:(z0+z1)/2,rx:(x1-x0)/2,rz:(z1-z0)/2};}
function nearest(track,x,z){let hit=null,score=Infinity,index=0;const n=track.n;for(let i=0;i<n;i+=5){const a=track.samples[i],d=(x-a.x)**2+(z-a.z)**2;if(d<score){score=d;index=i;}}
 score=Infinity;
 for(let j=-7;j<=7;j++){const i=mod(index+j,n),a=track.samples[i],b=track.samples[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1),d=(x-a.x-dx*t)**2+(z-a.z-dz*t)**2;if(d<score){score=d;hit={d:Math.sqrt(d),y:a.y+(b.y-a.y)*t,i};}}return hit;
}
function groundSampler(scene){
 // The generated terrain is a known regular triangulation. Match its actual
 // piecewise barycentric surface, without one raycast per spectator.
 let generated=null;const terrain=[];
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position){if(o.name.startsWith('Route-conforming '))generated=o;const mats=Array.isArray(o.material)?o.material:[o.material];if(mats.some(m=>m?.name?.includes('Hero terrain vertex color')))terrain.push(o);}});
 if(generated){
  const a=generated.geometry.attributes.position,N=Math.round(Math.sqrt(a.count))-1,row=N+1,x0=a.getX(0),z0=a.getZ(0),dx=(a.getX(N)-x0)/N,dz=(a.getZ(a.count-1)-z0)/N;
  return (x,z)=>{const u=(x-x0)/dx,v=(z-z0)/dz;if(u<0||u>=N||v<0||v>=N)return null;const i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,k=j*row+i,y0=a.getY(k),y1=a.getY(k+1),y2=a.getY(k+row),y3=a.getY(k+row+1);return f+g<=1?y0+(y1-y0)*f+(y2-y0)*g:y3+(y2-y3)*(1-f)+(y1-y3)*(1-g);};
 }
 // Index authored terrain triangles in a planar grid once. This preserves
 // the topmost actual rendered surface for Cascade without 100+ full-mesh
 // downward raycasts at launch (or any frame-time queries).
 const cell=4,bins=new Map(),triangles=[],p=V();
 for(const object of terrain){
  const a=object.geometry.attributes.position,idx=object.geometry.index,xyz=new Float32Array(a.count*3);
  for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i).applyMatrix4(object.matrixWorld);xyz[i*3]=p.x;xyz[i*3+1]=p.y;xyz[i*3+2]=p.z;}
  for(let i=0;i+2<(idx?.count??a.count);i+=3){
   const A=(idx?idx.getX(i):i)*3,B=(idx?idx.getX(i+1):i+1)*3,C=(idx?idx.getX(i+2):i+2)*3;
   const ax=xyz[A],az=xyz[A+2],bx=xyz[B],bz=xyz[B+2],cx=xyz[C],cz=xyz[C+2];
   const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);if(Math.abs(det)<1e-7)continue;
   const row=triangles.length;triangles.push([ax,xyz[A+1],az,bx-ax,xyz[B+1]-xyz[A+1],bz-az,cx-ax,xyz[C+1]-xyz[A+1],cz-az,1/det]);
   for(let u=Math.floor(Math.min(ax,bx,cx)/cell);u<=Math.floor(Math.max(ax,bx,cx)/cell);u++)for(let v=Math.floor(Math.min(az,bz,cz)/cell);v<=Math.floor(Math.max(az,bz,cz)/cell);v++){const k=u+','+v;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(row);}
  }
 }
 return (x,z)=>{let highest=null;for(const i of bins.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){const a=triangles[i],xx=x-a[0],zz=z-a[2],u=(xx*a[8]-zz*a[6])*a[9],v=(a[3]*zz-a[5]*xx)*a[9];if(u<-.0001||v<-.0001||u+v>1.0001)continue;const y=a[1]+u*a[4]+v*a[7];highest=highest==null?y:Math.max(y,highest);}return highest;};
}
function sceneryAvoidance(scene){
 const cell=8,grid=new Map(),xform=new T.Matrix4(),center=V(),size=V(),scale=V();
 scene.traverse(o=>{
  if(!o.isMesh||!o.isInstancedMesh||!/^Circuit details /.test(o.name)||!/box\|(?:tower|plaster|container|pagoda|silo)|roof\||(?:rock\|(?:mountain|mesaLayer|stone))|(?:cylinder\|(?:bark|cactus))/i.test(o.name))return;
  const geo=o.geometry;geo.computeBoundingBox();const c=geo.boundingBox.getCenter(V()),extent=geo.boundingBox.getSize(V());
  for(let i=0;i<o.count;i++){o.getMatrixAt(i,xform);xform.premultiply(o.matrixWorld);center.copy(c).applyMatrix4(xform);scale.setFromMatrixScale(xform);size.copy(extent).multiply(scale);const r=Math.max(size.x,size.z)*.54;if(r<.06)continue;const dd={x:center.x,z:center.z,r},cx=Math.floor(center.x/cell),cz=Math.floor(center.z/cell),span=Math.ceil((r+3)/cell);for(let u=-span;u<=span;u++)for(let v=-span;v<=span;v++){const k=(cx+u)+','+(cz+v);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(dd);}}
 });
 return (x,z,pad=.35)=>{const list=grid.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[];return list.some(o=>Math.hypot(o.x-x,o.z-z)<o.r+pad);};
}
function waterLevel(scene,track){let y=null;scene.traverse(o=>{if(o.name.endsWith(' animated water'))y=o.position.y;});return Number.isFinite(y)?y:track.stuntGap?0:null;}
function makeInstances(root,name,g,m,records,{dynamic=false}={}){
 const o=new T.InstancedMesh(g,m,records.length),d=new T.Object3D();o.name=name;o.castShadow=false;o.receiveShadow=true;
 records.forEach((p,i)=>{d.position.set(p.x,p.y,p.z);d.rotation.set(p.rx||0,p.yaw||0,p.rz||0);d.scale.set(...(Array.isArray(p.scale)?p.scale:[p.scale||1,p.scale||1,p.scale||1]));d.updateMatrix();o.setMatrixAt(i,d.matrix);if(p.color!=null)o.setColorAt(i,color(p.color));});
 o.computeBoundingSphere();if(dynamic){o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.frustumCulled=false;}root.add(o);return o;
}
function shaderMotion(mat,time,name,code){mat.onBeforeCompile=s=>{s.uniforms.dmLifeTime=time;s.vertexShader='uniform float dmLifeTime;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+code);};mat.customProgramCacheKey=()=> 'dm-life-'+name;return mat;}
function createCrowd(root,track,spec,ground,water,rng,time,mobile,blocked){
 // Real land and adequate setback. Do not position crowds under stacked roads,
 // on steep cliff faces, in water, or across the width of a different branch.
 const records=[],marshals=[],flagPoints=[];
 const half=track.width*.5,stations=track.stuntGap?[START_LINE-18,START_LINE+18,268,560,700,830]:[START_LINE-19,START_LINE+18,252,425,612,805,925];
 const shirts=[0xf14c36,0x39a8d5,0xeed256,0x6fa65c,0xf1f1ed,0x6357a6,0xe784ad,0x3f5570,0xf49f39],skin=[0xe3b58a,0xcc9772,0x976349,0xa97653,0xf0c8a2,0x7a513e];
 function candidate(i,side,l,checkOther=true){
  const p=track.samples[mod(i,track.n)];
  if(track.stuntGap&&inJumpGap(i,track))return null;
  const x=p.x+p.nx*l*side,z=p.z+p.nz*l*side,y=ground(x,z),q=nearest(track,x,z);
  if(y==null||!Number.isFinite(y)||blocked(x,z,.40)||q.d<half+1.05||(water!==null&&y<water+.20))return null;
  const roadY=p.y+(track.stuntGap?rampElevation(i,track):0);
  if(Math.abs(y-roadY)>3.1||Math.abs((ground(x+.35,z)??y)-y)>0.30||Math.abs((ground(x,z+.35)??y)-y)>0.30)return null;
  if(checkOther&&records.some(s=>Math.hypot(s.x-x,s.z-z)<.57))return null;
  return {x,y,z,yaw:Math.atan2(p.x-x,p.z-z)+(rng()-.5)*.32,i,side};
 }
 for(let k=0;k<stations.length;k++){
  const side=k%2?-1:1;
  for(let q=0;q<(mobile?6:11);q++){
   const i=stations[k]+Math.floor(q/2)*3-8,l=half+2.1+(q%2)*.83+(.25*rng());
   let p=candidate(i,side,l)||candidate(i,-side,l);if(!p)continue;
   p.scale=.85+rng()*.23;p.color=shirts[(k*6+q)%shirts.length];p.skin=skin[Math.floor(rng()*skin.length)];p.hair=[0x593b2b,0x362d29,0x90704a,0x51443a][q%4];records.push(p);
  }
  const p=candidate(stations[k]+11,side,half+2.4)||candidate(stations[k]+11,-side,half+2.4);if(p){p.scale=1.05;p.color=0xff971c;p.skin=skin[k%skin.length];p.hair=0xf6df9a;marshals.push(p);}
  if(!track.stuntGap){const f=candidate(stations[k]-12,side,half+1.75,false);if(f)flagPoints.push(f);}
 }
 const all=records.concat(marshals);
 const skinRecords=all.map(p=>({...p,color:p.skin})),hairRecords=all.map(p=>({...p,color:p.hair}));
 // Segmented miniature human silhouettes: tapered torso, neck, hands, shoes,
 // individual hair/helmet, and two articulated arms. Instance colors create
 // genuine outfit diversity, while every instance has a different wave phase.
 if(all.length){
  const torso=combine([geom(new T.CapsuleGeometry(.23,.40,3,10),0,1.055,0,.95,1,.71),geom(new T.CylinderGeometry(.12,.13,.16,9),0,1.43,0)]);
  const legs=combine([-1,1].flatMap(s=>[geom(new T.CapsuleGeometry(.092,.38,2,7),s*.105,.43,0,1,1,.94),geom(new T.BoxGeometry(.18,.115,.26),s*.105,.11,.055)]));
  const head=combine([geom(new T.SphereGeometry(.169,10,7),0,1.60,.014,.96,1.12,.92),geom(new T.SphereGeometry(.048,7,5),0,1.585,.160)]);
  const hair=geom(new T.SphereGeometry(.177,10,6,0,TAU,0,Math.PI*.60),0,1.658,-.015,1,1,.96);
  const arms=combine([-1,1].map(s=>geom(new T.CapsuleGeometry(.081,.40,2,7),s*.25,1.04,0,.92,1,.88)));
  const hands=combine([-1,1].map(s=>geom(new T.SphereGeometry(.073,8,5),s*.25,.778,0,.93,1,.87)));
  const armCode=`
  float side=sign(position.x);
  float wave=.22+max(0.,sin(dmLifeTime*1.2+float(gl_InstanceID)*1.618))*(1.78+.45*sin(dmLifeTime*4.3+float(gl_InstanceID)*.7));
  float ang=wave*side;
  vec2 shoulder=vec2(side*.24,1.32);
  vec2 d=transformed.xy-shoulder;
  transformed.xy=shoulder+mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*d;
  transformed.z+=sin(dmLifeTime*2.1+float(gl_InstanceID)*.3)*.065;
  `;
  makeInstances(root,'Crowd outfits',torso,standard(0xffffff),all);
  makeInstances(root,'Crowd legs and shoes',legs,standard(0x283947),all.map((p,i)=>({...p,color:[0x9bafc3,0x536579,0x7b8a93,0x6a6768][i%4]})));
  makeInstances(root,'Crowd faces',head,standard(0xffffff,{roughness:.91}),skinRecords);
  makeInstances(root,'Crowd hair and caps',hair,standard(0xffffff),hairRecords);
  makeInstances(root,'Articulated cheering sleeves',arms,shaderMotion(standard(0xffffff),time,'crowd-arm',armCode),all);
  makeInstances(root,'Articulated cheering hands',hands,shaderMotion(standard(0xffffff),time,'crowd-hand',armCode),skinRecords);
 }
 // Hi-vis reflective bands and caps identify marshals, not more identical fans.
 if(marshals.length){
  makeInstances(root,'Marshal reflective vest bands',combine([geom(new T.BoxGeometry(.49,.060,.34),0,1.08,0),geom(new T.BoxGeometry(.46,.058,.34),0,1.23,0)]),standard(0xffe48f,{emissive:0x4e4214,emissiveIntensity:.16}),marshals.map(p=>({...p,color:null})));
  makeInstances(root,'Marshal caps',combine([geom(new T.CylinderGeometry(.16,.18,.06,10),0,1.77,0),geom(new T.BoxGeometry(.24,.035,.15),0,1.73,.13)]),standard(0xf8d34c),marshals.map(p=>({...p,color:null})));
 }
 if(flagPoints.length){
  const poles=combine([geom(new T.CylinderGeometry(.036,.045,2.8,7),0,1.4,0),geom(new T.SphereGeometry(.075,8,6),0,2.82,0)]);
  makeInstances(root,'Flag masts',poles,standard(0xbac4cc,{metalness:.46,roughness:.45}),flagPoints.map(p=>({...p,color:null})));
  const flag=new T.PlaneGeometry(1.22,.76,14,4);flag.translate(.61,2.40,0);
  const flagMat=standard(0xffffff,{side:T.DoubleSide,roughness:.63});bakeWindWeights(flag,x=>x/1.22);
  // Checkered double-sided flags with saturated event colours.
  flagMat.onBeforeCompile=((old)=>function(s,r){old.call(this,s,r);s.vertexShader='varying vec2 dmFlagUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndmFlagUV=uv;');s.fragmentShader='varying vec2 dmFlagUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float check=mod(floor(dmFlagUV.x*5.)+floor(dmFlagUV.y*3.),2.);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9),check*.84);
  `);})(flagMat.onBeforeCompile);
  flagMat.customProgramCacheKey=()=> 'dm-race-chequered-flags';installVertexWind(flagMat,{gain:.25,weighted:true,cloth:true});
  makeInstances(root,'Waving chequered race flags',flag,flagMat,flagPoints.map((p,i)=>({...p,color:shirts[(i+1)%shirts.length],yaw:p.yaw+.56,scale:1})));
 }
 // Rain umbrellas are weather-dependent, above grounded spectators only.
 const umbrellas=records.filter((_,i)=>i%4===0);
 let umbrellaRoot=null;
 if(umbrellas.length){
  umbrellaRoot=new T.Group();umbrellaRoot.name='Spectator rain umbrellas';root.add(umbrellaRoot);
  const canopy=geom(new T.ConeGeometry(.59,.28,10),0,2.03,0);
  makeInstances(umbrellaRoot,'Rain umbrella covers',canopy,standard(0xffffff,{roughness:.46,side:T.DoubleSide}),umbrellas);
  makeInstances(umbrellaRoot,'Umbrella handles',geom(new T.CylinderGeometry(.018,.018,.72,5),0,1.61,0),standard(0x35444f),umbrellas.map(p=>({...p,color:null})));
  umbrellaRoot.visible=false;
 }
 return {count:all.length,marshalCount:marshals.length,flags:flagPoints.length,setWeather(w){if(umbrellaRoot)umbrellaRoot.visible=w==='rain'||w==='snow';}};
}
function makeBlade(){const p=[-.24,0,-.06,.24,0,-.06,.30,1.6,-.05,.13,5.1,.04,-.06,5.1,.04,-.13,1.6,-.05,-.24,0,.08,.24,0,.08,.30,1.6,.06,.13,5.1,.06,-.06,5.1,.06,-.13,1.6,.06],i=[0,1,2,0,2,5,5,2,3,5,3,4,6,8,7,6,11,8,11,9,8,11,10,9];for(let j=0;j<6;j++){const k=(j+1)%6;i.push(j,k,j+6,j+6,k,k+6);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(i);g.computeVertexNormals();return g;}
function chooseLand(track,ground,bb,rng,minClear=12,side='any',count=2){
 const found=[],h=track.width*.5;
 for(let i=0;i<120&&found.length<count;i++){
  const a=i*2.39996,R=(side==='outer'?1.05:side==='inner'?.10:.50)+rng()*(side==='outer'?.25:side==='inner'?.36:.62),x=bb.cx+Math.cos(a)*bb.rx*R,z=bb.cz+Math.sin(a)*bb.rz*R,y=ground(x,z);
  if(y==null||y<-.1||ground.blocked?.(x,z,2.2)||nearest(track,x,z).d<h+minClear||found.some(p=>Math.hypot(x-p.x,z-p.z)<13))continue;
  found.push({x,y,z});
 }
 return found;
}
function turbine(root,site,phase){
 const base=new T.Group();base.position.set(site.x,site.y,site.z);base.name='Golden Harvest wind turbine';root.add(base);
 mesh(base,new T.CylinderGeometry(.25,.49,13.8,14),standard(0xe7e9e5),0,6.9,0);
 mesh(base,new T.CylinderGeometry(.69,.80,.50,12),standard(0x9b9e94),0,.25,0);
 const pod=mesh(base,new T.BoxGeometry(.79,.63,1.62),standard(0xf4f1e6),0,13.92,.22);
 const rotor=new T.Group();rotor.name='Spinning three blade rotor';rotor.position.set(0,13.93,1.12);base.add(rotor);
 const bladeMat=standard(0xf7f5e9,{roughness:.41});for(let j=0;j<3;j++){const b=mesh(rotor,makeBlade(),bladeMat);b.rotation.z=j*TAU/3;}
 mesh(rotor,new T.SphereGeometry(.38,12,8),standard(0xdbddd6),0,0,.16);
 return t=>{base.rotation.y=phase*.6+Math.sin(t*.09+phase)*.16;rotor.rotation.z=t*(1.08+.15*phase)+phase;};
}
function createVineyard(root,track,ground,bb,rng,mobile){
 const sites=chooseLand(track,ground,bb,rng,8,'outer',mobile?2:3);
 return sites.map((p,i)=>turbine(root,p,i*.56));
}
function steelBeam(parent,a,b,w,col){const d=V(...b).sub(V(...a)),g=new T.CylinderGeometry(w*.5,w*.5,d.length(),7),m=mesh(parent,g,standard(col,{metalness:.40,roughness:.57}),...(a.map((x,i)=>(x+b[i])*.5)));m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return m;}
function createLift(root,track,ground,bb,rng,mobile){
 const a=chooseLand(track,ground,bb,rng,10,'outer',8);if(a.length<2)return [];
 let A=a[0],B=a[1],score=Infinity;
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const d=Math.hypot(a[i].x-a[j].x,a[i].z-a[j].z);if(d>26&&d<75){let good=true,min=Infinity;for(let k=0;k<=20;k++){const t=k/20,x=T.MathUtils.lerp(a[i].x,a[j].x,t),z=T.MathUtils.lerp(a[i].z,a[j].z,t);min=Math.min(min,nearest(track,x,z).d);}const s=Math.abs(d-46)+Math.max(0,track.width*.5+9-min)*6;if(s<score){score=s;A=a[i];B=a[j];}}}
 const len=Math.hypot(B.x-A.x,B.z-A.z);if(len<20)return [];
 const g=new T.Group();g.name='Glacier Pass operating cableway';root.add(g);
 const p1=V(A.x,A.y+10,A.z),p2=V(B.x,B.y+13,B.z),dir=p2.clone().sub(p1),side=V(dir.z,0,-dir.x).normalize(),cableCol=0x475369;
 const curve=t=>p1.clone().lerp(p2,t).add(V(0,-Math.sin(Math.PI*t)*1.7,0));
 // Raise the cable above all terrain along this segment, including steep snow ridges.
 let deficit=0;for(let k=0;k<=25;k++){const p=curve(k/25),gy=ground(p.x,p.z);if(gy!=null)deficit=Math.max(deficit,gy+5-p.y);const near=nearest(track,p.x,p.z);if(near.d<track.width*.5+2)deficit=Math.max(deficit,near.y+7-p.y);}p1.y+=deficit;p2.y+=deficit;
 for(const [site,pt] of [[A,p1],[B,p2]]){
  steelBeam(g,[site.x,site.y,site.z],pt.toArray(),.52,0x546877);
  const c=pt.clone();const p=c.clone().addScaledVector(side,-2.4),q=c.clone().addScaledVector(side,2.4);steelBeam(g,p.toArray(),q.toArray(),.38,0x6c8190);
  for(const terminal of [p,q])mesh(g,new T.SphereGeometry(.46,10,6),standard(0x43515d,{metalness:.48}),...terminal.toArray());
 }
 const cordMat=standard(cableCol,{metalness:.38,roughness:.65});for(const sg of [-1,1]){
  const pts=Array.from({length:22},(_,i)=>curve(i/21).addScaledVector(side,sg*1.45));
  mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts),40,.046,5,false),cordMat);
 }
 const cabins=[],mat=standard(0xda4236,{roughness:.40}),glass=standard(0x7fbac9,{roughness:.18,metalness:.16});
 for(let i=0;i<(mobile?3:4);i++){
  const car=new T.Group();g.add(car);car.name='Suspended moving gondola';
  mesh(car,new T.BoxGeometry(1.55,1.57,1.39),mat,0,-1.65,0);
  mesh(car,new T.BoxGeometry(1.58,.82,1.43),glass,0,-1.45,0);
  mesh(car,new T.CylinderGeometry(.057,.057,.87,6),standard(0x3b4e59),0,-.46,0);
  cabins.push({car,i});
 }
 return [t=>{for(const {car,i} of cabins){const f=(t*.017+i/cabins.length)%1,forward=i%2===0,u=forward?f:1-f,pt=curve(u).addScaledVector(side,forward?1.45:-1.45);car.position.copy(pt);car.rotation.set(Math.sin(t*.5+i)*.035,Math.atan2(dir.x,dir.z),Math.cos(t*.6+i)*.040);}}];
}
const pixelLetters={R:['110','101','110','101','101'],A:['010','101','111','101','101'],C:['111','100','100','100','111'],E:['111','100','110','100','111'],N:['101','111','111','111','101'],I:['111','010','010','010','111'],G:['111','100','101','101','111'],H:['101','101','111','101','101'],T:['111','010','010','010','010']};
function ledWord(word){const parts=[];let x=-((word.length*4-1)*.15)/2;for(const char of word){const p=pixelLetters[char]||pixelLetters.R;for(let j=0;j<5;j++)for(let i=0;i<3;i++)if(p[j][i]==='1')parts.push(geom(new T.BoxGeometry(.124,.124,.045),x+i*.15,(2-j)*.15,0));x+=.60;}return combine(parts);}
function createNeon(root,track,ground,bb,rng,mobile){
 const sites=chooseLand(track,ground,bb,rng,4,'inner',mobile?2:3),list=[];
 sites.forEach((p,i)=>{
  const g=new T.Group();g.position.set(p.x,p.y,p.z);g.rotation.y=Math.atan2(bb.cx-p.x,bb.cz-p.z);g.name='Neon Midnight illuminated marquee';root.add(g);
  mesh(g,new T.BoxGeometry(3.0,5.5,.38),standard(0x35425b,{roughness:.43,metalness:.29}),0,2.75,0);
  mesh(g,new T.BoxGeometry(3.5,1.32,.24),standard(0x233449,{roughness:.38,metalness:.36}),0,4.0,.34);
  const neon=new T.MeshBasicMaterial({color:color([0x3ce7ff,0xff8bd7,0xffdb68][i%3]),toneMapped:false});
  const letters=mesh(g,ledWord(i===1?'NIGHT':'RACE'),neon,0,4,.52);letters.name='Animated luminous RACE lettering';
  const strips=[];for(let j=0;j<3;j++){let strip=mesh(g,new T.BoxGeometry(2.64,.075,.08),neon.clone(),0,2.8+j*.25,.24);strips.push(strip);}
  list.push(t=>{for(let j=0;j<strips.length;j++)strips[j].material.color.copy(neon.color).multiplyScalar(.55+.45*(.5+.5*Math.sin(t*1.4+j*1.6+i)));});
 });return list;
}
function gullGeo(){
 const p=[0,0,.38,0,0,-.32,-.88,0,-.09,-.16,0,.06,0,0,.38,0,0,-.32,.88,0,-.09,.16,0,.06],i=[0,3,1,3,2,1,4,5,7,7,5,6],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(i);g.computeVertexNormals();return g;
}
function createBirds(root,bb,track,time,rng,mobile,theme){
 const count=mobile?6:13,records=Array.from({length:count},(_,i)=>({x:bb.cx,y:25,z:bb.cz,scale:.48+rng()*.42,color:theme==='rainforest'?[0xe9a82b,0xdb4d37,0x6c9bb2][i%3]:theme==='canyon'?0x554c42:0xf2f4ee}));
 const material=shaderMotion(standard(0xffffff,{side:T.DoubleSide,roughness:.86}),time,'birds',`
 transformed.y+=abs(position.x)*(sin(dmLifeTime*6.7+float(gl_InstanceID)*1.27)*.24+.24*sin(dmLifeTime*.58+float(gl_InstanceID)*.81));
 `);
 const birds=makeInstances(root,'Flocking '+theme+' birds',gullGeo(),material,records,{dynamic:true}),obj=new T.Object3D(),top=Math.max(...track.samples.map(p=>p.y));
 const update=t=>{for(let i=0;i<count;i++){const a=t*.23+i*.40,r=10+(i%5)*1.7,cx=bb.cx+Math.cos(t*.025)*bb.rx*.48,cz=bb.cz+Math.sin(t*.035)*bb.rz*.42;
  obj.position.set(cx+Math.cos(a)*r,top+9+Math.sin(t*.9+i)*1.5+(i%3)*.45,cz+Math.sin(a)*r*.72);obj.rotation.set(0,-a-.2,.17);obj.scale.setScalar(records[i].scale);obj.updateMatrix();birds.setMatrixAt(i,obj.matrix);}birds.instanceMatrix.needsUpdate=true;};
 return {update,setWeather(w){birds.visible=w!=='snow'&&w!=='night';}};
}
function makeWaterway(scene,track,bb,ground,y,mode){
 if(y==null)return [];
 // Search genuine water, not the road's projected plane; choose a long segment
 // and validate every point against the terrain and driving corridor.
 let best=null;const max=mode==='harbour'?1.64:1.10;
 for(let angle=0;angle<TAU;angle+=.35){for(let R=.14;R<max;R+=.16){
  const x=bb.cx+Math.cos(angle)*bb.rx*R,z=bb.cz+Math.sin(angle)*bb.rz*R;
  for(let a=0;a<TAU;a+=Math.PI/3){let half=mode==='harbour'?10:9,good=true;for(let k=-half;k<=half;k+=2){const xx=x+Math.cos(a)*k,zz=z+Math.sin(a)*k,gy=ground(xx,zz);if((gy!==null&&gy>y-.30)||nearest(track,xx,zz).d<track.width*.5+6){good=false;break;}}if(good){best={x,z,a,half};return best;}}
 }}return best?[best]:[];
}
function boatMesh(root,paint){
 const b=new T.Group();b.name='Moving coastal boat';root.add(b);
 const shape=new T.Shape();shape.moveTo(0,2.15);shape.quadraticCurveTo(1.05,.7,.67,-1.64);shape.lineTo(-.67,-1.64);shape.quadraticCurveTo(-1.05,.7,0,2.15);
 const hull=new T.ExtrudeGeometry(shape,{depth:.52,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.075,bevelThickness:.06});hull.rotateX(Math.PI*.5);mesh(b,hull,standard(0xf0f0e6),0,.37,0);
 mesh(b,new T.BoxGeometry(1.24,.16,2.35),standard(paint),0,.44,-.10);
 mesh(b,new T.CylinderGeometry(.045,.062,3.4,7),standard(0xd2ccc0),0,2.08,0);
 const sail=new T.BufferGeometry();sail.setAttribute('position',new T.Float32BufferAttribute([0,.91,0,0,3.87,0,.24,1.02,-1.43],3));sail.computeVertexNormals();mesh(b,sail,standard(0xffefcf,{side:T.DoubleSide,roughness:.64}));
 const wake=new T.BufferGeometry();wake.setAttribute('position',new T.Float32BufferAttribute([-.36,.1,-1.5,.36,.1,-1.5,-1.62,.1,-5.3,1.62,.1,-5.3],3));wake.setAttribute('color',new T.Float32BufferAttribute([1,1,1,.5,1,1,1,.5,1,1,1,0,1,1,1,0],4));wake.setIndex([0,2,1,1,2,3]);mesh(b,wake,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,color:0xf0ffff}));
 return b;
}
function createBoats(root,scene,track,bb,ground,water,mode){
 if(water==null)return [];const path=makeWaterway(scene,track,bb,ground,water,mode);if(!path||!Number.isFinite(path.x)||!Number.isFinite(path.z))return [];
 const {x,z,a,half}=path,boat=boatMesh(root,mode==='harbour'?0xd47839:0x3683ce);
 // Smooth turnarounds, path plus hull footprint stays inside sampled water.
 return [t=>{const phase=t*.11,f=Math.sin(phase),heading=Math.cos(phase)>0?a:a+Math.PI;boat.position.set(x+Math.cos(a)*half*.72*f,water+.055*Math.sin(t*1.6),z+Math.sin(a)*half*.72*f);boat.rotation.set(.025*Math.sin(t*.82),Math.PI*.5-heading,.037*Math.sin(t*1.3));}];
}
function crane(root,site){
 const g=new T.Group();g.name='Harbour Rush operating quay crane';g.position.set(site.x,site.y,site.z);root.add(g);
 const metal=standard(0xddab36,{metalness:.3,roughness:.46});
 mesh(g,new T.BoxGeometry(3.4,.42,3.4),metal,0,.21,0);
 mesh(g,new T.CylinderGeometry(.59,.68,9,10),metal,0,4.7,0);
 const head=new T.Group();head.name='Rotating crane boom';head.position.y=9.3;g.add(head);
 mesh(head,new T.BoxGeometry(8.4,.47,.59),metal,3.0,0,0);
 mesh(head,new T.BoxGeometry(1.5,.76,1.50),standard(0xcfd5d1,{roughness:.32}),-.8,.1,-.1);
 steelBeam(head,[0,0,0],[1.1,2.8,0],.23,0xb78a32);steelBeam(head,[1.1,2.8,0],[6.9,0,0],.13,0x59626c);
 const trolley=new T.Group();trolley.position.x=5.0;head.add(trolley);
 const wire=mesh(trolley,new T.CylinderGeometry(.038,.038,1,6),standard(0x434f57),0,-1,0);const cargo=new T.Group();cargo.name='Hoisted cargo';trolley.add(cargo);mesh(cargo,new T.BoxGeometry(2.0,1.12,1.03),standard(0x4487a7,{metalness:.27,roughness:.56}));
 for(let i=0;i<5;i++)for(const side of [-1,1])mesh(cargo,new T.BoxGeometry(.055,1.03,.045),standard(0x81b4c4),-.8+i*.40,0,side*.53);
 // All repeating cargo ribs merged into one static geometry for low draw.
 const ribs=cargo.children.slice(1);const ribGeoms=ribs.map(o=>o.geometry.clone().translate(...o.position.toArray()));ribs.forEach(o=>cargo.remove(o));mesh(cargo,combine(ribGeoms),standard(0x81b4c4));
 return t=>{head.rotation.y=.35+Math.sin(t*.22)*.62;trolley.position.x=4.7+Math.sin(t*.49)*1.4;const d=2.9+Math.sin(t*.51+1.2)*1.45;wire.scale.y=d;wire.position.y=-d*.5;cargo.position.set(0,-d-.55,0);cargo.rotation.z=Math.sin(t*.6)*.026;};
}
function createDock(root,scene,track,bb,ground,water,rng){
 const site=chooseLand(track,ground,bb,rng,8,'outer',1)[0]||chooseLand(track,ground,bb,rng,8,'inner',1)[0];return [...(site?[crane(root,site)]:[]),...createBoats(root,scene,track,bb,ground,water,'harbour')];
}
function createLanterns(root,track,ground,bb,rng,time,mobile){
 const found=chooseLand(track,ground,bb,rng,4,'inner',mobile?6:10),records=[];
 const pole=combine([geom(new T.CylinderGeometry(.064,.085,2.9,8),0,1.45,0),geom(new T.BoxGeometry(1.35,.11,.12),.33,2.80,0)]);
 const cloth=geom(new T.SphereGeometry(.38,14,10),.79,2.34,0,.89,1.12,.89);
 const trim=combine([geom(new T.CylinderGeometry(.18,.18,.10,10),.79,2.70,0),geom(new T.CylinderGeometry(.17,.17,.10,10),.79,1.96,0),geom(new T.CylinderGeometry(.035,.035,.34,6),.79,1.77,0)]);
 for(let i=0;i<found.length;i++)records.push({...found[i],yaw:i*.71,color:[0xe64b45,0xf1a83b,0xed759a][i%3]});
 if(!records.length)return [];
 makeInstances(root,'Japanese lantern supports',pole,standard(0x613f30),records.map(p=>({...p,color:null})));
 const sway=`
  float d=sin(dmLifeTime*1.19+float(gl_InstanceID)*1.12)*.075;
  transformed.x+=d*(2.82-position.y);
  transformed.z+=cos(dmLifeTime*1.33+float(gl_InstanceID))*.085*(2.82-position.y);
 `;
 const lampMat=shaderMotion(standard(0xffffff,{emissive:0x733017,emissiveIntensity:.22,roughness:.54}),time,'lanterns',sway);
 makeInstances(root,'Swaying Japanese paper lanterns',cloth,lampMat,records);
 makeInstances(root,'Lantern caps and tassels',trim,shaderMotion(standard(0x674333),time,'lantern-tassels',sway),records.map(p=>({...p,color:null})));
 return {update(){},setWeather(w){lampMat.emissiveIntensity=w==='night'?1.45:w==='rain'?.46:.22;}};
}
function createLeaves(root,track,ground,bb,time,rng,mobile,theme){
 const count=mobile?38:82,records=[],palette=theme==='zen'?[0xffbed6,0xf47fa9,0xfe93ba]:[0xee9c36,0xcf4d27,0xf3c55a,0xb84a29];
 for(let i=0;i<count*3&&records.length<count;i++){const p=track.samples[Math.floor(rng()*track.n)],side=rng()<.5?-1:1,l=track.width*.5+4.5+rng()*6,x=p.x+p.nx*l*side,z=p.z+p.nz*l*side,y=ground(x,z);if(y==null||y<0||nearest(track,x,z).d<track.width*.5+3.5)continue;records.push({x,y,z,yaw:rng()*TAU,scale:.10+rng()*.095,color:palette[i%palette.length]});}
 if(!records.length)return [];
 // One bent diamond geometry per drifting leaf/petal, no transparent sprites.
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,.5,-.28,.06,0,0,.16,-.5,.26,.07,0,0,.035,0],3));g.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);g.computeVertexNormals();
 const m=shaderMotion(standard(0xffffff,{side:T.DoubleSide,roughness:.74}),time,'drifting-petals','transformed.y+=sin(dmLifeTime*2.4+float(gl_InstanceID))*.17;');
 const o=makeInstances(root,theme==='zen'?'Falling cherry petals':'Wind driven autumn leaves',g,m,records,{dynamic:true}),d=new T.Object3D();
 return [t=>{for(let i=0;i<records.length;i++){const p=records[i],phase=(t*.13+i*.618)%1;d.position.set(p.x+Math.sin(t*.65+i)*.65,p.y+.16+3.5*(1-phase),p.z+Math.sin(t*.46+i*.71)*1.1);d.rotation.set(t*.83+i,t*.54+i*.4,t*.72+i);d.scale.setScalar(p.scale);d.updateMatrix();o.setMatrixAt(i,d.matrix);}o.instanceMatrix.needsUpdate=true;}];
}
function createDust(root,track,ground,bb,rng,mobile){
 const sites=chooseLand(track,ground,bb,rng,9,'inner',mobile?1:2);
 if(!sites.length)return [];
 const count=mobile?64:120,pos=new Float32Array(count*sites.length*3),alpha=new Float32Array(count*sites.length),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('opacity',new T.BufferAttribute(alpha,1));g.attributes.position.setUsage(T.DynamicDrawUsage);
 const m=new T.ShaderMaterial({uniforms:{dustColor:{value:color(0xcaa570)}},vertexShader:`attribute float opacity; varying float dmOpacity;
 void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(85./max(1.,-mv.z),1.2,8.0);dmOpacity=opacity;}`,fragmentShader:`uniform vec3 dustColor;varying float dmOpacity;void main(){float r=length(gl_PointCoord-.5)*2.;float a=(1.-smoothstep(.12,1.,r))*dmOpacity;if(a<.004)discard;gl_FragColor=vec4(dustColor,a);}`,transparent:true,depthWrite:false,blending:T.NormalBlending});
 const pts=new T.Points(g,m);pts.name='Miniature canyon dust whirl';pts.frustumCulled=false;root.add(pts);
 const update=t=>{for(let s=0;s<sites.length;s++){const p=sites[s];for(let i=0;i<count;i++){const k=s*count+i,v=(i/count+t*.07)%1,a=t*(1.8-v*.8)+i*2.39996,r=.32+v*1.35;pos[k*3]=p.x+Math.cos(t*.17+s)*1.2+Math.cos(a)*r;pos[k*3+1]=p.y+.1+v*3.4;pos[k*3+2]=p.z+Math.sin(t*.13+s)*.7+Math.sin(a)*r;alpha[k]=(.04+.09*(1-v))*Math.sin(Math.PI*v);}}g.attributes.position.needsUpdate=true;g.attributes.opacity.needsUpdate=true;};
 return {update,setWeather(w){pts.visible=w==='sun'||w==='night';}};
}

function createForestCascade(root,track,bb,ground,water,time){
 if(water===null)return [];
 let best=null;
 for(let a=0;a<TAU;a+=.24){
  for(let R=.14;R<.71;R+=.10){
   const x=bb.cx+Math.cos(a)*bb.rx*R,z=bb.cz+Math.sin(a)*bb.rz*R;
   if((ground(x,z)??99)>water-.20||nearest(track,x,z).d<track.width*.5+8)continue;
   for(let ang=0;ang<TAU;ang+=.46){
    const dx=Math.cos(ang),dz=Math.sin(ang);let heights=[],ok=true,last=-1e9;
    for(let d=0;d<=18;d+=1.5){
     const xx=x+dx*d,zz=z+dz*d,g=ground(xx,zz);
     if(g==null||nearest(track,xx,zz).d<track.width*.5+3.8||ground.blocked?.(xx,zz,.9)){ok=false;break;}
     if(g<last-.27){ok=false;break;}last=g;heights.push(g);
     if(d>=6&&g>water+2.0){const score=(g-water)/Math.max(1,d)+.04*(g-water);if(!best||score>best.score)best={x,z,dx,dz,d,score,heights:[...heights]};break;}
    }
   }
  }
 }
 if(!best)return [];
 const {x,z,dx,dz,d,heights}=best,positions=[],uv=[],idx=[];
 // Ribbon conforms to the actual downhill land. Where the slope breaks over
 // the pond we add curved spill geometry and bright aerated foam.
 for(let i=0;i<heights.length;i++){
  const fromLake=i*1.5,u=i/(heights.length-1),X=x+dx*fromLake,Z=z+dz*fromLake,Y=Math.max(water+.027,heights[i]+.16),width=.66+.25*Math.sin(u*Math.PI)+.15*(1-u);
  for(let sign of [-1,1]){positions.push(X-dz*width*sign,Y,Z+dx*width*sign);uv.push((sign+1)*.5,u*d*.45);}
  if(i<heights.length-1){const k=i*2;idx.push(k,k+2,k+1,k+1,k+2,k+3);}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
 const m=new T.MeshPhysicalMaterial({color:0x86cfd2,roughness:.22,metalness:.04,clearcoat:.9,clearcoatRoughness:.17,side:T.DoubleSide});
 m.onBeforeCompile=s=>{s.uniforms.dmLifeTime=time;s.vertexShader='varying vec2 dmStreamUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndmStreamUV=uv;');s.fragmentShader='uniform float dmLifeTime; varying vec2 dmStreamUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float wave1=sin(dmStreamUV.y*11.4+dmLifeTime*5.2+sin(dmStreamUV.x*31.)*.83);
  float wave2=sin(dmStreamUV.y*22.8+dmLifeTime*7.8+cos(dmStreamUV.x*40.)*.64);
  float edge=1.-smoothstep(.02,.14,min(dmStreamUV.x,1.-dmStreamUV.x));
  float foam=smoothstep(.27,1.35,wave1+wave2*.63)*(.31+.53*edge);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.91,.90),foam);
 `);};m.customProgramCacheKey=()=> 'dm-life-stream-cascade';
 const stream=mesh(root,geo,m);stream.name='Animated rainforest stream cascade';stream.receiveShadow=true;
 const foamGeo=new T.RingGeometry(.22,.27,28);foamGeo.rotateX(-Math.PI*.5);
 const circles=[];
 for(let i=0;i<3;i++){const f=mesh(root,foamGeo,new T.MeshBasicMaterial({color:0xd9f9f5,transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide}),x,water+.035,z);f.name='Spillway foam ripple';circles.push(f);}
 return [t=>{circles.forEach((f,i)=>{const a=(t*.46+i/3)%1;f.scale.setScalar(.75+3.4*a);f.material.opacity=(1-a)*.29;});}];
}
function createBuoys(root,track,bb,ground,water,rng,mobile){
 if(water===null)return [];
 const list=[];
 for(let i=0;i<100&&list.length<(mobile?4:7);i++){const a=i*2.39996,R=.25+rng()*.8,x=bb.cx+Math.cos(a)*bb.rx*R,z=bb.cz+Math.sin(a)*bb.rz*R,y=ground(x,z);
  if(y==null||y>water-.5||nearest(track,x,z).d<track.width*.5+6||list.some(p=>Math.hypot(x-p.x,z-p.z)<6))continue;list.push({x,y:water,z,yaw:rng()*TAU,color:i%2?0xe74637:0xf1c245});}
 if(!list.length)return [];
 const geo=combine([geom(new T.CylinderGeometry(.32,.42,.35,12),0,.05,0),geom(new T.ConeGeometry(.24,.55,10),0,.49,0),geom(new T.SphereGeometry(.09,8,6),0,.82,0)]);
 const b=makeInstances(root,'Bobbling lagoon markers',geo,standard(0xffffff,{roughness:.43}),list,{dynamic:true}),d=new T.Object3D();
 return [t=>{for(let i=0;i<list.length;i++){const p=list[i];d.position.set(p.x,p.y+.07*Math.sin(t*1.6+i),p.z);d.rotation.set(.11*Math.sin(t*1.2+i),p.yaw,.12*Math.cos(t*1.5+i));d.scale.setScalar(1);d.updateMatrix();b.setMatrixAt(i,d.matrix);}b.instanceMatrix.needsUpdate=true;}];
}
/** Append scene-specific life without replacing terrain, physics or existing original effects. */
export function createCircuitLife(scene,track,spec,{mobile=false}={}){
 const root=new T.Group();root.name='V29 animated circuit life · '+spec.name;const ground=groundSampler(scene),water=waterLevel(scene,track),bb=bounds(track),rng=random((spec.seed||7133)+921),time={value:0};scene.add(root);
 const blocked=sceneryAvoidance(scene);ground.blocked=blocked;
 const crowd=createCrowd(root,track,spec,ground,water,rng,time,mobile,blocked),tasks=[],weatherTasks=[w=>crowd.setWeather(w)];
 const register=(item)=>{if(!item)return;if(Array.isArray(item)){item.forEach(register);return;}if(typeof item==='function'){tasks.push(item);return;}if(item.update)tasks.push(item.update);if(item.setWeather)weatherTasks.push(item.setWeather);};
 const biome=spec.biome;
 if(biome==='alpine')register(createLift(root,track,ground,bb,rng,mobile));
 if(biome==='vineyard')register(createVineyard(root,track,ground,bb,rng,mobile));
 if(biome==='neon')register(createNeon(root,track,ground,bb,rng,mobile));
 if(biome==='docks')register(createDock(root,scene,track,bb,ground,water,rng));
 if(biome==='zen'){register(createLanterns(root,track,ground,bb,rng,time,mobile));register(createLeaves(root,track,ground,bb,time,rng,mobile,biome));}
 if(biome==='autumn'){register(createLeaves(root,track,ground,bb,time,rng,mobile,biome));register(createBirds(root,bb,track,time,rng,mobile,biome));}
 if(biome==='rainforest'){register(createForestCascade(root,track,bb,ground,water,time));register(createBirds(root,bb,track,time,rng,mobile,biome));register(createBuoys(root,track,bb,ground,water,rng,mobile));}
 if(biome==='canyon'){register(createDust(root,track,ground,bb,rng,mobile));register(createBirds(root,bb,track,time,rng,mobile,biome));}
 if(biome==='island'){register(createBoats(root,scene,track,bb,ground,water,'lagoon'));register(createBuoys(root,track,bb,ground,water,rng,mobile));register(createBirds(root,bb,track,time,rng,mobile,biome));}
 // Cascade already has the authored lighthouse, sails, pennants and gulls.
 let last=-1;
 const update=t=>{if(!Number.isFinite(t))return;time.value=t;if(t>=last&&t-last<1/(mobile?20:30))return;last=t;for(const fn of tasks)fn(t);};
 const setWeather=w=>{for(const fn of weatherTasks)fn(w);};
 update(0);setWeather(spec.weather||'sun');
 let draw=0,tri=0;root.traverse(o=>{if(o.isMesh||o.isPoints){draw++;if(o.isMesh)tri+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.count||1);}});
 return {root,update,setWeather,stats:{spectators:crowd.count,marshals:crowd.marshalCount,flags:crowd.flags,animations:tasks.length,drawCalls:draw,triangles:tri}};
}
