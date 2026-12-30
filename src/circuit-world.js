// Generated themed scenery for the nine new circuits. All geometry and pigments
// are original; the shared existing scan textures retain their recorded licenses.
// Road meshes and terrain shoulder elevations come from the exact racing samples.
import * as T from 'three';
import { tuneRoadSurface,surfaceWeather } from './road-surface.js';
const clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp;
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const tau=Math.PI*2;
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const colors={
 alpine:{grass:0xdeeefa,rock:0x72879b,sand:0xc5d8e7,roadside:0xc5d8e7,trees:[0x527d76,0x41635c,0x78968d]},
 neon:{grass:0x41535d,rock:0x555d66,sand:0x637480,roadside:0x596b77,trees:[0x476969,0x3b6460]},
 vineyard:{grass:0x91b348,rock:0xa9976d,sand:0xc3a86c,roadside:0xb2a06c,trees:[0x79a43d,0x527d2b,0xa4b94e]},
 rainforest:{grass:0x368b56,rock:0x587375,sand:0x8e8e63,roadside:0x5c8350,trees:[0x419e53,0x2c8051,0x69ba45]},
 canyon:{grass:0xe1ab65,rock:0xaf6941,sand:0xe3ab65,roadside:0xc78c49,trees:[0x78884e,0x849959]},
 docks:{grass:0xa0a6a7,rock:0x747f82,sand:0xa2a29a,roadside:0x909da0,trees:[0x426b60]},
 zen:{grass:0x85bc67,rock:0x7c9890,sand:0xc5b598,roadside:0xa5a283,trees:[0xef87b0,0xffb7ce,0xde568e]},
 autumn:{grass:0xbd9a45,rock:0x776b57,sand:0xb79a63,roadside:0xa29258,trees:[0xf3a037,0xc64b28,0xe9c355,0x963b29,0xe26c2a]},
 island:{grass:0x80b747,rock:0xaaa08c,sand:0xe5cd98,roadside:0xe3cf9e,trees:[0x54954b,0x6eae4b,0x309050]}
};
const waterBiomes=new Set(['island','docks','rainforest','zen','autumn']);
const material=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.79,...extra});
function batcher(group){
 const batches=new Map(),geo={
  box:new T.BoxGeometry(1,1,1), cylinder:new T.CylinderGeometry(.48,.55,1,10),
  cone:new T.ConeGeometry(.58,1,12), ball:new T.SphereGeometry(.5,12,8),
  rock:new T.IcosahedronGeometry(.65,1), ring:new T.TorusGeometry(.45,.08,6,20),
  beam:new T.CylinderGeometry(.5,.5,1,8), roof:new T.CylinderGeometry(.707,.707,1,4,1,false,Math.PI/4),
 };
 // A real closed gable roof prism, with eaves and thickness.
 const roofP=[-.5,0,-.5,.5,0,-.5,0,.42,-.5,-.5,0,.5,.5,0,.5,0,.42,.5],roofI=[0,2,1,3,4,5,0,3,5,0,5,2,1,2,5,1,5,4,0,1,4,0,4,3];
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.Float32BufferAttribute(roofP,3));rg.setIndex(roofI);rg.computeVertexNormals();geo.roof=rg;
 const mats=new Map(); const dummy=new T.Object3D();
 const obtain=(kind,key,opts={})=>{const id=kind+'|'+key;if(!batches.has(id)){if(!mats.has(key))mats.set(key,material(0xffffff,opts));batches.set(id,{geometry:geo[kind],material:mats.get(key),items:[]});}return batches.get(id);};
 function put(kind,key,pos,scale,col,rot=0,opts={}){const b=obtain(kind,key,opts);dummy.position.set(...pos);dummy.scale.set(...scale);if(rot?.isQuaternion)dummy.quaternion.copy(rot);else if(Array.isArray(rot))dummy.rotation.set(...rot);else dummy.rotation.set(0,rot,0);dummy.updateMatrix();b.items.push([dummy.matrix.clone(),new T.Color(col)]);}
 function beam(key,a,b,width,col,opts={}){const delta=V(...b).sub(V(...a)),q=new T.Quaternion().setFromUnitVectors(V(0,1,0),delta.clone().normalize());put('beam',key,a.map((x,i)=>(x+b[i])*.5),[width,delta.length(),width],col,q,opts);}
 function finish(){for(const [id,b] of batches){const inst=new T.InstancedMesh(b.geometry,b.material,b.items.length);inst.name='Circuit details '+id;inst.receiveShadow=true;inst.castShadow=!/window|leaf|small|lamp|flower|light|crop/.test(id);b.items.forEach(([m,c],i)=>{inst.setMatrixAt(i,m);inst.setColorAt(i,c);});inst.computeBoundingSphere();group.add(inst);}return batches.size;}
 return {put,beam,finish,geo};
}
function locator(track){
 // Coarse but continuous nearest segment (4 stations per coarse interval), then
 // precise refinement around that segment. All placement uses this same field.
 const ss=track.samples,n=ss.length;
 return (x,z)=>{let d2=Infinity,idx=0;
  for(let i=0;i<n;i+=8){const p=ss[i],dd=(x-p.x)**2+(z-p.z)**2;if(dd<d2){d2=dd;idx=i;}}
  let y=0,bank=0,lat=0,dx0=0,dz0=0;d2=Infinity;
  for(let j=-10;j<=10;j++){const i=(idx+j+n)%n,a=ss[i],b=ss[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/Math.max(1e-6,dx*dx+dz*dz),0,1),px=a.x+t*dx,pz=a.z+t*dz,d=(px-x)**2+(pz-z)**2;
   if(d<d2){d2=d;y=mix(a.y,b.y,t);bank=mix(a.bank,b.bank,t);lat=(x-px)*a.nx+(z-pz)*a.nz;dx0=px;dz0=pz;}}
  return {d:Math.sqrt(d2),y,bank,lat,x:dx0,z:dz0};};
}
function routeBounds(track){let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;for(const p of track.samples){xmin=Math.min(xmin,p.x);xmax=Math.max(xmax,p.x);zmin=Math.min(zmin,p.z);zmax=Math.max(zmax,p.z);}return {xmin,xmax,zmin,zmax,cx:(xmin+xmax)/2,cz:(zmin+zmax)/2,rx:(xmax-xmin)/2,rz:(zmax-zmin)/2};}
function heightField(track,spec,near,bounds){
 const b=spec.biome,h=track.width*.5,{cx,cz,rx,rz}=bounds;
 const noise=(x,z)=>Math.sin(x*.064+Math.sin(z*.079)*1.5)*Math.cos(z*.057)+.4*Math.cos(x*.127-z*.091);
 // Wide stable shoulders, smooth fill outside course. Interior and far terrain
 // are distinct, and lower than the racing surface alongside the road.
 const pond=(x,z)=>Math.hypot((x-cx+8)/Math.max(9,rx*.48),(z-cz-4)/Math.max(9,rz*.41));
 return (x,z,q=near(x,z))=>{
  const n=noise(x,z),d=q.d;
  const radial=Math.hypot((x-cx)/(rx+20),(z-cz)/(rz+20));
  let target=q.y-.35;
  if(b==='alpine')target=q.y+Math.max(0,d-12)*(.31+.12*n)+n*2.5;
  else if(b==='canyon')target=q.y+Math.max(0,d-19)*(.22+.10*n)+n*2.4;
  else if(b==='vineyard')target=5.2+n*3.7+Math.sin(x*.028+z*.03)*4;
  else if(b==='autumn')target=4+n*3.2+Math.sin(x*.023-z*.03)*4;
  else if(b==='rainforest')target=4.4+n*2.4+Math.max(0,d-20)*.11;
  else if(b==='zen')target=1.2+n*.8;
  else if(b==='island')target=2.5+n*1.8;
  else if(b==='neon'||b==='docks')target=.15;
  if(b==='island'||b==='docks'){const coast=smooth(.93,1.28,radial);target=mix(target,-3.5,coast);}
  if(['autumn','zen','rainforest','island'].includes(b)){
   const p=pond(x,z),basin=1-smooth(.70,1.12,p);
   target=mix(target,-1.55,basin);
  }
  const shoulder=q.y+clamp(q.lat,-h,h)*q.bank-.40;
  return mix(shoulder,target,smooth(h+1,h+14,d));
 };
}
function terrainMesh(group,track,spec,near,hf,bounds,tex){
 const c=colors[spec.biome]||colors.island,margin=spec.biome==='alpine'||spec.biome==='canyon'?70:40;
 const w=bounds.xmax-bounds.xmin+2*margin,d=bounds.zmax-bounds.zmin+2*margin,N=132;
 const p=[],col=[],uv=[],idx=[],a=new T.Color(c.grass),rock=new T.Color(c.rock),sand=new T.Color(c.sand),roadside=new T.Color(c.roadside);
 let tint=new T.Color();
 for(let z=0;z<=N;z++)for(let x=0;x<=N;x++){
  const X=bounds.cx+(x/N-.5)*w,Z=bounds.cz+(z/N-.5)*d,q=near(X,Z),Y=hf(X,Z,q);
  p.push(X,Y,Z);uv.push(X*.33,Z*.33);
  const wave=.5+.5*Math.sin(X*.081+Math.sin(Z*.17))*Math.cos(Z*.111-X*.047);
  const slope=Math.abs(hf(X+1,Z)-Y)+Math.abs(hf(X,Z+1)-Y);
  tint.copy(a).lerp(rock,smooth(.34,1.7,slope)*.82).lerp(sand,(spec.biome==='canyon'?.26:0)+wave*.12);
  tint.lerp(roadside,1-smooth(track.width*.5+1.7,track.width*.5+6,q.d));
  if(waterBiomes.has(spec.biome))tint.lerp(sand,1-smooth(-.5,1.6,Y));
  if(spec.biome==='alpine'){
   const patches=.5+.5*Math.sin(X*.18+Math.sin(Z*.21))*Math.cos(Z*.19-X*.07);
   tint.lerp(rock,(.20*patches+.59*smooth(.32,1.66,slope))*smooth(track.width*.5+2,track.width*.5+10,q.d));
   tint.lerp(new T.Color(0xe9f3fc),.18+.15*wave);
  }
  tint.multiplyScalar(.85+.25*wave);col.push(tint.r,tint.g,tint.b);
  if(x<N&&z<N){let i=z*(N+1)+x;idx.push(i,i+N+1,i+1,i+1,i+N+1,i+N+2);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
 const m=material(0xffffff,{vertexColors:true,roughness:.94});
 // Texture is modulated, not painted onto every biome in its original hue.
 // Real stone, turf and sand scans create different microstructure in each.
 const texture=spec.biome==='canyon'||spec.biome==='island'?tex?.sand:spec.biome==='alpine'||spec.biome==='docks'||spec.biome==='neon'?tex?.rock:tex?.grass;
 if(texture){m.map=texture;m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec3 scanTerrain=texture2D(map,vMapUv).rgb;
 float terrainLuma=dot(scanTerrain,vec3(.2126,.7152,.0722));
 vec3 mineralDetail=texture2D(map,vMapUv*.23+vec2(.21,.37)).rgb;
 float macroLuma=dot(mineralDetail,vec3(.2126,.7152,.0722));
 diffuseColor.rgb*=clamp(.52+terrainLuma*1.7+macroLuma*.35,.57,1.24);
 #endif`);};m.customProgramCacheKey=()=> 'dm-new-circuit-ground-v1';}
 const mesh=new T.Mesh(g,m);mesh.name='Route-conforming '+spec.biome+' terrain';mesh.receiveShadow=true;group.add(mesh);
 return mesh;
}
function roadGeometry(track,lateral,offset=0){
 const p=[],uv=[],idx=[],row=lateral.length,n=track.n;
 // No duplicated seam station except UVs are world-space continuous.
 for(let i=0;i<n;i++){const s=track.samples[i];for(const l of lateral){const x=s.x+l*s.nx,z=s.z+l*s.nz;p.push(x,s.y+l*s.bank+offset,z);uv.push(x*.42,z*.42);}}
 for(let i=0;i<n;i++)for(let k=0;k<row-1;k++){let a=i*row+k,b=((i+1)%n)*row+k;idx.push(a,b,a+1,a+1,b,b+1);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 // Lateral normal chosen to face the left of travel; guarantee the mesh upward.
 if(g.attributes.normal.getY(2)<0){for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];g.setIndex(idx);g.computeVertexNormals();}
 g.computeBoundingSphere();return g;
}
function createRoad(group,track,spec,scan,probe,landTextures,hf){
 const h=track.width/2;
 const m=material(0xffffff,{name:'Scanned asphalt '+spec.name,...scan});
 const road=new T.Mesh(roadGeometry(track,[-h,-h/2,0,h/2,h]),m);road.name='Complete drivable closed course';road.receiveShadow=true;
 if(spec.gravel){
  m.name='Scanned loose gravel';m.map=landTextures?.sand||scan?.map;m.normalMap=scan?.normalMap||null;m.roughnessMap=null;m.roughness=.94;m.color.setHex(0xc79a68);
  m.onBeforeCompile=s=>{s.uniforms.dmGravelWeather=surfaceWeather;s.vertexShader='varying vec3 dmGravelWorld;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndmGravelWorld=(modelMatrix*vec4(position,1.)).xyz;');s.fragmentShader='varying vec3 dmGravelWorld; uniform float dmGravelWeather;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float gravelMottle=.94+.08*sin(dmGravelWorld.x*.51+sin(dmGravelWorld.z*.83))*cos(dmGravelWorld.z*.34);
 float dmGravelWet=1.-step(.45,abs(dmGravelWeather-1.));
 float dmGravelSnow=step(1.5,dmGravelWeather);
 float dmGravelBasin=smoothstep(.38,.68,.5+.31*sin(dmGravelWorld.x*.33+sin(dmGravelWorld.z*.22))*cos(dmGravelWorld.z*.42));
 float dmFineGravel=clamp(dot(diffuseColor.rgb,vec3(.3,.59,.11))*1.8,.12,.88);
 diffuseColor.rgb*=gravelMottle*(1.-dmGravelWet*(.18+.22*dmGravelBasin));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.71,.83)*(.72+dmFineGravel*.33),dmGravelSnow*.94);
 `);s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 roughnessFactor=mix(roughnessFactor,mix(.68,.13,dmGravelBasin),dmGravelWet);
 roughnessFactor=mix(roughnessFactor,.71,dmGravelSnow);
 `);};m.customProgramCacheKey=()=> 'dm-gravel-rally-weather-v2';
 }else{
  // Cascade-specific lighting probes and baked road shadows must never be
  // projected into unrelated layouts. Shared wear atlas and dynamic wetness remain.
  tuneRoadSurface(road,track,{field:probe?.field,detail:probe?.detail});
  m.userData.roadMap=scan?.map;
 }
 group.add(road);
 // Smooth verge ribbon, tucked under the roadway so no rectangular floating slab.
 for(const side of [-1,1]){
  const lateral=side<0?[-h-1.75,-h-.95,-h-.12,-h]:[h,h+.12,h+.95,h+1.75];
  const mm=material(colors[spec.biome]?.roadside||0x94835e,{map:landTextures?.rock||null,roughness:.93,side:T.DoubleSide});
  const vg=roadGeometry(track,lateral,-.065),a=vg.attributes.position;
  for(let i=0;i<track.n;i++)for(let j=0;j<lateral.length;j++){
   const f=smooth(h,h+1.75,Math.abs(lateral[j])),x=a.getX(i*4+j),z=a.getZ(i*4+j);
   a.setY(i*4+j,mix(a.getY(i*4+j),hf(x,z)-.15,f));
  }
  a.needsUpdate=true;vg.computeVertexNormals();vg.computeBoundingSphere();
  const verge=new T.Mesh(vg,mm);verge.receiveShadow=true;verge.name='Continuous graded road shoulder';group.add(verge);
  // Closed dirt retaining surface to cover interpolation error in the terrain grid.
  const vp=[],vi=[],vu=[];
  for(let i=0;i<track.n;i++){
   const s=track.samples[i],l=side*(h+1.65),x=s.x+l*s.nx,z=s.z+l*s.nz,y=hf(x,z);
   vp.push(x,y+.06,z,x,y-1.65,z);vu.push(i*.12,0,i*.12,1);
   const a=i*2,b=((i+1)%track.n)*2;vi.push(a,b,a+1,a+1,b,b+1);
  }
  const sk=new T.BufferGeometry();sk.setAttribute('position',new T.Float32BufferAttribute(vp,3));sk.setAttribute('uv',new T.Float32BufferAttribute(vu,2));sk.setIndex(vi);sk.computeVertexNormals();
  const skirt=new T.Mesh(sk,mm);skirt.name='Roadside embankment closure';skirt.receiveShadow=true;group.add(skirt);
 }
 return road;
}
function leavesGeometries(){
 // Multi-layer branched leaf sprays rather than crossed whole-tree billboards.
 const pos=[],nor=[],uv=[],idx=[],rng=random(113);
 for(let i=0;i<38;i++){const a=i*2.39996,h=.18+.79*rng(),r=Math.sqrt(1-(h-.55)**2)*(.20+.28*rng()),cx=Math.cos(a)*r,cz=Math.sin(a)*r,cy=h*.85;const angle=a+rng()*.9;
  const u=V(Math.cos(angle),.22*(rng()-.5),Math.sin(angle)),v=V(-u.z*.28,.87,u.x*.28),n=V(cx,cy-.3,cz).normalize(),k=pos.length/3,span=.18+.13*rng(),ax=(i%2)*.5,ay=(Math.floor(i/2)%2)*.5;
  for(const [X,Y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const p=V(cx,cy,cz).addScaledVector(u,X*span).addScaledVector(v,Y*span*.72);pos.push(...p.toArray());nor.push(...n.toArray());uv.push(ax+.015+(X+1)*.235,ay+.015+(Y+1)*.235);}idx.push(k,k+1,k+2,k,k+2,k+3);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
 return g;
}
function palmsGeo(){
 const pos=[],uv=[],idx=[];for(let k=0;k<11;k++){const a=k*tau/11,L=.7+.3*Math.sin(k*3)**2;
  for(let j=0;j<=12;j++){const t=j/12,r=L*t,cy=.04+.24*Math.sin(Math.PI*t)-.38*t*t,span=.095*Math.sin(Math.PI*t)*(.8+.2*Math.sin(k));for(let sign of [-1,1]){pos.push(Math.cos(a)*r+Math.sin(a)*span*sign,cy,Math.sin(a)*r-Math.cos(a)*span*sign);uv.push((sign+1)/2,t);}if(j<12){const i=k*26+j*2;idx.push(i,i+1,i+2,i+1,i+3,i+2);}}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function buildScenery(group,track,spec,near,hf,bb,tex,leafTex){
 const rng=random(spec.seed||123),b=spec.biome,palette=colors[b]||colors.island,B=batcher(group),{put,beam}=B;
 const {cx,cz,rx,rz}=bb,clear=(x,z,r=2)=>near(x,z).d>track.width*.5+2.0+r;
 const ground=(x,z)=>hf(x,z);
 const pos=(u,v)=>[cx+u*(rx+20),cz+v*(rz+20)];
 const pick=a=>a[Math.floor(rng()*a.length)];
 const leaflet=leavesGeometries(),leafItems=[],palmItems=[],pineItems=[];
 const darkBark={roughness:.98,map:tex?.rock||null};
 const surfaceStone={map:tex?.rock||null,roughness:.94};
 const wood={roughness:.78,map:tex?.sand||null};
 const paint={roughness:.63};
 function tree(x,z,s,kind='deciduous'){
  const y=ground(x,z);if(y<-.2||!clear(x,z,s*.50))return;
  const shade=pick(palette.trees),angle=rng()*tau;
  if(kind==='palm'){
   const lean=(rng()-.5)*s*.25,top=[x+lean,y+s*.92,z+lean*.3];beam('bark',[x,y,z],top,s*.085,0x938165,darkBark);
   palmItems.push([top,[s*.66,s*.72,s*.66],angle,shade]);
  }else if(kind==='pine'){
   put('cylinder','bark',[x,y+s*.43,z],[s*.12,s*.86,s*.12],0x786d55,angle,darkBark);
   // Branch clusters with gently irregular silhouette and snow on upper surfaces.
   for(let j=0;j<6;j++){const h=.42+j*.094,r=s*(.36-j*.044);for(let k=0;k<5;k++){const a=angle+k*tau/5+j*.57;pineItems.push([[x+Math.cos(a)*r*.37,y+s*h,z+Math.sin(a)*r*.37],[r*.84,s*.25,r*.84],a,pick(palette.trees)]);}}
  }else{
   put('cylinder','bark',[x,y+s*.35,z],[s*.12,s*.70,s*.12],0x73543b,angle,darkBark);
   const count=3+Math.floor(rng()*3);
   for(let j=0;j<count;j++){const a=angle+j*2.39996,r=s*(.10+.15*rng()),yy=y+s*(.48+.17*rng()),xx=x+Math.cos(a)*r,zz=z+Math.sin(a)*r;
    beam('bark',[x,y+s*.43,z],[xx,yy+s*.15,zz],s*.047,0x76553f,darkBark);
    leafItems.push([[xx,yy,zz],[s*.58,s*.45,s*.58],a,shade]);}
  }
 }
 function rock(x,z,s,h=1,col=palette.rock){
  if(!clear(x,z,s*.7))return;let y=ground(x,z);if(y<-.7)return;put('rock','stone',[x,y+s*.27*h,z],[s,s*h,s*.83],col,[.11,rng()*tau,.12],surfaceStone);
 }
 function chalet(x,z,s,roofColor=0x593f39,snow=false){
  if(!clear(x,z,s*2.9)||ground(x,z)<.2)return;
  const y=ground(x,z),W=4*s,D=3.3*s,H=2.5*s,facade=pick([0xe0caad,0xdabad0,0xf3ded2,0xc7a67d]);
  put('box','stone',[x,y+.28*s,z],[W+.12,.56*s,D+.12],0x938878,0,surfaceStone);
  put('box','plaster',[x,y+H*.5+.5*s,z],[W,H,D],facade,0,paint);
  put('roof','slate',[x,y+H+.40*s,z],[W*1.19,3.4*s,D*1.2],roofColor,0,surfaceStone);
  if(snow)put('roof','snowcap',[x,y+H+.47*s,z],[W*1.15,3.44*s,D*1.16],0xe6f4ff,0,paint);
  put('box','stone',[x+W*.25,y+H+1.5*s,z+.2*s],[.48*s,1.5*s,.55*s],0x98918a,0,surfaceStone);
  for(let side of [-1,1])for(let i of [-1,1]){
   const xx=x+i*.97*s,zz=z+side*(D*.5+.04);put('box','wood',[xx,y+H*.59+s*.45,zz],[.96*s,.98*s,.10*s],0x5c4030,0,wood);
   put('box','window',[xx,y+H*.59+s*.45,zz+side*.071],[.74*s,.72*s,.08*s],0x8cb3c1,0,{roughness:.22,metalness:.08});
   put('box','wood',[xx,y+H*.59+s*.45,zz+side*.13],[.065*s,.74*s,.05*s],0xe5d9c3,0,wood);
   put('box','wood',[xx,y+H*.59+s*.45,zz+side*.14],[.74*s,.055*s,.05*s],0xe5d9c3,0,wood);
  }
  put('box','wood',[x,y+.86*s,z+D*.51],[.82*s,1.65*s,.12*s],0x735139,0,wood);
  put('box','wood',[x,y+H*.87,z+D*.55],[W*.86,.16*s,.5*s],0x6f4b31,0,wood);
  for(let i=-4;i<=4;i++)put('box','wood',[x+i*.38*s,y+H*.87+.29*s,z+D*.62],[.08*s,.60*s,.09*s],0x73543d,0,wood);
 }
 function lamp(x,z,h=4,col=0xffca72){
  if(!clear(x,z,.2))return;const y=ground(x,z);put('cylinder','metal',[x,y+h*.5,z],[.17,h,.17],0x53646b,0,{metalness:.45,roughness:.36});
  put('box','lamp',[x,y+h,z],[.54,.22,.54],col,0,{emissive:0xffc36d,emissiveIntensity:b==='neon'?1.2:.12,roughness:.4});
 }
 // The roadside ring uses clusters rather than uniform carpet. Trees never intrude on road.
 const treeCount=b==='rainforest'?275:b==='autumn'?235:b==='alpine'?190:b==='zen'?165:b==='island'?145:b==='vineyard'?75:30;
 for(let i=0;i<treeCount*2;i++){
  let x=cx+(rng()-.5)*(rx*2+58),z=cz+(rng()-.5)*(rz*2+58);
  if(i%3===0){const s=track.samples[Math.floor(rng()*track.n)],l=(rng()<.5?-1:1)*(track.width*.5+4.2+rng()*15);x=s.x+s.nx*l;z=s.z+s.nz*l;}
  if(!clear(x,z,2.1))continue;
  const kind=b==='alpine'?'pine':b==='island'||b==='rainforest'&&rng()<.44?'palm':b==='autumn'&&rng()<.14?'pine':'deciduous';
  const sz=b==='rainforest'?5+rng()*7:b==='alpine'?3.8+rng()*5:b==='island'?4.3+rng()*4:3.0+rng()*4.2;
  tree(x,z,sz,kind);
 }
 for(let i=0;i<(b==='canyon'?180:b==='alpine'?130:48);i++){let [x,z]=pos(rng()*2.2-1.1,rng()*2.2-1.1);rock(x,z,.50+rng()*(b==='canyon'?3.1:1.8),.7+rng()*.8);}
 // Bespoke landmarks and repeated fine-scale props, all batched.
 if(b==='alpine'){
  for(let i=0;i<13;i++){const [x,z]=pos(rng()*.85-.4,rng()*.7-.3);chalet(x,z,.82+rng()*.52,0x507a89,true);}
  for(let i=0;i<16;i++){const a=i*tau/16,R=1.25+rng()*.14,[x,z]=pos(Math.cos(a)*R,Math.sin(a)*R),y=ground(x,z),S=12+rng()*13;put('rock','mountain',[x,y+S*.35,z],[S,S*1.15,S*.85],0x7b8d9b,0,surfaceStone);put('rock','mountainSnow',[x,y+S*.8,z],[S*.62,S*.62,S*.64],0xe0ecf5,[.15,rng()*tau,.1],paint);}
 }
 if(b==='neon'){
  const lights=[0x59dcff,0xff8acc,0x91a6ff,0xffc87b,0x88e1e0];
  for(let x=cx-rx-13;x<cx+rx+14;x+=10)for(let z=cz-rz-13;z<cz+rz+14;z+=10){
   if(!clear(x,z,5)||rng()<.22)continue;const y=ground(x,z),w=4.8+rng()*3,d=5+rng()*2.5,h=7+rng()*24,H=pick([0x566780,0x394f67,0x686986,0x456b7e]);
   put('box','tower',[x,y+h*.5,z],[w,h,d],H,0,{roughness:.36,metalness:.25,map:tex?.rock||null});
   put('box','towerTrim',[x,y+h+.2,z],[w*1.05,.4,d*1.05],0x9aaac0,0,{roughness:.4,metalness:.36});
   put('box','tower',[x,y+h+.8,z],[w*.55,1.6,d*.5],H,0,paint);
   const lc=pick(lights);
   for(let j=1;j<h-1;j+=1.65){for(let k=-1;k<=1;k++){if(rng()<.18)continue;for(let sign of [-1,1]){put('box','officeWindow',[x+k*w*.27,y+j,z+sign*(d*.5+.035)],[w*.19,.68,.075],lc,0,{emissive:0xc3a9d8,emissiveIntensity:.72,roughness:.21});put('box','officeWindow',[x+sign*(w*.5+.035),y+j,z+k*d*.27],[.075,.68,d*.18],lc,0,{emissive:0xc3a9d8,emissiveIntensity:.72,roughness:.21});}}}
   for(const sign of [-1,1])put('box','neonLight',[x+sign*w*.46,y+h*.5,z+d*.51],[.075,h*.90,.08],lc,0,{emissive:lc,emissiveIntensity:1.35,roughness:.25});
  }
  for(let i=0;i<track.n;i+=34){const p=track.samples[i],s=i%68===0?1:-1;lamp(p.x+p.nx*s*(track.width*.5+2.7),p.z+p.nz*s*(track.width*.5+2.7),4.8,0x9be0ff);}
 }
 if(b==='vineyard'){
  // Terraced crop rows follow the actual ground, with individual leafy vines.
  for(let j=-11;j<=11;j++)for(let k=-12;k<=12;k++){
   const x=cx+j*3.65,z=cz+k*3.3;
   if(!clear(x,z,1.35)||ground(x,z)<.3)continue;
   const y=ground(x,z),green=pick([0x497a20,0x719c31,0x86b43f,0x476f27]);
   put('cylinder','trellis',[x,y+.6,z],[.11,1.2,.11],0x8c7551,0,wood);
   put('ball','crop',[x,y+.65,z],[1.2,.83,2.85],green,0,{roughness:.95,map:tex?.grass||null});
   if((j+k)%3===0)for(let n=0;n<3;n++)put('ball','goldFlower',[x+.4+n*.22,y+1.0,z+.3],[.21,.17,.22],0xf8c42e,0,paint);
  }
  for(const [u,v] of [[-.45,-.28],[.36,.12],[-.1,.6],[.5,-.72]]){const [x,z]=pos(u,v);chalet(x,z,1.4,0x974f36);if(clear(x+6,z,2.5)){const y=ground(x+6,z);put('cylinder','silo',[x+6,y+3,z],[2.7,6,2.7],0xb8b6a7,0,{metalness:.45,roughness:.48});put('cone','siloRoof',[x+6,y+6.7,z],[2.4,1.8,2.4],0x865d48,0,paint);}}
 }
 if(b==='canyon'){
  for(let i=0;i<25;i++){const a=i*tau/25,R=1.12+rng()*.2,[x,z]=pos(Math.cos(a)*R,Math.sin(a)*R),y=ground(x,z),S=6+rng()*14,H=6+rng()*15;
   if(!clear(x,z,S*.7))continue;
   for(let j=0;j<6;j++){const f=1-j*.10;put('rock','mesaLayer',[x+Math.sin(j)*.3,y+(j+.4)*H*.17,z],[S*f,H*.24,S*.7*f],pick([0xdb8956,0xb8653c,0xc77b48,0x9d5638]),[.08,j*.31,.05],surfaceStone);}
  }
  for(let i=0;i<42;i++){let [x,z]=pos(rng()*2-1,rng()*2-1);if(!clear(x,z,.8))continue;const y=ground(x,z),h=1.3+rng()*1.9;put('cylinder','cactus',[x,y+h*.5,z],[.32,h,.32],0x73964c,0,paint);put('ball','cactus',[x,y+h,z],[.33,.34,.33],0x84a34f,0,paint);for(let s of [-1,1]){beam('cactus',[x,y+h*.46,z],[x+s*.38,y+h*.70,z],.23,0x74954d,paint);put('cylinder','cactus',[x+s*.38,y+h*.78,z],[.22,h*.36,.22],0x74954d,0,paint);}}
 }
 if(b==='docks'){
  const shipping=[0xdd6839,0xe5b741,0x4484af,0x337f82,0x9da5a1];
  for(let i=0;i<62;i++){const [x,z]=pos(rng()*1.75-.88,rng()*1.55-.78);if(!clear(x,z,4)||ground(x,z)<-.2)continue;const y=ground(x,z),stacks=1+Math.floor(rng()*3),c=pick(shipping);
   for(let j=0;j<stacks;j++){const yy=y+(j+.5)*2.1;put('box','container',[x,yy,z],[6.25,2.0,2.7],j===0?c:pick(shipping),0,{metalness:.35,roughness:.59,map:tex?.rock||null});for(let k=0;k<12;k++){for(let s of [-1,1])put('box','containerRib',[x-2.92+k*.53,yy,z+s*1.37],[.079,1.93,.085],0xffffff,0,{metalness:.24,roughness:.7});}}
  }
  for(const [u,v] of [[-.85,-.82],[.88,.67],[-.7,.84]]){const [x,z]=pos(u,v);if(!clear(x,z,3))continue;const y=ground(x,z);for(let s of [-1,1]){beam('crane',[x+s*2,y,z-2],[x+s*1.4,y+12,z],.53,0xe5ac2f,{metalness:.22,roughness:.55});beam('crane',[x+s*2,y,z+2],[x+s*1.4,y+12,z],.53,0xe5ac2f);}beam('crane',[x-2,y+12,z],[x+9,y+12,z],.57,0xefbe3b);beam('crane',[x,y+12,z],[x+5,y+17,z],.35,0xe6a731);beam('wire',[x+5,y+17,z],[x+9,y+12,z],.13,0x454c50);beam('wire',[x+8,y+12,z],[x+8,y+6,z],.09,0x454c50);put('box','container',[x+8,y+5.7,z],[2.0,.5,1.1],0x5f6c73,0,paint);}
 }
 if(b==='zen'){
  for(const [u,v] of [[-.36,-.39],[.25,.42],[.55,-.22]]){
   const [x,z]=pos(u,v);if(!clear(x,z,5)||ground(x,z)<0)continue;const y=ground(x,z);
   for(let j=0;j<4;j++){const w=6-j*1.13,yy=y+j*2.3;put('box','pagodaPlaster',[x,yy+1.1,z],[w*.72,2.2,w*.72],0xffdfba,0,paint);for(const dx of [-1,1])for(const dz of [-1,1])put('box','pagodaRed',[x+dx*w*.37,yy+1.1,z+dz*w*.37],[.28,2.2,.28],0xc1392e,0,wood);put('roof','pagodaRoof',[x,yy+2.04,z],[w,2.25,w],0x386b6a,Math.PI/2,{roughness:.40,metalness:.04});}
   put('cone','pagodaRed',[x,y+10.5,z],[.8,2.2,.8],0xe6b24e,0,paint);
  }
  for(const [u,v] of [[-.82,.12],[.8,-.6],[.4,.7]]){const [x,z]=pos(u,v);if(!clear(x,z,3))continue;const y=ground(x,z);for(let s of [-1,1])put('cylinder','pagodaRed',[x+s*2,y+2,z],[.65,4,.65],0xcb4332,0,wood);put('box','pagodaRed',[x,y+3.54,z],[5.5,.42,.47],0xd04436,0,wood);put('box','pagodaRoof',[x,y+4.15,z],[6,.38,.84],0x25434c,0,paint);for(let s of [-1,1])put('box','pagodaRoof',[x+s*2.65,y+4.31,z],[1.4,.34,.83],0x25434c,[0,0,s*.22],paint);}
 }
 if(b==='autumn'){
  for(let i=0;i<8;i++){const [x,z]=pos(rng()*1.6-.8,rng()*1.35-.66);chalet(x,z,1+rng()*.3,0x6b4434);}
  // Leaf drifts on the grassy shoulders, not alpha overlays on the road.
  for(let i=0;i<470;i++){let p=track.samples[Math.floor(rng()*1000)],l=(rng()<.5?-1:1)*(track.width*.5+1.9+rng()*4);const x=p.x+p.nx*l,z=p.z+p.nz*l,y=ground(x,z);if(y<0)continue;put('box','smallLeaf',[x,y+.055,z],[.16+rng()*.14,.026,.07+rng()*.14],pick(palette.trees),rng()*tau,paint);}
 }
 if(b==='island'||b==='rainforest'){
  for(let i=0;i<8;i++){const [x,z]=pos(rng()*1.55-.77,rng()*1.45-.72);chalet(x,z,.88+rng()*.35,b==='island'?0xe3904d:0x6e5840);}
  // Wooden boardwalks/piers reach out along the shore outside the track.
  for(const [u,v] of [[0,.52],[.31,-.1],[-.25,-.4]]){const [x,z]=pos(u,v),y=ground(x,z);if(!clear(x,z,3))continue;for(let i=-5;i<=5;i++){put('box','wood',[x+i*.6,Math.max(y,.15)+.25,z],[.58,.19,2.3],0xbf9260,0,wood);for(let s of [-1,1])put('cylinder','wood',[x+i*.6,Math.max(y,.15)-.3,z+s], [.19,1.4,.19],0x815b39,0,wood);}}
 }
 // Road-edge grass/flowers/rocks: sub-metre details read at close camera distance.
 for(let i=0;i<820;i++){const p=track.samples[Math.floor(rng()*1000)],sign=rng()<.5?-1:1,l=sign*(track.width*.5+1.3+rng()*3.8),x=p.x+p.nx*l,z=p.z+p.nz*l,y=ground(x,z);
  if(y<-.1||['neon','docks'].includes(b))continue;
  const s=.12+rng()*.35;
  if(b==='alpine'||b==='canyon'){put('rock','smallStone',[x,y+s*.19,z],[s,s*.45,s*.70],palette.rock,rng()*tau,surfaceStone);}
  else if(rng()<.58){for(let j=0;j<3;j++)put('cone','smallGrass',[x+j*.05,y+.14,z],[s*.4,.28+rng()*.28,s*.4],pick(b==='autumn'?[0xa79241,0xc6a255]:[0x719d36,0x91ba4c,0x4f8d3c]),[.2,rng()*tau,.2],paint);}
  else {put('cylinder','smallFlowerStem',[x,y+.18,z],[.045,.36,.045],0x628c3b,0,paint);put('ball','flowerPetal',[x,y+.39,z],[.20,.11,.20],pick([0xffdf71,0xffedce,0xf08aa9,0x879fff]),0,paint);}
 }
 const batchCount=B.finish();
 // More detailed crowns use the existing licensed leaf atlas with coverage
 // preserving mipmaps. Geometry is instanced and bends subtly in wind.
 const foliageMaterials=[];
 const addCrowns=(name,geo,items,mat)=>{
  if(!items.length)return;const inst=new T.InstancedMesh(geo,mat,items.length),o=new T.Object3D();inst.name=name;inst.castShadow=false;inst.receiveShadow=true;
  items.forEach(([p,s,a,c],i)=>{o.position.set(...p);o.scale.set(...s);o.rotation.set(0,a,0);o.updateMatrix();inst.setMatrixAt(i,o.matrix);inst.setColorAt(i,new T.Color(c));});inst.computeBoundingSphere();group.add(inst);foliageMaterials.push(mat);
 };
 const sway={value:0};const wind=m=>{m.onBeforeCompile=s=>{s.uniforms.dmCircuitWind=sway;s.vertexShader='uniform float dmCircuitWind;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 #ifdef USE_INSTANCING
 float dmWindPhase=dot(instanceMatrix[3].xz,vec2(.12,.17));
 transformed.x+=sin(dmCircuitWind*1.7+dmWindPhase+position.y)*max(0.,position.y)*.025;
 transformed.z+=cos(dmCircuitWind*1.2+dmWindPhase)*max(0.,position.y)*.02;
 #endif`);};if(m.map===leafTex){const old=m.onBeforeCompile;m.onBeforeCompile=s=>{old(s);s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec4 crownScan=texture2D(map,vMapUv);
 float crownLuma=dot(crownScan.rgb,vec3(.21,.72,.07));
 diffuseColor.rgb*=clamp(.65+crownLuma*.82,.58,1.22);
 diffuseColor.a*=crownScan.a;
 #endif`);};}m.customProgramCacheKey=()=> 'dm-procedural-circuit-canopy-'+(m.map===leafTex);return m;};
 addCrowns('Branch leaf sprays',leaflet,leafItems,wind(material(0xffffff,{map:leafTex||null,alphaTest:leafTex?.isTexture ? .29 : 0,side:T.DoubleSide,alphaToCoverage:true,roughness:.91})));
 addCrowns('Curved palm fronds',palmsGeo(),palmItems,wind(material(0xffffff,{map:tex?.grass||null,side:T.DoubleSide,roughness:.78})));
 // Conifers: many individual boughs, frosted slope palette, not a single cone.
 const pine=new T.ConeGeometry(.64,1,8,2);addCrowns('Layered alpine boughs',pine,pineItems,material(0xffffff,{map:tex?.grass||null,roughness:.96}));
 if(b==='alpine')addCrowns('Snow on conifer boughs',pine,pineItems.filter((_,i)=>i%3===0).map(([p,s,a])=>[[p[0],p[1]+s[1]*.22,p[2]],[s[0]*.76,s[1]*.86,s[2]*.76],a,0xe4f0fa]),material(0xffffff,{roughness:.89,map:tex?.rock||null}));
 return {update(t){sway.value=t;},batchCount};
}
function makeWater(group,spec,bb,tex,track,hf){
 if(!waterBiomes.has(spec.biome))return {update(){},setWeather(){}};
 const c=spec.biome==='rainforest'?0x297d88:spec.biome==='docks'?0x246f8a:0x2caab6;
 const time={value:0},rain={value:0},waterY=Math.min(-.45,...track.samples.map(p=>p.y-Math.abs(p.bank)*track.width*.5-.14));
 // Bake a small, deterministic bathymetry field from the actual generated terrain.
 // Water outside this local rectangle is deep ocean; no screen-space reflection.
 const ds=128,depthData=new Uint8Array(ds*ds*4),depthMin=V(bb.cx-bb.rx-45,0,bb.cz-bb.rz-45),depthSize=new T.Vector2(bb.rx*2+90,bb.rz*2+90);
 for(let j=0;j<ds;j++)for(let i=0;i<ds;i++){const x=depthMin.x+i/(ds-1)*depthSize.x,z=depthMin.z+j/(ds-1)*depthSize.y,depth=clamp((waterY-hf(x,z))/3.0,0,1),k=(j*ds+i)*4;depthData[k]=Math.round(depth*255);depthData[k+3]=255;}
 const depthTex=new T.DataTexture(depthData,ds,ds,T.RGBAFormat);depthTex.minFilter=depthTex.magFilter=T.LinearFilter;depthTex.generateMipmaps=false;depthTex.needsUpdate=true;
 const m=new T.MeshPhysicalMaterial({color:c,roughness:.18,metalness:.05,clearcoat:1,clearcoatRoughness:.12,envMapIntensity:1.2,side:T.DoubleSide});
 m.onBeforeCompile=s=>{s.uniforms.dmWaterTime=time;s.uniforms.dmWaterRain=rain;s.uniforms.dmWaterDepth={value:depthTex};s.uniforms.dmWaterDepthMin={value:new T.Vector2(depthMin.x,depthMin.z)};s.uniforms.dmWaterDepthSize={value:depthSize};s.vertexShader='varying vec3 dmCircuitWaterWorld;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndmCircuitWaterWorld=(modelMatrix*vec4(position,1.)).xyz;');s.fragmentShader='uniform float dmWaterTime; uniform float dmWaterRain; uniform sampler2D dmWaterDepth; uniform vec2 dmWaterDepthMin; uniform vec2 dmWaterDepthSize; varying vec3 dmCircuitWaterWorld;\n'+s.fragmentShader;
 s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 vec2 wp=dmCircuitWaterWorld.xz;
 float dmRipA=sin(wp.x*1.45+wp.y*.74+dmWaterTime*1.65);
 float dmRipB=sin(wp.y*2.12-wp.x*.31-dmWaterTime*1.33);
 vec2 dmWaterUV=(wp-dmWaterDepthMin)/dmWaterDepthSize;
 float dmDepth=texture2D(dmWaterDepth,clamp(dmWaterUV,0.,1.)).r;
 if(any(lessThan(dmWaterUV,vec2(0.)))||any(greaterThan(dmWaterUV,vec2(1.))))dmDepth=1.;
 float dmShallow=1.-smoothstep(.04,.70,dmDepth);
 vec3 dmDeep=diffuseColor.rgb*vec3(.34,.67,.90);
 vec3 dmShallowColor=diffuseColor.rgb*vec3(1.45,1.35,.87)+vec3(.013,.045,.025);
 float dmWash=.5+.5*sin(dmDepth*49.-dmWaterTime*2.6+dmRipA*.4+dmRipB*.22);
 float dmFoam=(1.-smoothstep(.025,.13,dmDepth))*smoothstep(.58,.95,dmWash)*smoothstep(-.55,.65,dmRipA);
 diffuseColor.rgb=mix(mix(dmDeep,dmShallowColor,dmShallow)*(.94+.065*dmRipA*dmRipB),vec3(.7,.84,.82),dmFoam*.70);
 `);
 s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 vec3 waterNormal=normalize(vec3(.045*cos(dmCircuitWaterWorld.x*.9+dmCircuitWaterWorld.z*.6+dmWaterTime),1.,.07*cos(dmCircuitWaterWorld.z*1.1-dmWaterTime*1.23)));
 normal=normalize(mix(normal,normalize(mat3(viewMatrix)*waterNormal),.65+dmWaterRain*.15));`);
 };m.customProgramCacheKey=()=> 'dm-circuit-animated-water';
 const ocean=spec.biome==='island'||spec.biome==='docks';const g=ocean?new T.PlaneGeometry(430,430):new T.PlaneGeometry(bb.rx*1.65,bb.rz*1.65);
 g.rotateX(-Math.PI/2);const mesh=new T.Mesh(g,m);mesh.name=spec.biome+' animated water';mesh.position.set(bb.cx,waterY,bb.cz);mesh.receiveShadow=true;group.add(mesh);
 return {update(t){time.value=t;},setWeather(w){rain.value=w==='rain'?1:0;}};
}
function addStuntMarkings(group,track,hf){
 if(!track.stunts?.length)return;
 const pos=[],ind=[],f=track.width*.5;
 const point=(i,l)=>{const p=track.samples[Math.max(0,Math.min(track.n-1,Math.round(i)))];return [p.x+l*p.nx,p.y+l*p.bank+.026,p.z+l*p.nz];};
 const quad=(i0,i1,l0,l1,l2,l3)=>{const k=pos.length/3;pos.push(...point(i0,l0),...point(i0,l1),...point(i1,l2),...point(i1,l3));ind.push(k,k+1,k+2,k+1,k+3,k+2);};
 for(const stunt of track.stunts){
  // Only a real crest gets hazard paint. Chevron formation follows the actual
  // 3D road grade rather than a flat rectangle hovering over the ramp.
  const stride=Math.max(2,Math.round((stunt.lip-stunt.start)/5));
  for(let i=stunt.start+1;i<stunt.lip-2;i+=stride)for(const sign of [-1,1]){
   const a=sign*(f-1.58),b=sign*(f-.86),c=sign*(f-1.8),d=sign*(f-1.04);
   quad(i,i+Math.max(1,stride*.42),a,b,c,d);
  }
  const pp=track.samples[stunt.start],sign=stunt.lip%2?1:-1,l=sign*(f+1.8),x=pp.x+pp.nx*l,z=pp.z+pp.nz*l,y=hf(x,z);
  const post=new T.Mesh(new T.CylinderGeometry(.07,.095,1.6,8),material(0x565b5c,{metalness:.45,roughness:.43}));post.position.set(x,y+.80,z);group.add(post);
  const board=new T.Mesh(new T.BoxGeometry(1.05,.66,.08),material(0xf1b128,{roughness:.44}));board.position.set(x,y+1.50,z);board.rotation.y=Math.atan2(pp.nx,pp.nz)+Math.PI*.5;board.name='Yellow crest warning sign';group.add(board);
  const signArrow=new T.Shape();signArrow.moveTo(-.30,-.15);signArrow.lineTo(0,.16);signArrow.lineTo(.30,-.15);signArrow.lineTo(.13,-.15);signArrow.lineTo(0,.0);signArrow.lineTo(-.13,-.15);signArrow.closePath();
  const icon=new T.Mesh(new T.ShapeGeometry(signArrow),new T.MeshBasicMaterial({color:0x202020,side:T.DoubleSide}));icon.position.set(0,0,.047);board.add(icon);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ind);g.computeVertexNormals();
 const m=material(0xf3ca39,{roughness:.51,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});const mesh=new T.Mesh(g,m);mesh.name='Stunt ramp edge chevrons';mesh.receiveShadow=true;group.add(mesh);
}
export function createCircuitWorld(scene,track,spec,{scan={},landTextures={},roadProbe=null,foliage=null}={}){
 const group=new T.Group();group.name=spec.name+' generated world';scene.add(group);
 const near=locator(track),bounds=routeBounds(track),hf=heightField(track,spec,near,bounds);
 const terrain=terrainMesh(group,track,spec,near,hf,bounds,landTextures),road=createRoad(group,track,spec,scan,roadProbe,landTextures,hf);
 addStuntMarkings(group,track,hf);
 const water=makeWater(group,spec,bounds,landTextures,track,hf),scenery=buildScenery(group,track,spec,near,hf,bounds,landTextures,foliage);
 return {group,terrain,road,fallPaths:[],bounds,update(t){water.update(t);scenery.update(t);},setWeather(w){water.setWeather(w);},stats:{sceneryBatches:scenery.batchCount}};
}
