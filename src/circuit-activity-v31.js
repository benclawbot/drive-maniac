// Local moving scenery: every service lane is checked against the full road
// network and actual terrain before a single animation is constructed.
// One reusable instanced batch per geometry/material role, compact near-camera
// updates, deterministic motion. Decorations never enter the race physics.
import * as T from 'three';
import {installVertexWind,bakeWindWeights} from './nature-motion.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const TAU=Math.PI*2,clamp=T.MathUtils.clamp;
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function nearestRoute(track,x,z){
 let d2=Infinity,hit=null;for(let i=0;i<track.n;i++){
  const a=track.samples[i],b=track.samples[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1),px=a.x+t*dx,pz=a.z+t*dz,d=(px-x)**2+(pz-z)**2;
  if(d<d2){d2=d;hit={d:Math.sqrt(d),y:a.y+(b.y-a.y)*t,index:i+t};}
 }return hit;
}
function reserveRadius(p){return Number.isFinite(p?.r)?p.r:Number.isFinite(p?.radius)?p.radius:5;}
function footprintClear(reserved,x,z,pad=2){return !reserved.some(p=>Math.hypot(x-(p.x??0),z-(p.z??0))<reserveRadius(p)+pad);}
function safePath(track,near,ground,reserved,station,side,waterY=null,water=false,seed=0){
 const half=track.width*.5,total=track.length,step=total/track.n;
 for(const extra of (water?[14,21,29,37,45,55]:[5.8,8,11.2,14.6]))for(const shift of [0,-7,7,-13,13]){
  const i=(station+Math.round(shift/step)+track.n)%track.n,p=track.samples[i],s=track.samples[(i+1)%track.n];
  const dx=s.x-p.x,dz=s.z-p.z,l=Math.hypot(dx,dz)||1,tx=dx/l,tz=dz/l,nx=p.nx,nz=p.nz;
  // Worksite/service lane, entirely outside the curb including vehicle extent.
  const center={x:p.x+nx*(half+extra)*side,z:p.z+nz*(half+extra)*side},len=water?23:18.8;
  const points=[];let grade=0,valid=true;
  for(let j=0;j<=12;j++){
   const u=(j/12-.5)*len,curve=.45*Math.sin(j/12*Math.PI+seed),
    x=center.x+tx*u+nx*curve,z=center.z+tz*u+nz*curve,q=near(x,z),gy=ground(x,z);
   if(!q||q.d<half+3.4||!footprintClear(reserved,x,z,2.5)||ground.blocked?.(x,z,2.1)||!Number.isFinite(gy)){valid=false;break;}
   if(water){if(!Number.isFinite(waterY)||gy>waterY-.20){valid=false;break;}}
   else if(Math.abs(gy-p.y)>5.2||Number.isFinite(waterY)&&gy<waterY+.24){valid=false;break;}
   const y=water?waterY+.035:gy;
   if(points.length)grade=Math.max(grade,Math.abs(y-points.at(-1).y)/(len/12));
   points.push({x,y,z});
  }
  if(valid&&grade<.40)return {station:i,side,points,water,tx,tz,center,length:len};
 }
 return null;
}
export function planCircuitActivity(track,spec,{near,ground,mobile=false,reserved=[],waterY=null}={}){
 if(!track||!ground||track.stuntGap)return [];
 near??=((x,z)=>nearestRoute(track,x,z));
 const n=track.n,desired=mobile?12:18,spacing=n/desired,base=Number(spec.seed)||325,rand=rng(base^0xbb301);
 const out=[],occupied=reserved.slice(),theme=spec.biome||'vineyard';
 // Include the opening straight explicitly, plus equivalent spacing throughout
 // the longer nested loops. Alternate sides; use only a safe side.
 for(let k=0;k<desired;k++){
  const station=Math.round((130+k*spacing)%n),side=k%2?1:-1;
  const boat=(theme==='island'||theme==='docks')&&k%3===1;
  let path=boat?(safePath(track,near,ground,occupied,station,side,waterY,true,k)||safePath(track,near,ground,occupied,station,-side,waterY,true,k)):null;
  if(!path)path=safePath(track,near,ground,occupied,station,side,waterY,false,k)||safePath(track,near,ground,occupied,station,-side,waterY,false,k);
  if(!path)continue;
  path.theme=theme;path.phase=rand()*TAU;path.speed=.038+rand()*.021;path.color=[0xf25d45,0x6dd34d,0xffbf32,0x318ff2,0xe26ddf,0x26c9ce,0xff8c31][k%7];
  out.push(path);
  // The whole moving lane is reserved, not just the starting position.
  for(let i=0;i<path.points.length;i+=3){const a=path.points[i];occupied.push({x:a.x,z:a.z,r:3.1,kind:'activity'});}
  const last=path.points.at(-1);occupied.push({x:last.x,z:last.z,r:3.1,kind:'activity'});
 }
 return out;
}
// Compact viewing stations are closer to the road than a scenic service lane,
// but their complete footprint remains outside both kerbs and servicing tracks.
// They are distributed independently of landmark districts, then reserved for
// the subsequent static scenery/foliage pass.
export function planActivityHubs(track,spec,{near,ground,mobile=false,reserved=[],waterY=null}={}){
 if(!track||!ground||track.stuntGap)return [];
 near??=((x,z)=>nearestRoute(track,x,z));const half=track.width*.5,step=track.length/track.n,n=track.n,occupied=reserved.slice(),out=[],count=mobile?12:18;
 for(let k=0;k<count;k++){
  const station=Math.round((130+k*n/count)%n);
  let found=null;
  for(const side of (k%2?[1,-1]:[-1,1]))for(const shift of [0,-6,6,-12,12,-18,18]){
   if(found)break;const q=(station+Math.round(shift/step)+n)%n,p=track.samples[q];
   for(const extra of [3.6,5.4,7.1,9.0]){
    const x=p.x+p.nx*(half+extra)*side,z=p.z+p.nz*(half+extra)*side,y=ground(x,z),radius=2.35;
    if(!Number.isFinite(y)||Math.abs(y-p.y)>2.9||near(x,z).d<half+radius+.85||!footprintClear(occupied,x,z,radius)||ground.blocked?.(x,z,radius))continue;
    if(Number.isFinite(waterY)&&y<waterY+.30)continue;
    let lo=y,hi=y,valid=true;
    for(let i=0;i<8;i++){const a=i*TAU/8,xx=x+Math.cos(a)*radius,zz=z+Math.sin(a)*radius,gy=ground(xx,zz);
     if(!Number.isFinite(gy)||near(xx,zz).d<half+.52||Number.isFinite(waterY)&&gy<waterY+.18){valid=false;break;}
     lo=Math.min(lo,gy);hi=Math.max(hi,gy);
    }
    if(!valid||hi-lo>1.15)continue;
    found={x,y:hi,baseY:lo,z,r:radius,station:q,yaw:Math.atan2(p.x-x,p.z-z),phase:k*.89,theme:spec.biome,style:k%3};
    break;
   }
  }
  if(found){out.push(found);occupied.push({...found,kind:'activity-hub'});}
 }
 return out;
}
function coloredGeometry(parts){
 const geoms=[];
 for(const [src,pos,scale,col] of parts){
  const g=src.index?src.toNonIndexed():src.clone();g.scale(...scale);g.translate(...pos);
  const c=new T.Color(col),p=g.attributes.position,colors=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++)colors.set([c.r,c.g,c.b],i*3);
  g.setAttribute('color',new T.BufferAttribute(colors,3));geoms.push(g);
 }
 return mergeGeometries(geoms,false);
}
function fanLowerGeometry(){
 const parts=[];
 for(const s of [-1,1]){
  parts.push([new T.CapsuleGeometry(.085,.28,2,6),[s*.105,.35,0],[1,1,1],0x35455d]);
  parts.push([new T.BoxGeometry(.19,.12,.26),[s*.105,.09,.04],[1,1,1],0x263039]);
 }
 parts.push([new T.SphereGeometry(.158,8,6),[0,1.37,0],[1,1.1,1],0xd4a27c]);
 parts.push([new T.SphereGeometry(.162,8,5,0,TAU,0,Math.PI*.57),[0,1.42,0],[1,1,1],0x553c29]);
 return coloredGeometry(parts);
}
function pennantGeometry(){
 // The flag is only 35–44 cm wide and 34–51 cm tall. A 6×4 grid
 // resolves the gust curvature at race-camera distance with half the triangles.
 const g=new T.PlaneGeometry(1,1,6,4);
 const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const f=p.getY(i)+.5;p.setX(i,p.getX(i)*(.03+.97*f));}
 g.computeVertexNormals();return bakeWindWeights(g,(_x,y)=>.5-y);
}
function balloonGeometry(){
 const g=new T.SphereGeometry(.5,18,12),p=g.attributes.position,ca=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){const a=(Math.atan2(p.getZ(i),p.getX(i))+TAU)%TAU,j=Math.floor(a/TAU*12),c=new T.Color(j%2?0xfff4cf:0xffffff);const scale=j%2?.72:1;ca.set([c.r*scale,c.g*scale,c.b*scale],i*3);}
 g.setAttribute('color',new T.BufferAttribute(ca,3));g.scale(3.45,4.3,3.45);g.translate(0,2.6,0);
 const parts=[[new T.BoxGeometry(1.10,.83,1.0),[0,-.04,0],[1,1,1],0xc38b48]];
 for(const x of [-.43,.43])for(const z of [-.38,.38])parts.push([new T.CylinderGeometry(.024,.024,1.32,5),[x,.76,z],[1,1,1],0x6e5945]);
 const base=coloredGeometry(parts);return mergeGeometries([g.toNonIndexed(),base],false);
}
const material=(color,o={})=>new T.MeshStandardMaterial({color,roughness:.75,...o});
function createBatcher(root,textures={}){
 const tex=(...keys)=>{for(const k of keys)if(textures[k]?.isTexture)return textures[k];return null;};
 const shapes={
  box:new T.BoxGeometry(1,1,1),round:new RoundedBoxGeometry(1,1,1,1,.095),cyl:new T.CylinderGeometry(.5,.5,1,10),
  ball:new T.SphereGeometry(.5,10,6),capsule:new T.CapsuleGeometry(.5,1,2,8),
  torus:new T.TorusGeometry(.4,.1,6,20),cone:new T.ConeGeometry(.5,1,8),fanLower:fanLowerGeometry(),balloon:balloonGeometry(),pennant:pennantGeometry()
 },mats={
  paint:material(0xffffff,{roughness:.42,metalness:.08}),rubber:material(0x23272b,{roughness:.95}),
  metal:material(0xb8c6cc,{metalness:.48,roughness:.52,map:tex('metal')}),glass:material(0x3a6579,{roughness:.19,metalness:.25}),
  cloth:material(0xffffff,{roughness:.9}),flagCloth:installVertexWind(material(0xffffff,{roughness:.9,side:T.DoubleSide}),{gain:.34,weighted:true,cloth:true}),face:material(0xb98765,{roughness:.8}),
  ground:material(0xffffff,{roughness:.96,map:tex('gravel','sand','rock')}),stone:material(0xa5a79d,{roughness:.93,map:tex('stone','rock')}),
  wood:material(0xffffff,{roughness:.86,map:tex('wood')}),fanBase:material(0xffffff,{roughness:.87,vertexColors:true}),balloonMat:material(0xffffff,{roughness:.48,vertexColors:true}),
  ember:material(0xffffff,{emissive:0xffbe64,emissiveIntensity:.62,roughness:.4}),
  lamp:new T.MeshBasicMaterial({color:0xffe9c3,toneMapped:false}),
  redLamp:new T.MeshBasicMaterial({color:0xff5555,toneMapped:false}),
  neon:new T.MeshBasicMaterial({color:0xffffff,toneMapped:false}),
  water:material(0x3eacb5,{roughness:.17,metalness:.16,emissive:0x12504c,emissiveIntensity:.20})
 };
 const batches=new Map(),d=new T.Object3D(),parent=new T.Matrix4(),q=new T.Quaternion(),axis=v(0,1,0),c=new T.Color(),posV=v(),unitV=v(1,1,1);
 function add(shape,mat,position,scale,color=0xffffff,rotation=[0,0,0],actor=null,motion=null){
  const key=shape+'|'+mat+'|'+(actor?'moving':'fixed');let b=batches.get(key);if(!b){b={shape,mat,records:[],dynamic:!!actor};batches.set(key,b);}
  b.records.push({position,scale,color,rotation,actor,motion});
 }
 function matrix(p,pose,t){
  const rotation=p.motion?p.rotation.slice():p.rotation,position=p.motion?p.position.slice():p.position;
  if(p.motion)p.motion(t,position,rotation,pose);
  d.position.set(...position);d.rotation.set(rotation[0],rotation[1],rotation[2],'YXZ');d.scale.set(...p.scale);d.updateMatrix();
  if(p.actor){q.setFromAxisAngle(axis,pose.yaw);parent.compose(posV.set(pose.x,pose.y,pose.z),q,unitV);d.matrix.premultiply(parent);}
  return d.matrix;
 }
 const groups=[];
 function finish(){
  // Static pieces are baked by material, not split by shape. Preserve their
  // per-object hues using vertex colors. The dynamic actors still use lean
  // compact instance batches, with no per-frame geometry allocation.
  const fixed=new Map();
  for(const [key,b] of batches){
   if(!b.dynamic){
    if(!fixed.has(b.mat))fixed.set(b.mat,[]);
    for(const p of b.records){
     const src=shapes[b.shape],g=src.index?src.toNonIndexed():src.clone();g.applyMatrix4(matrix(p,null,0));
     const col=g.getAttribute('color'),n=g.attributes.position.count,colors=new Float32Array(n*3);c.setHex(p.color);
     for(let i=0;i<n;i++){colors[i*3]=c.r*(col?col.getX(i):1);colors[i*3+1]=c.g*(col?col.getY(i):1);colors[i*3+2]=c.b*(col?col.getZ(i):1);}
     g.setAttribute('color',new T.BufferAttribute(colors,3));fixed.get(b.mat).push(g);
    }
    continue;
   }
   const inst=new T.InstancedMesh(shapes[b.shape],mats[b.mat],b.records.length);inst.name='Roadside activity '+key;inst.receiveShadow=true;inst.castShadow=false;
   inst.instanceMatrix.setUsage(T.DynamicDrawUsage);inst.frustumCulled=false;b.mesh=inst;root.add(inst);groups.push(b);
  }
  for(const [key,list] of fixed){
   if(!list.length)continue;const m=mats[key].clone();m.vertexColors=true;
   const g=mergeGeometries(list,false);if(!g)throw new Error('Cannot merge roadside geometry '+key);
   const mesh=new T.Mesh(g,m);mesh.name='Roadside activity baked '+key;mesh.receiveShadow=true;mesh.castShadow=false;root.add(mesh);
   groups.push({dynamic:false,records:list});
  }
 }
 return {add,finish,update(t,poses){
  let moving=0;
  for(const b of groups)if(b.dynamic){
   let j=0;
   if(b.mat==='flagCloth'){
    // Flag deformation lives solely on the GPU; only re-upload the fixed
    // transforms when distance culling changes the visible flag set.
    const visible=b.records.filter(p=>poses.has(p.actor)),prev=b.visible||[];
    if(visible.length===prev.length&&visible.every((p,i)=>p===prev[i])){moving+=visible.length;continue;}
    b.visible=visible;for(const p of visible){b.mesh.setMatrixAt(j,matrix(p,poses.get(p.actor),0));b.mesh.setColorAt(j,c.setHex(p.color));j++;}
   }else for(const p of b.records){const pose=poses.get(p.actor);if(!pose)continue;b.mesh.setMatrixAt(j,matrix(p,pose,t));b.mesh.setColorAt(j,c.setHex(p.color));j++;}

   b.mesh.count=j;b.mesh.instanceMatrix.needsUpdate=true;if(b.mesh.instanceColor)b.mesh.instanceColor.needsUpdate=true;moving+=j;
  }
  return moving;
 },get stats(){return {batches:groups.length,movingBatches:groups.filter(b=>b.dynamic).length,fixedBatches:groups.filter(b=>!b.dynamic).length,instances:groups.reduce((n,b)=>n+b.records.length,0)};}};
}
function pathPose(path,t){
 const cycle=t*path.speed+path.phase/TAU,f=((cycle%1)+1)%1;
 // Sinusoidal shuttle motion decelerates before changing direction. No jumps.
 const u=(1-Math.cos(f*TAU))*.5,dir=Math.sin(f*TAU)>=0?1:-1,pos=u*(path.points.length-1),i=Math.min(path.points.length-2,Math.floor(pos)),a=path.points[i],b=path.points[i+1],s=pos-i;
 return {x:T.MathUtils.lerp(a.x,b.x,s),y:T.MathUtils.lerp(a.y,b.y,s),z:T.MathUtils.lerp(a.z,b.z,s),yaw:Math.atan2((b.x-a.x)*dir,(b.z-a.z)*dir),speed:Math.abs(Math.sin(f*TAU))*path.length*Math.PI*path.speed};
}
function pathStrip(batch,path,color,width=1.45,rail=false){
 const pts=path.points;
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,len=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
  // Very thin surface detail; follows sampled terrain grades and doesn't float.
  const pos=[(a.x+b.x)*.5,(a.y+b.y)*.5+.06,(a.z+b.z)*.5];
  batch.add('box','ground',pos,[width,.075,len+.07],color,[-Math.atan2(dy,len),yaw,0]);
  if(!rail&&width>=1.7&&i%2===0){for(const side of [-1,1])batch.add('box','paint',[pos[0]+Math.cos(yaw)*side*(width*.46),pos[1]+.055,pos[2]-Math.sin(yaw)*side*(width*.46)],[.045,.012,len*.53],0xf2ddad,[-Math.atan2(dy,len),yaw,0]);}
  if(rail){
   for(const side of [-1,1])batch.add('box','metal',[pos[0]+Math.cos(yaw)*side*.46,pos[1]+.13,pos[2]-Math.sin(yaw)*side*.46],[.08,.12,len+.06],0xb8bdc1,[-Math.atan2(dy,len),yaw,0]);
   batch.add('box','wood',[pos[0],pos[1]+.05,pos[2]],[1.27,.10,.19],0x997450,[0,yaw,0]);
  }
 }
}
function actorParts(batch,actor,kind,color){
 const add=(s,m,p,sc,c=0xffffff,r=[0,0,0],motion)=>batch.add(s==='box'&&(m==='paint'||m==='glass')?'round':s,m,p,sc,c,r,actor,motion);
 const wheel=(x,z,r=.35,w=.22)=>{const spin=(t,p,e,pose)=>{e[0]=t*8*clamp(pose.speed/2,.1,2);};add('cyl','rubber',[x,r,z],[2*r,w,2*r],0xffffff,[0,0,Math.PI/2],spin);add('cyl','metal',[x+Math.sign(x)*(w*.52),r,z],[r*1.15,.07,r*1.15],0xffffff,[0,0,Math.PI/2]);add('cyl','metal',[x+Math.sign(x)*(w*.60),r,z],[r*.47,.05,r*.47],0xf0c95a,[0,0,Math.PI/2]);};
 if(kind==='tractor'){
  // Wide rear tires, narrower steering wheels, compact cabin/hood/exhaust.
  add('box','paint',[0,.67,.23],[1.10,.56,1.75],color);
  add('box','paint',[0,.97,.66],[.81,.41,.78],color);
  add('box','metal',[0,.89,1.08],[.83,.32,.08],0x343d3f);
  for(let i=-2;i<=2;i++)add('box','rubber',[i*.13,.89,1.13],[.075,.25,.045],0xffffff);
  for(const side of [-1,1]){add('box','paint',[side*.58,.95,-.5],[.24,.12,.70],color);add('box','metal',[side*.47,1.27,-.54],[.035,.66,.04],0xffffff);add('box','paint',[side*.57,.74,.52],[.04,.09,.65],0xffdf78);}
  add('box','glass',[0,1.32,-.54],[.92,.63,.71],0xffffff);
  add('box','paint',[0,1.69,-.54],[1.08,.14,.91],0xe8e2c3);
  add('cyl','metal',[-.37,1.26,.70],[.115,.56,.115],0x30383a);
  add('ball','ember',[.32,1.78,-.54],[.19,.17,.19],0xffb52c);
  for(const s of [-1,1]){wheel(s*.72,-.65,.50,.32);wheel(s*.60,.74,.29,.20);add('box','lamp',[s*.30,.87,1.13],[.22,.16,.05]);}
 }else if(kind==='car'){
  // Rounded shoulder silhouette from layered painted body and roof glazing.
  add('box','paint',[0,.46,0],[1.38,.36,2.70],color);
  add('box','paint',[0,.68,-.11],[1.32,.13,2.52],color);
  add('box','glass',[0,.87,-.33],[1.10,.42,1.22]);
  add('box','paint',[0,1.11,-.33],[1.15,.12,1.08],color);
  add('box','metal',[0,.35,1.35],[1.25,.14,.12]);add('box','metal',[0,.35,-1.34],[1.25,.13,.12]);
  for(const s of [-1,1]){add('box','metal',[s*.68,.69,.40],[.23,.12,.22]);add('box','paint',[s*.70,.55,-.25],[.04,.12,1.95],0xebdeb4);add('box','metal',[s*.56,.84,-.29],[.045,.36,.04]);}
  for(const s of [-1,1]){wheel(s*.65,.87,.26,.16);wheel(s*.65,-.87,.26,.16);add('box','lamp',[s*.48,.53,1.35],[.33,.13,.05]);add('box','redLamp',[s*.48,.53,-1.35],[.33,.13,.06]);}
 }else if(kind==='forklift'){
  add('box','paint',[0,.49,-.29],[1.10,.69,1.31],0xe5a832);
  add('box','glass',[0,1.15,-.31],[.76,.62,.70]);
  add('box','metal',[0,1.52,-.31],[.91,.12,.87]);
  for(const s of [-1,1]){wheel(s*.55,.55,.27,.20);wheel(s*.50,-.70,.25,.18);add('box','metal',[s*.38,.96,.57],[.10,1.72,.12]);}
  const lift=(t,p)=>p[1]+=.22+.19*Math.sin(t*1.55+actor.phase);
  for(const s of [-1,1])add('box','metal',[s*.26,.20,1.12],[.12,.10,1.08],0xffffff,[0,0,0],lift);
  add('box','wood',[0,.41,1.04],[.72,.31,.72],0xb99766,[0,0,0],lift);
  for(const side of [-1,1])for(let i=-1;i<=1;i++)add('box','paint',[side*.56,.65,.15+i*.18],[.035,.12,.14],i%2?0x2a343b:0xffd95a,[0,0,0]);
  add('ball','ember',[0,1.67,-.31],[.18,.19,.18],0xffac24);
 }else if(kind==='cart'){
  // Industrial ore wagon runs on the explicitly reserved miniature rail bed.
  add('box','metal',[0,.30,0],[.88,.22,1.80]);
  add('box','paint',[0,.63,0],[1.03,.49,1.42],color);
  for(const side of [-1,1])for(let i=-1;i<=1;i++)add('box','metal',[side*.53,.63,i*.49],[.055,.47,.075],0xffffff);
  add('box','paint',[0,.90,0],[1.09,.095,1.48],0xd8aa66);
  for(const s of [-1,1]){wheel(s*.46,.60,.21,.14);wheel(s*.46,-.60,.21,.14);}
  for(let i=0;i<4;i++)add('ball','stone',[(i%2-.5)*.42,.90,((i/2|0)-.5)*.55],[.44,.36,.45],0xffffff);
 }else if(kind==='boat'){
  add('box','paint',[0,.23,0],[1.18,.40,2.50],0xf4f0d8);
  add('box','paint',[0,.42,-.24],[1.02,.21,1.46],color);
  add('box','glass',[0,.65,.22],[.80,.38,.56]);
  add('box','paint',[0,.87,.17],[.93,.15,.71],0xf9ecdd);
  add('box','metal',[0,.20,-1.28],[.42,.48,.31]);
  add('box','paint',[0,.40,.87],[.55,.32,.68],color);
  for(const side of [-1,1]){add('box','paint',[side*.59,.34,0],[.045,.13,2.24],color);add('box','metal',[side*.45,.88,.06],[.06,.044,1.10]);}
 }else if(kind==='hiker'){
  // Segmented walker, swinging boots and arms rather than a sliding statue.
  add('capsule','cloth',[0,.99,0],[.39,.41,.33],color);
  add('ball','face',[0,1.48,.025],[.32,.36,.31]);
  add('ball','cloth',[0,1.58,0],[.33,.17,.34],0x605141);
  add('box','cloth',[0,1.04,-.24],[.32,.44,.28],0x465961);
  for(const s of [-1,1]){
   const walk=(t,p,r)=>{const a=Math.sin(t*4+actor.phase+s*Math.PI*.5)*.31;r[0]=a;p[2]+=Math.sin(a)*.16;};
   add('capsule','cloth',[s*.115,.43,0],[.17,.34,.17],0x3b4c59,[0,0,0],walk);
   add('box','rubber',[s*.115,.10,.05],[.18,.16,.29],0xffffff,[0,0,0],walk);
   add('capsule','cloth',[s*.24,1.03,0],[.13,.26,.13],color,[0,0,s*.10],walk);
  }
 }else if(kind==='bird'){
  add('ball','cloth',[0,0,0],[.17,.18,.37],0xf7f3df);
  for(const side of [-1,1])add('box','cloth',[side*.26,0,-.04],[.48,.035,.27],0xf4f1df,[0,0,0],(t,p,e)=>{e[2]=side*Math.sin(t*7+actor.phase)*.62;});
  add('ball','cloth',[0,.04,.16],[.13,.14,.14],0xf0e7d3);add('ball','cloth',[0,.01,.24],[.08,.09,.13],0xeeb73b);
 }else if(kind==='koi'){
  add('ball','paint',[0,.02,0],[.34,.18,.78],color);
  add('ball','paint',[0,.03,-.23],[.26,.15,.45],0xfff2d9);
  add('box','paint',[0,.02,-.48],[.23,.08,.26],color,[0,.2,.12],(t,p,e)=>{e[1]=Math.sin(t*6+actor.phase)*.5;});
 }
}
function flag(batch,path,k,flagColor){
 const p=path.points[k],yaw=Math.atan2(path.tx,path.tz),actor={path,phase:path.phase+k,static:true,pose:{x:p.x,y:p.y,z:p.z,yaw}};
 batch.add('cyl','metal',[p.x,p.y+1.30,p.z],[.075,2.60,.075],0xffffff);
 batch.add('cyl','metal',[p.x+Math.cos(yaw)*.20,p.y+2.575,p.z-Math.sin(yaw)*.20],[.04,.44,.04],0xffffff,[0,yaw,Math.PI/2]);
 batch.add('pennant','flagCloth',[.20,2.32,0],[.44,.51,1],flagColor,[0,0,0],actor);
 return actor;
}
const HUB_COLORS={
 alpine:[0xe84848,0xf7d26a,0x42a8da],neon:[0x43d4ec,0xf564ce,0xb38af8],vineyard:[0xffbe31,0xef5e42,0x49bd98],rainforest:[0xf98639,0x34ccc5,0xe7d956],canyon:[0xec6334,0xf9c85a,0x50a8df],docks:[0xe86649,0xffce39,0x268bce],zen:[0xf49ebd,0xe76984,0xe3cf82],autumn:[0xe98833,0xe14f45,0xf9cf56],island:[0x25c7d3,0xf8775f,0xf9dd60]
};
function buildHub(batch,site,k,mobile,actors){
 const colors=HUB_COLORS[site.theme]||HUB_COLORS.vineyard,main=colors[k%3],accent=colors[(k+1)%3],yaw=site.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
 const local=(x,y,z)=>[site.x+x*cs+z*sn,site.y+y,site.z-x*sn+z*cs];
 const fixed=(shape,mat,p,sc,col=0xffffff,r=[0,0,0])=>batch.add(shape,mat,local(...p),sc,col,[r[0],yaw+r[1],r[2]]);
 const H=Math.max(.16,site.y-site.baseY+.17);
 fixed('box','stone',[0,-H*.5+.03,0],[3.30,H,2.50],0xc9c0aa);
 fixed('box','wood',[0,.09,0],[3.32,.17,2.51],0xd0a573);
 // Kiosk variants make an opening, actual roof, side frames, counter and trim,
 // rather than a single featureless rectangle under a colored lid.
 if(site.style===0||site.style===1){
  fixed('box','wood',[0,.72,-.62],[2.72,1.17,1.02],0xf0d9ad);
  fixed('box','paint',[0,.65,-.08],[2.75,.76,.22],main);
  fixed('box','wood',[0,1.09,.06],[2.84,.13,.47],0xf4d5a1);
  for(const x of [-1.29,1.29]){
   fixed('box','paint',[x,1.56,-.57],[.12,1.04,.12],accent);
   fixed('box','paint',[x,1.56,.14],[.12,1.04,.12],main);
  }
  if(site.style===0){
   for(let i=0;i<6;i++){const x=(i-2.5)*.47;fixed('box','cloth',[x,2.12,-.23],[.48,.10,1.70],i%2?0xffedc8:main,[-.12,0,0]);}
   fixed('box','paint',[0,1.95,.66],[2.95,.17,.11],accent);
  }else{
   fixed('cone','cloth',[0,2.30,-.24],[3.20,.72,2.60],main);
   fixed('box','paint',[0,2.03,.68],[2.60,.14,.12],accent);
  }
  for(let i=0;i<3;i++){fixed('box','paint',[(i-1)*.46,1.29,-.08],[.30,.27,.12],colors[i]);}
 }else{
  // Open viewing deck, benches and striped route noticeboard.
  for(const x of [-1.15,1.15])fixed('box','wood',[x,.44,-.50],[.65,.63,.42],main);
  fixed('box','wood',[0,.69,-.48],[2.70,.18,.55],0xd5b36f);
  fixed('box','paint',[0,1.46,-.94],[2.58,.63,.13],accent);
  for(let i=-1;i<=1;i++){fixed('box','paint',[i*.58,1.46,-.855],[.32,.12,.045],0xfff4d6,[0,0,.25]);}
 }
 // Front-facing visual pennants, their own batched animation, and a side sign.
 const signX=1.49;fixed('cyl','metal',[signX,.88,.38],[.055,1.62,.055]);
 fixed('box','paint',[signX,1.51,.40],[.56,.39,.09],accent);
 fixed('box','paint',[signX,1.55,.46],[.28,.065,.035],0xfff2d0,[0,0,.39]);
 fixed('box','paint',[signX,1.44,.46],[.28,.065,.035],0xfff2d0,[0,0,-.39]);
 // Poles and a high string of flags remain completely inside the stand footprint.
 for(const side of [-1,1])fixed('cyl','metal',[side*1.43,1.50,.65],[.055,2.85,.055]);
 fixed('box','metal',[0,2.76,.65],[2.86,.035,.04]);
 const pennants={path:{center:site},static:true,phase:site.phase,pose:{x:site.x,y:site.y,z:site.z,yaw}};
 for(let j=0;j<5;j++)batch.add('pennant','flagCloth',[(j-2)*.53,2.59,.65],[.35,.34,.8],colors[j%3],[0,0,0],pennants);
 actors.push(pennants);
 // Friendly fans on the spectator platform in bright outfits. Legs/faces
 // share one baked vertex-colored model, shirts/cheering arms stay animated.
 const spectators=mobile?2:site.style===2?3:2;
 for(let j=0;j<spectators;j++){
  const x=(j-(spectators-1)*.5)*.91,z=site.style===2?.63:.97,pos=local(x,.19,z),fan={path:{center:site},static:true,phase:site.phase+j*1.47,pose:{x:pos[0],y:pos[1],z:pos[2],yaw}};
  batch.add('fanLower','fanBase',pos,[1,1,1],0xffffff,[0,yaw,0]);
  batch.add('box','cloth',[0,.94,0],[.37,.48,.27],colors[(k+j)%3],[0,0,0],fan);
  for(const side of [-1,1])batch.add('box','cloth',[side*.23,1.11,0],[.12,.25,.12],colors[(k+j)%3],[0,0,side*.19],fan,(t,p,r)=>{const a=.85+.59*Math.sin(t*4.0+fan.phase+side);p[0]=side*.22+side*Math.sin(a)*.15;p[1]=1.15+Math.cos(a)*.12;r[2]=-side*a;});
  actors.push(fan);
 }
 return spectators;
}
function addBalloon(batch,site,actors,k,color){
 const a={path:{center:site},phase:site.phase+k*.74,balloon:true,base:site};
 batch.add('balloon','balloonMat',[0,0,0],[1,1,1],color,[0,0,0],a);
 actors.push(a);
}
function pointParticles(root,n,theme){
 const positions=new Float32Array(n*3),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);
 const color=theme==='autumn'?0xe49b43:theme==='zen'?0xffb0cd:0xb8aa7c;
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{dmColor:{value:new T.Color(color)},dmSize:{value:150},dmMode:{value:['autumn','zen'].includes(theme)?1:0}},vertexShader:'uniform float dmSize;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(dmSize/max(5.,-p.z),2.,20.);gl_Position=projectionMatrix*p;}',fragmentShader:'uniform vec3 dmColor;uniform float dmMode;void main(){vec2 d=gl_PointCoord-.5;float a=1.-smoothstep(.12,.49,length(d));if(dmMode>.5)a*=.8;else a*=.22;gl_FragColor=vec4(dmColor,a);}'});
 const points=new T.Points(g,m);points.name='Roadside drifting dust and petals';points.frustumCulled=false;root.add(points);
 return {set(records){const count=Math.min(n,records.length);for(let i=0;i<count;i++){positions[i*3]=records[i][0];positions[i*3+1]=records[i][1];positions[i*3+2]=records[i][2];}g.setDrawRange(0,count);g.attributes.position.needsUpdate=true;return count;}};
}
function creek(batch,path,root,uniform){
 const pts=path.points;const positions=[],uv=[],indices=[];
 for(let i=0;i<pts.length;i++){
  const p=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1,nx=dz/l,nz=-dx/l;
  for(const side of [-1,1]){positions.push(p.x+side*nx*.52,p.y+.12,p.z+side*nz*.52);uv.push(side*.5+.5,pts[0].y>=pts.at(-1).y?i/(pts.length-1):1-i/(pts.length-1));}
  if(i<pts.length-1)indices.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3);
  if(i%3===0)for(const side of [-1,1])batch.add('ball','stone',[p.x+nx*side*.74,p.y+.02,p.z+nz*side*.74],[.69,.53,.82],0xffffff);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
 const m=material(0x389fae,{side:T.DoubleSide,roughness:.22,metalness:.18,emissive:0x153b49,emissiveIntensity:.28});
 m.onBeforeCompile=s=>{s.uniforms.dmFlow=uniform;s.vertexShader='varying vec2 dmStreamUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n dmStreamUV=uv;');s.fragmentShader='varying vec2 dmStreamUV; uniform float dmFlow;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n float f=smoothstep(.70,.99,.5+.5*sin(dmStreamUV.y*77.-dmFlow*5.+sin(dmStreamUV.x*13.+dmStreamUV.y*8.)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.95,.94),f*.70);');};m.customProgramCacheKey=()=> 'dm31-roadside-flow';
 const o=new T.Mesh(g,m);o.name='Animated stone-lined roadside creek';o.receiveShadow=true;root.add(o);return o;
}
export function createCircuitActivity(group,track,spec,{near,ground,mobile=false,reserved=[],waterY=null,landTextures={}}={}){
 const root=new T.Group();root.name='Purposeful moving roadside activity';group.add(root);
 const paths=planCircuitActivity(track,spec,{near,ground,mobile,reserved,waterY}),batch=createBatcher(root,landTextures),theme=spec.biome||'vineyard',flow={value:0},actors=[],reservations=[];
 let creekCount=0,waterwheels=0,flags=0,boats=0,trains=0,signs=0,birds=0;
 for(const [k,path] of paths.entries()){
  for(let i=0;i<path.points.length;i+=3){const p=path.points[i];reservations.push({x:p.x,z:p.z,r:3.1,kind:'activity'});}
  const last=path.points.at(-1);reservations.push({x:last.x,z:last.z,r:3.1,kind:'activity'});
  const kind=path.water?'boat':theme==='vineyard'?'tractor':theme==='alpine'?'hiker':theme==='neon'?'car':theme==='docks'?'forklift':theme==='canyon'?'cart':theme==='rainforest'?(k%3===0?'hiker':'creek'):theme==='zen'?(k%2===0?'koi':'hiker'):theme==='autumn'?(k%2===0?'wheel':'hiker'):'car';
  if(kind==='creek'||kind==='wheel'){
   creek(batch,path,root,flow);creekCount++;
   if(kind==='wheel'){
    const p=path.points[6],actor={path,phase:path.phase,static:true,pose:{x:p.x,y:p.y,z:p.z,yaw:Math.atan2(path.tx,path.tz)}};
    const spin=(t,pos,r)=>{r[2]+=t*1.1;const x=pos[0],y=pos[1]-1.2,a=t*1.1;pos[0]=x*Math.cos(a)-y*Math.sin(a);pos[1]=1.2+x*Math.sin(a)+y*Math.cos(a);};
    for(let j=0;j<8;j++){const a=j*TAU/8;batch.add('box','wood',[Math.cos(a)*.94,1.2+Math.sin(a)*.94,0],[.10,.72,.30],0x795a40,[0,0,a-Math.PI/2],actor,spin);}
    batch.add('torus','wood',[0,1.2,0],[2.54,2.54,2.0],0x8b6b4d,[0,0,0],actor,(t,p,r)=>r[2]=t*1.1);
    batch.add('cyl','metal',[p.x,p.y+1.15,p.z],[.23,1.2,.23],0xffffff,[Math.PI/2,0,0]);actors.push(actor);waterwheels++;
   }
  }else if(kind==='koi'){
   const p=path.points[6];batch.add('cyl','stone',[p.x,p.y+.20,p.z],[3.40,.43,3.40],0xffffff);batch.add('cyl','water',[p.x,p.y+.43,p.z],[3.05,.07,3.05],0xffffff);const actor={path,phase:path.phase,pool:p,fish:true};actorParts(batch,actor,'koi',0xe36b35);actors.push(actor);
   const actor2={path,phase:path.phase+2.8,pool:p,fish:true};actorParts(batch,actor2,'koi',0xe6d4a1);actors.push(actor2);
  }else{
   const rail=kind==='cart';if(!path.water){pathStrip(batch,path,theme==='neon'||theme==='docks'?0x4b5960:theme==='alpine'?0xabb6b8:theme==='canyon'?0xa9784a:0xb8a280,rail?1.38:kind==='hiker'?1.1:1.75,rail);}
   const actor={path,phase:path.phase,kind};actorParts(batch,actor,kind,path.color);actors.push(actor);if(kind==='boat')boats++;if(kind==='cart'){
    trains++;const p=path.points[0],yaw=Math.atan2(path.tx,path.tz),sx=Math.cos(yaw),sz=-Math.sin(yaw),px=p.x+sx*1.15,pz=p.z+sz*1.15,py=ground(px,pz);
    if(Number.isFinite(py)){batch.add('cyl','metal',[px,py+.77,pz],[.06,1.54,.06]);for(const sign of [-1,1])batch.add('box','paint',[px,py+1.53,pz],[.75,.13,.075],0xf7e4ae,[0,yaw,sign*.77]);batch.add('ball','redLamp',[px,py+1.19,pz],[.15,.15,.15]);}
   }
   if(kind==='hiker'&&!mobile&&k%2===0){const other={path,phase:path.phase+1.6,kind,walkCompanion:true};actorParts(batch,other,kind,0xf8ad42);actors.push(other);}
  }
  if(theme==='island'&&k%3===0){
   const bird={path,phase:path.phase,flight:true,kind:'bird'};actorParts(batch,bird,'bird',0xf9ebcd);actors.push(bird);birds++;
  }
  if(!path.water){
   if(theme==='neon'&&k%2===0){
    const p=path.points[11],actor={path,phase:path.phase,static:true,pose:{x:p.x,y:p.y,z:p.z,yaw:Math.atan2(path.tx,path.tz)}};
    batch.add('box','metal',[0,2.0,0],[.46,4.0,.42],0xffffff,[0,0,0],actor);
    batch.add('box','glass',[0,3.1,0],[2.50,1.28,.19],0xffffff,[0,0,0],actor);
    const palette=[0x5cf4ff,0xff65c6,0xffe58a],ink=palette[k%3];
    for(const side of [-1,1])for(const row of [-.42,.42])batch.add('box','neon',[0,3.1+row,side*.12],[2.1,.07,.06],ink,[0,0,0],actor);
    for(const side of [-1,1])batch.add('box','neon',[0,3.1,side*.14],[.50,.13,.07],ink,[0,0,0],actor,(t,p)=>{p[0]=Math.sin(t*2+actor.phase)*.64;});
    actors.push(actor);signs++;
   }
   actors.push(flag(batch,path,1,[0xf3ce47,0xf86d55,0x62e0cf][k%3]));flags++;
   if(k%3===0&&!mobile){actors.push(flag(batch,path,path.points.length-2,0xffffff));flags++;}
  }
 }
 const hubs=planActivityHubs(track,spec,{near,ground,mobile,reserved:[...reserved,...reservations],waterY});
 let spectators=0,balloons=0;
 for(let i=0;i<hubs.length;i++){
  const h=hubs[i];reservations.push({...h,kind:'activity-hub'});spectators+=buildHub(batch,h,i,mobile,actors);
  if(['vineyard','autumn','island','alpine'].includes(theme)&&i%(mobile?12:8)===0){addBalloon(batch,h,actors,i,(HUB_COLORS[theme]||HUB_COLORS.vineyard)[i%3]);balloons++;}
 }
 batch.finish();const particles=pointParticles(root,mobile?88:160,theme),poses=new Map();let weather=spec.weather||'sun',visible=0,movingParts=0,particleCount=0,last=-Infinity;
 function update(t,camera){
  flow.value=t;if(t-last<1/30&&t>=last)return;last=t;poses.clear();const cameraPos=camera?.position,fx=[];visible=0;
  for(const a of actors){
   const center=a.path.center;if(cameraPos&&Math.hypot(cameraPos.x-center.x,cameraPos.z-center.z)>(mobile?115:168))continue;
   let pose=a.static?a.pose:a.balloon?null:pathPose(a.path,t+(a.walkCompanion?1.8:0));
   if(!a.static&&['tractor','forklift','cart'].includes(a.kind))pose.yaw=Math.atan2(a.path.tx,a.path.tz);
   if(a.flight){if(weather==='snow'||weather==='night')continue;const p=a.path.points[6],f=t*.45+a.phase;pose={x:p.x+Math.cos(f)*2.0,y:p.y+4.2+.44*Math.sin(f*2),z:p.z+Math.sin(f)*2.0,yaw:-f,speed:.9};}
   if(a.balloon){if(weather==='snow'||weather==='rain')continue;const f=t*.08+a.phase;pose={x:a.base.x+Math.sin(f)*2.2,y:a.base.y+10.3+Math.cos(f*.73)*1.35,z:a.base.z+Math.cos(f)*2.2,yaw:f,speed:.2};}
   if(a.fish){const f=t*.58+a.phase;pose={x:a.pool.x+Math.cos(f)*.91,y:a.pool.y+.49,z:a.pool.z+Math.sin(f)*.91,yaw:-f, speed:.55};}
   poses.set(a,pose);visible++;
   if((a.kind==='tractor'||a.kind==='cart')&&weather==='sun'&&pose.speed>.4){
    for(let j=0;j<5;j++){const f=((t*.8+j*.2+a.phase)%1+1)%1;fx.push([pose.x-Math.sin(pose.yaw)*(1+f*2.2)+Math.sin(f*12+a.phase)*.25,pose.y+.25+f*.48,pose.z-Math.cos(pose.yaw)*(1+f*2.2)]);}
   }
   if((theme==='zen'||theme==='autumn')&&a.static&&weather!=='snow'){
    for(let j=0;j<3;j++){const f=t*.58+j*2.094+a.phase;fx.push([pose.x+Math.sin(f)*1.2,pose.y+.4+.65*(1+Math.cos(f*.76)),pose.z+Math.cos(f*1.11)*1.1]);}
   }
  }
  movingParts=batch.update(t,poses);particleCount=particles.set(fx);
 }
 update(0);return {root,paths,hubs,reservations,update,setWeather(w){weather=w;},get stats(){return {activityBays:paths.length,actors:actors.length,visibleActors:visible,movingParts,particles:particleCount,creeks:creekCount,waterwheels,flags,boats,trains,signs,birds,hubs:hubs.length,spectators,balloons,...batch.stats};}};
}
