// Real scenery beyond the drivable terrain: a watertight, continuous
// rectangular ring mesh with the exact same material and first-row samples.
// No distant backdrop photograph or camera-facing landscape billboards.
import * as T from 'three';
import {AIR_LOOKS} from './atmosphere.js';
const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function hash(x,z,seed){let h=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(seed|0,1442695041);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;}
function noise(x,z,seed){const i=Math.floor(x),j=Math.floor(z),u=sm(0,1,x-i),v=sm(0,1,z-j);return mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v);}
function fbm(x,z,seed){return noise(x,z,seed)*.55+noise(x*2.07+13,z*1.97-7,seed+5)*.28+noise(x*4.13-12,z*4.31+9,seed+17)*.12+noise(x*8.6,z*8.3,seed+33)*.05;}
const COLORS=Object.freeze({
 alpine:[0xcad8de,0xe5edf2,0x76869a,0x99abb4],neon:[0x405354,0x536061,0x485866,0x687983],
 vineyard:[0x6b923d,0xc0b451,0x90956a,0x9fa958],rainforest:[0x315d37,0x527c44,0x527a65,0x77917a],
 canyon:[0xb87946,0xc9985d,0x985838,0xc98e56],docks:[0x637a6f,0x9da58c,0x8b9185,0xb5bdab],
 zen:[0x6d9657,0x9bb16b,0x708a69,0xc3a9a0],autumn:[0x72813e,0xc58a3d,0x766f51,0x91a15a],
 island:[0x638b50,0x9fb66b,0x597c6d,0xc4c6a2]
});
const PROFILES=Object.freeze({
 vineyard:{base:8,relief:18,peaks:10,peakLow:12,peakHigh:44},alpine:{base:25,relief:52,peaks:19,peakLow:74,peakHigh:215},
 canyon:{base:10,relief:28,peaks:12,peakLow:36,peakHigh:112},rainforest:{base:8,relief:25,peaks:14,peakLow:29,peakHigh:96},
 autumn:{base:9,relief:24,peaks:12,peakLow:28,peakHigh:69},zen:{base:5,relief:13,peaks:9,peakLow:16,peakHigh:52},
 neon:{base:1,relief:4,peaks:7,peakLow:3,peakHigh:11},docks:{base:-5,relief:3,peaks:6,peakLow:13,peakHigh:42},
 island:{base:-6,relief:2,peaks:8,peakLow:15,peakHigh:62}
});
const COAST=new Set(['docks','island']);
const RINGS=Object.freeze([0,3,8,16,31,55,90,135,200,290,415,590,820,1120,1520]);

// Read—not reconstruct—the actual existing square grid perimeter. This keeps
// each edge vertex and normal identical across the join even on steep terrain.
export function terrainBoundary(terrain){
 const g=terrain?.geometry,p=g?.attributes?.position,N=Math.round(Math.sqrt(p?.count||0))-1,row=N+1;
 if(!(N>=2&&row*row===p.count))throw Error('Horizon needs the generated square terrain grid');
 const uv=g.attributes.uv,color=g.attributes.color,facies=g.attributes.dmTerrainFacies,norm=g.attributes.normal;
 const indices=[];
 for(let i=0;i<N;i++)indices.push(i);
 for(let j=0;j<N;j++)indices.push(j*row+N);
 for(let i=N;i>0;i--)indices.push(N*row+i);
 for(let j=N;j>0;j--)indices.push(j*row);
 const x0=p.getX(0),z0=p.getZ(0),x1=p.getX(N),z1=p.getZ(N*row),cx=(x0+x1)*.5,cz=(z0+z1)*.5,rx=(x1-x0)*.5,rz=(z1-z0)*.5;
 if(!(rx>0&&rz>0))throw Error('Unexpected horizon grid orientation');
 const edges=indices.map(i=>{
  const pos=[p.getX(i),p.getY(i),p.getZ(i)],normal=norm?[norm.getX(i),norm.getY(i),norm.getZ(i)]:[0,1,0],u=(pos[0]-cx)/rx,v=(pos[2]-cz)/rz;
  return {i,pos,normal,u,v,uv:uv?[uv.getX(i),uv.getY(i)]:[pos[0]*.32,pos[2]*.32],color:color?[color.getX(i),color.getY(i),color.getZ(i)]:[.4,.45,.3],facies:facies?[facies.getX(i),facies.getY(i),facies.getZ(i)]:[0,0,.6]};
 });
 return {N,row,indices,edges,cx,cz,rx,rz,x0,z0,x1,z1};
}
function makeLandscapeField(edge,spec,waterY){
 const b=spec.biome,profile=PROFILES[b]||PROFILES.vineyard,seed=(spec.seed||137)+731,rand=random(seed),peaks=[],scale=Math.max(edge.rx,edge.rz);
 for(let i=0;i<profile.peaks;i++){
  // Irregular angled mountain groups at several distances, not a ring wall.
  const a=(i+rand()*.80)/profile.peaks*TAU,r=scale+(COAST.has(b)?260:62)+rand()*(COAST.has(b)?710:560),w=60+rand()*164;
  peaks.push({x:edge.cx+Math.cos(a)*r,z:edge.cz+Math.sin(a)*r,rx:w,rz:w*(.53+rand()*.81),h:profile.peakLow+rand()*(profile.peakHigh-profile.peakLow),a:rand()*TAU});
 }
 return (x,z)=>{
  const broad=fbm(x*.0085,z*.0085,seed),erosion=fbm(x*.027,z*.027,seed+119),fine=noise(x*.095,z*.095,seed+210);
  let h=profile.base+(broad-.36)*profile.relief+(erosion-.5)*profile.relief*.52,mountain=0;
  if(COAST.has(b))h=waterY-5.5+(broad-.5)*2;
  for(const p of peaks){
   const dx=x-p.x,dz=z-p.z,c=Math.cos(p.a),s=Math.sin(p.a),f=Math.hypot((dx*c+dz*s)/p.rx,(dz*c-dx*s)/p.rz);
   if(f>1.8)continue;
   // Eroded ridges, steep rock flanks and broad mesa caps inhabit real 3D.
   const shape=b==='canyon'?1-sm(.52,1.28,f+(erosion-.5)*.18):Math.pow(Math.max(0,1-f/1.42),b==='alpine'?1.38:1.78);
   const spur= .74+.25*erosion+.14*fine;
   mountain=Math.max(mountain,shape*p.h*spur);
  }
  if(b==='alpine')h+=mountain+(erosion-.5)*18*(.10+.90*sm(12,70,mountain));
  else if(b==='canyon')h+=mountain+(erosion-.5)*7;
  else if(COAST.has(b))h+=mountain;
  else h+=mountain;
  if(b==='neon')h=1+Math.max(0,h-1)*sm(14,34,mountain)*.4;
  return {h,broad,erosion,fine,mountain};
 };
}
function pigment(b,field,slope,out,facies){
 const colors=COLORS[b]||COLORS.vineyard,c=new T.Color(colors[0]),c1=new T.Color(colors[1]),rock=new T.Color(colors[2]),sand=new T.Color(colors[3]);
 const {h,broad,erosion,fine,mountain}=field;let stone=sm(.26,1.15,slope)*.80,sandMask=.10,forest=.45+.55*broad;
 c.lerp(c1,sm(.27,.76,broad)*.83);
 if(b==='alpine'){
  const snow=sm(35,105,h+(erosion-.5)*42);stone=Math.max(stone,1-snow);c.lerp(rock,stone*.62).lerp(c1,snow*.84);forest=.13;
 }else if(b==='canyon'){
  stone=Math.max(.36,stone);sandMask=.74;
  const layer=.5+.5*Math.sin(h*.39+erosion*3.5);c.lerp(rock,stone*(.48+.42*layer)).lerp(c1,(1-stone)*.47);forest=0;
 }else if(b==='neon'||b==='docks'){
  c.lerp(rock,.45+stone*.35);stone=.85;forest=.1;
 }else if(b==='vineyard'){
  // Colored field blocks divided by real topography; not an infinite carpet.
  const row=.5+.5*Math.sin(field.broad*36+erosion*12);
  c.lerp(c1,sm(.42,.82,row)*.46).lerp(sand,sm(.68,.9,fine)*.15);
  sandMask=.12+.28*sm(.38,.78,row);
 }else if(b==='autumn'){
  c.lerp(new T.Color(0x9d6437),sm(.45,.83,erosion)*.63);forest=.85;
 }else if(b==='rainforest')forest=.92;
 else if(b==='zen')c.lerp(new T.Color(0xb9a0a4),sm(.76,.93,broad)*.32);
 if(COAST.has(b)){const shore=1-sm(-.45,3.1,h);c.lerp(sand,shore*.82);sandMask=Math.max(sandMask,shore);}
 c.lerp(rock,stone*(b==='canyon'?.40:.54)).multiplyScalar(.91+.12*erosion+.10*fine);
 out.setRGB(c.r,c.g,c.b);facies.set(clamp(stone,0,1),clamp(sandMask,0,1),clamp(forest,0,1));
}

function baryY(x,z,p,i,j,k){
 const ax=p.getX(i),az=p.getZ(i),bx=p.getX(j),bz=p.getZ(j),cx=p.getX(k),cz=p.getZ(k),d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
 if(Math.abs(d)<1e-9)return null;
 const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d,w=1-u-v;
 return Math.min(u,v,w)<-.0002?null:u*p.getY(i)+v*p.getY(j)+w*p.getY(k);
}
export function buildHorizonTerrain(terrain,spec,{waterY=-.45,rings=RINGS}={}){
 const bd=terrainBoundary(terrain),count=bd.edges.length,field=makeLandscapeField(bd,spec,waterY),p=[],uv=[],co=[],fc=[],ind=[],tint=new T.Color(),fac=new T.Vector3();
 for(const d of rings)for(const e of bd.edges){
  const x=bd.cx+e.u*(bd.rx+d),z=bd.cz+e.v*(bd.rz+d);
  if(d===0){p.push(...e.pos);uv.push(...e.uv);co.push(...e.color);fc.push(...e.facies);continue;}
  const dx=x-e.pos[0],dz=z-e.pos[2],distance=Math.hypot(dx,dz);
  // The outward derivative is taken from the actual terrain boundary normal.
  // It decays into broad-scale terrain only after the seam, never an abrupt skirt.
  const tangent=(-e.normal[0]*dx-e.normal[2]*dz)/Math.max(.18,e.normal[1]),seedHeight=e.pos[1]+clamp(tangent,-distance*1.2,distance*1.2)*Math.exp(-distance/18);
  const f=field(x,z),bl=sm(0,COAST.has(spec.biome)?72:104,distance),y=mix(seedHeight,f.h,bl);
  const slope=Math.hypot(field(x+2,z).h-field(x-2,z).h,field(x,z+2).h-field(x,z-2).h)/4;
  pigment(spec.biome,f,slope,tint,fac);
  const pigmentBlend=sm(0,82,distance);
  p.push(x,y,z);uv.push(x*.32,z*.32);
  co.push(mix(e.color[0],tint.r,pigmentBlend),mix(e.color[1],tint.g,pigmentBlend),mix(e.color[2],tint.b,pigmentBlend));
  fc.push(mix(e.facies[0],fac.x,pigmentBlend),mix(e.facies[1],fac.y,pigmentBlend),mix(e.facies[2],fac.z,pigmentBlend));
 }
 for(let r=0;r<rings.length-1;r++)for(let i=0;i<count;i++){
  const next=(i+1)%count,a=r*count+i,b=r*count+next,c=(r+1)*count+i,d=(r+1)*count+next;ind.push(a,b,c,b,d,c);
 }
 const g=new T.BufferGeometry();
 for(const [name,data,size] of [['position',p,3],['uv',uv,2],['color',co,3],['dmTerrainFacies',fc,3]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));
 g.setIndex(ind);g.computeVertexNormals();
 for(let i=0;i<count;i++)g.attributes.normal.setXYZ(i,...bd.edges[i].normal);
 g.attributes.normal.needsUpdate=true;g.computeBoundingSphere();g.computeBoundingBox();
 // Exact barycentric height of the rendered mesh (not the analytic noise):
 // no floating trees or buildings on coarser distant triangles.
 function heightAt(x,z){
  const X=x-bd.cx,Z=z-bd.cz,d=Math.max(Math.abs(X)-bd.rx,Math.abs(Z)-bd.rz);
  if(d<-.001||d>rings.at(-1)+.001)return null;
  let r=0;while(r<rings.length-2&&d>rings[r+1])r++;
  const u=X/(bd.rx+d),v=Z/(bd.rz+d),N=bd.N;
  let station;if(v<-.9998)station=(u+1)*.5*N;else if(u>.9998)station=N+(v+1)*.5*N;else if(v>.9998)station=2*N+(1-u)*.5*N;else station=3*N+(1-v)*.5*N;
  const i=((Math.floor(station)%count)+count)%count,p=g.attributes.position;
  for(const j of [i,(i+count-1)%count,(i+1)%count]){
   const k=(j+1)%count,a=r*count+j,b=r*count+k,c=(r+1)*count+j,q=(r+1)*count+k;
   const h=baryY(x,z,p,a,b,c)??baryY(x,z,p,b,q,c);if(h!==null)return h;
  }return null;
 }
 return {geometry:g,boundary:bd,heightAt,field,rings};
}

// Small far-field 3D tree silhouettes; their actual trunks and closed crowns
// are instanced, never billboards. Nearby trees still use the original LODs.
function combine(parts){
 const positions=[],normals=[],colors=[];
 for(const [geo,tint] of parts){
  const obj=geo.index?geo.toNonIndexed():geo,p=obj.attributes.position,n=obj.attributes.normal,c=new T.Color(tint);
  for(let i=0;i<p.count;i++){positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i));colors.push(c.r,c.g,c.b);}
  if(obj!==geo)obj.dispose();geo.dispose();
 }
 const g=new T.BufferGeometry();for(const [k,ar] of [['position',positions],['normal',normals],['color',colors]])g.setAttribute(k,new T.Float32BufferAttribute(ar,3));g.computeBoundingSphere();return g;
}
function farTree(pine){
 const trunk=new T.CylinderGeometry(.025,.047,.54,6).translate(0,.27,0),parts=[[trunk,0x776b55]];
 if(pine){
  for(let i=0;i<4;i++){const radius=.25-i*.038,height=.45-i*.045,y=.32+i*.14;
   parts.push([new T.ConeGeometry(radius,height,9,1).translate(.017*Math.sin(i*2),y,0),i%2?0xbacbb4:0xe2e7cf]);}
 }else{
  parts.push([new T.IcosahedronGeometry(1,1).scale(.24,.32,.23).translate(0,.66,0),0xe7eddf]);
  parts.push([new T.IcosahedronGeometry(1,0).scale(.20,.23,.18).translate(-.13,.62,.02),0xbecdbd]);
  parts.push([new T.IcosahedronGeometry(1,0).scale(.19,.22,.20).translate(.14,.69,-.025),0xcad7be]);
 }
 return combine(parts);
}
const TREE_PALETTE=Object.freeze({
 vineyard:[0x618640,0x81a04a,0x496d38,0x9db264],alpine:[0x7c9c92,0x4f766c,0x8aabad,0x5d837b],
 rainforest:[0x315d3b,0x487f40,0x659c54,0x285e4b],autumn:[0x977132,0xc69636,0xb95023,0x6a823b,0xd6ad51],
 zen:[0x5c8f49,0x7ba65c,0xe6b6ce,0xc577a7],island:[0x6a9851,0x4d8555,0x82ad64]
});
function scatterRange(bd,rand,dmin,dmax){
 const side=Math.floor(rand()*4),u=rand()*2-1,d=dmin+Math.pow(rand(),1.45)*(dmax-dmin);
 const x=side%2?bd.cx+(side===1?1:-1)*(bd.rx+d):bd.cx+u*(bd.rx+d);
 const z=side%2?bd.cz+u*(bd.rz+d):bd.cz+(side===0?-1:1)*(bd.rz+d);
 return {x,z,d};
}
function buildHorizonForest(root,surface,spec,mobile,time){
 const b=spec.biome,palette=TREE_PALETTE[b];if(!palette)return 0;
 const rand=random((spec.seed||14)+5678),max=mobile?235:380,candidates=max*9,pines=[],broad=[],bd=surface.boundary,centers=[];
 // Actual woodland groves with irregular gaps. Distribute several colonies
 // across every side of the playable world, not a row of isolated trees.
 for(let side=0;side<4;side++)for(let j=0;j<3;j++){
  const d=70+rand()*240,u=-.72+j*.72+(rand()-.5)*.22;
  centers.push({x:bd.cx+(side%2?(side===1?1:-1):u)*(bd.rx+d),z:bd.cz+(side%2?u:(side===0?-1:1))*(bd.rz+d)});
 }
 for(let i=0;i<candidates&&pines.length+broad.length<max;i++){
  let pos=scatterRange(bd,rand,38,380);
  if(i%5!==0){const center=centers[Math.floor(rand()*centers.length)],a=rand()*TAU,r=Math.pow(rand(),.82)*(b==='rainforest'?22:16);pos={x:center.x+Math.cos(a)*r,z:center.z+Math.sin(a)*r};}
  const d=Math.max(Math.abs(pos.x-bd.cx)-bd.rx,Math.abs(pos.z-bd.cz)-bd.rz);if(d<38)continue;
  const y=surface.heightAt(pos.x,pos.z),cluster=fbm(pos.x*.035,pos.z*.035,(spec.seed||14)+43);
  if(y===null||y<.15||b==='alpine'&&y>85||cluster<.30||rand()>.48+cluster*.46)continue;
  if(pines.some(q=>Math.hypot(q.x-pos.x,q.z-pos.z)<2.1)||broad.some(q=>Math.hypot(q.x-pos.x,q.z-pos.z)<2.1))continue;
  const h=(b==='rainforest'?8.5:b==='alpine'?6.9:6.0)*( .76+rand()*.88),pine=b==='alpine'||(b==='zen'||b==='autumn')&&rand()<.33;
  (pine?pines:broad).push({x:pos.x,y,z:pos.z,h,rot:rand()*TAU,color:palette[Math.floor(rand()*palette.length)],w:.75+rand()*.45});
 }
 const material=new T.MeshStandardMaterial({name:'Far real botanical silhouettes',color:0xffffff,vertexColors:true,roughness:.96,side:T.FrontSide});
 material.onBeforeCompile=s=>{s.uniforms.dmHorizonWind=time;s.vertexShader='uniform float dmHorizonWind;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 #ifdef USE_INSTANCING
 float dmFarWind=sin(dmHorizonWind*.65+instanceMatrix[3].x*.036+instanceMatrix[3].z*.039);
 transformed.x+=max(0.,position.y-.25)*max(0.,position.y-.25)*dmFarWind*.018;
 #endif`);};
 material.customProgramCacheKey=()=> 'dm-v31-real-horizon-far-tree';
 const dummy=new T.Object3D();let total=0;
 for(const [pine,items] of [[true,pines],[false,broad]]){
  if(!items.length)continue;const geo=farTree(pine);
  // Split by quadrant so an orbit above a small portion of the world doesn't
  // submit every distant tree. No dynamic shadow-caster budget.
  const subsets=[[],[],[],[]];for(const p of items)subsets[(p.x>bd.cx?1:0)+(p.z>bd.cz?2:0)].push(p);
  for(const part of subsets){if(!part.length)continue;const batch=new T.InstancedMesh(geo,material,part.length);batch.name='Far '+(pine?'pine':'broadleaf')+' grove';part.forEach((p,i)=>{dummy.position.set(p.x,p.y-.045,p.z);dummy.rotation.set(0,p.rot,0);dummy.scale.set(p.h*p.w,p.h,p.h*p.w);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);batch.setColorAt(i,new T.Color(p.color));});batch.computeBoundingSphere();root.add(batch);total+=part.length;}
 }
 return total;
}

function buildSkyline(root,surface,spec,mobile,night){
 if(!['neon','docks'].includes(spec.biome))return 0;
 const bd=surface.boundary,rand=random((spec.seed||147)+7158),max=mobile?86:143,items=[],coast=spec.biome==='docks',districts=[];
 const palette=coast?[0x677d85,0x7e8b89,0x8f998a,0xa9aca1]:[0x42637e,0x657d96,0x8593a4,0x4a5d78,0x8e9aa7];
 for(let side=0;side<4;side++)for(let j=0;j<3;j++){
  const d=85+rand()*235,u=-.72+j*.72+(rand()-.5)*.2;
  districts.push({x:bd.cx+(side%2?(side===1?1:-1):u)*(bd.rx+d),z:bd.cz+(side%2?u:(side===0?-1:1))*(bd.rz+d)});
 }
 for(let i=0;i<max*12&&items.length<max;i++){
  let p=scatterRange(bd,rand,20,420);
  if(!coast&&i%5!==0){const c=districts[Math.floor(rand()*districts.length)],a=rand()*TAU,r=Math.sqrt(rand())*54;p={x:c.x+Math.cos(a)*r,z:c.z+Math.sin(a)*r};}
  if(Math.max(Math.abs(p.x-bd.cx)-bd.rx,Math.abs(p.z-bd.cz)-bd.rz)<20)continue;
  const y=surface.heightAt(p.x,p.z);
  if(y===null||coast&&y<.85||items.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<(a.w+9)*.56))continue;
  const density=fbm(p.x*.013,p.z*.016,(spec.seed||147)+24);
  if(density<.36)continue;
  const w=8+rand()*14,d=7+rand()*12,h=(coast?7:15)+Math.pow(rand(),coast?1.5:1.2)*(coast?25:82)*(.64+density*.70);
  items.push({x:p.x,y,z:p.z,w,d,h,color:palette[Math.floor(rand()*palette.length)]});
 }
 const facade=new T.MeshStandardMaterial({name:'Distant actual city facade',color:0xffffff,roughness:.67,metalness:.13});
 facade.onBeforeCompile=s=>{
  s.uniforms.dmSkylineNight=night;
  s.vertexShader='varying vec3 dmCityWorld,dmCityNormal;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  dmCityNormal=normal;vec4 dmCityP=vec4(position,1.);
  #ifdef USE_INSTANCING
  dmCityP=instanceMatrix*dmCityP;
  #endif
  dmCityWorld=(modelMatrix*dmCityP).xyz;`);
  s.fragmentShader='uniform float dmSkylineNight; varying vec3 dmCityWorld,dmCityNormal;\n'+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float dmCityWall=1.-step(.5,abs(dmCityNormal.y));
   vec2 dmCityUV=vec2(abs(dmCityNormal.x)>.5?dmCityWorld.z:dmCityWorld.x,dmCityWorld.y)*vec2(.25,.33);
   vec2 dmCityCell=fract(dmCityUV),dmCityAA=clamp(fwidth(dmCityUV),vec2(.01),vec2(.30));
   float dmWindow=dmCityWall*smoothstep(.10,.10+dmCityAA.x,dmCityCell.x)*(1.-smoothstep(.80-dmCityAA.x,.80,dmCityCell.x))*smoothstep(.16,.16+dmCityAA.y,dmCityCell.y)*(1.-smoothstep(.73-dmCityAA.y,.73,dmCityCell.y));
   float dmWindowRnd=fract(sin(dot(floor(dmCityUV),vec2(21.163,61.711)))*43758.5453);
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.39,.49,.61),dmWindow*.90);
  `);
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   outgoingLight+=dmWindow*dmSkylineNight*smoothstep(.42,.53,dmWindowRnd)*mix(vec3(.10,.24,.38),vec3(1.07,.73,.30),step(.59,dmWindowRnd))*.74;
   #include <opaque_fragment>`);
 };facade.customProgramCacheKey=()=> 'dm-v31-skyline-procedural-windows';
 const dummy=new T.Object3D(),geo=new T.BoxGeometry(1,1,1),rim=new T.MeshStandardMaterial({name:'Skyline tower roof housings',color:0x85939c,roughness:.91});
 const bins=[[],[],[],[]];for(const p of items)bins[(p.x>bd.cx?1:0)+(p.z>bd.cz?2:0)].push(p);
 for(const bin of bins){if(!bin.length)continue;const bodies=new T.InstancedMesh(geo,facade,bin.length),tops=new T.InstancedMesh(geo,rim,bin.length);bodies.name='Real distant tower districts';tops.name='Varied tower mechanical roofs';
  bin.forEach((p,i)=>{dummy.position.set(p.x,p.y+p.h*.5,p.z);dummy.rotation.set(0,0,0);dummy.scale.set(p.w,p.h,p.d);dummy.updateMatrix();bodies.setMatrixAt(i,dummy.matrix);bodies.setColorAt(i,new T.Color(p.color));dummy.position.set(p.x,p.y+p.h+Math.min(2,p.h*.04),p.z);dummy.scale.set(p.w*(.48+(i%4)*.08),Math.min(4,p.h*.08),p.d*.64);dummy.updateMatrix();tops.setMatrixAt(i,dummy.matrix);});bodies.computeBoundingSphere();tops.computeBoundingSphere();root.add(bodies,tops);
 }
 return items.length;
}

const SKY_LOOKS=Object.freeze({
 sun:{top:0x3f91d3,horizon:AIR_LOOKS.sun.color,cloud:0xf5faff,shade:0x93b5cb,coverage:.46,sun:1,night:0},
 rain:{top:0x687e97,horizon:AIR_LOOKS.rain.color,cloud:0xa5b5c3,shade:0x55697a,coverage:.79,sun:.16,night:0},
 snow:{top:0x709bc3,horizon:AIR_LOOKS.snow.color,cloud:0xe7eff7,shade:0xb0c8dd,coverage:.62,sun:.38,night:0},
 night:{top:0x07152f,horizon:AIR_LOOKS.night.color,cloud:0x374b73,shade:0x162844,coverage:.27,sun:0,night:1}
});
export const SKY_VERTEX=`
 varying vec3 dmSkyDirection;
 void main(){
  dmSkyDirection=position;
  // Angular sky: no visible photo plane and no dome edge when orbiting.
  // Camera translation is discarded, and the sky lies behind all geometry.
  vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position=clip.xyww;
 }
`;
export const SKY_FRAGMENT=`
 varying vec3 dmSkyDirection;
 uniform vec3 dmSkyTop,dmSkyHorizon,dmSkyCloud,dmSkyShade;
 uniform float dmSkyCoverage,dmSkySun,dmSkyNight,dmSkyTime;
 float skyHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float skyNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(skyHash(i),skyHash(i+vec2(1,0)),f.x),mix(skyHash(i+vec2(0,1)),skyHash(i+1.),f.x),f.y);}
 float skyFbm(vec2 p){return skyNoise(p)*.55+skyNoise(p*2.06+5.)*.25+skyNoise(p*4.13-3.)*.13+skyNoise(p*8.27+7.)*.07;}
 void main(){
  vec3 d=normalize(dmSkyDirection);float h=max(0.,d.y);
  vec3 color=mix(dmSkyHorizon,dmSkyTop,pow(smoothstep(0.,.88,h),.52));
  // Low, drifting 3D-directional cloud banks, not clouds painted onto a
  // landscape photograph. Multiple smooth scales supply billowing outlines.
  if(d.y>.012){
   vec2 p=d.xz/max(.23,d.y+.23)*2.65+vec2(dmSkyTime*.009,-dmSkyTime*.004);
   float f=skyFbm(p),fine=skyNoise(p*3.1+vec2(2.1,-1.7));
   float coverage=smoothstep(.82-dmSkyCoverage,.99-dmSkyCoverage,f);
   float cloudEdge=smoothstep(0.,.18,d.y);
   vec3 cloud=mix(dmSkyShade,dmSkyCloud,smoothstep(.30,.80,f+.10*fine));
   vec3 S=normalize(vec3(-80.,46.,39.));float sunFacing=max(0.,dot(d,S));
   cloud+=vec3(.25,.18,.08)*pow(sunFacing,20.)*dmSkySun;
   color=mix(color,cloud,coverage*cloudEdge*.90);
   float sunDisc=smoothstep(.9993,.99972,sunFacing),glow=pow(sunFacing,58.)*.28+pow(sunFacing,9.)*.07;
   color+=vec3(1.25,.88,.45)*dmSkySun*(glow+sunDisc*1.7)*(1.-coverage*.84);
   if(dmSkyNight>.5){
    // Sparse angular stars and one gentle moon, fade through cloud/horizon.
    vec2 starUV=vec2(atan(d.z,d.x)*112.,asin(d.y)*112.);
    vec2 cell=floor(starUV),local=fract(starUV)-.5;
    float aa=max(fwidth(starUV.x),fwidth(starUV.y));
    float rnd=skyHash(cell),star=step(.993,rnd)*(1.-smoothstep(.022,.095+aa*.30,length(local)))*(1.-coverage)*smoothstep(.10,.34,d.y)*(1.-smoothstep(.17,.50,aa));
    vec3 moonDir=normalize(vec3(.56,.54,-.68));float moon=smoothstep(.99958,.99982,dot(d,moonDir));
    color+=vec3(.69,.83,1.)*(star*.50+moon*.92*(1.-coverage*.82))*dmSkyNight;
   }
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`;
export function createProceduralCircuitSky(scene,weather='sun'){
 const time={value:0},night={value:0},u={dmSkyTime:time,dmSkyNight:night,dmSkyTop:{value:new T.Color()},dmSkyHorizon:{value:new T.Color()},dmSkyCloud:{value:new T.Color()},dmSkyShade:{value:new T.Color()},dmSkyCoverage:{value:0},dmSkySun:{value:0}};
 const material=new T.ShaderMaterial({name:'Weather procedural sky without photo',uniforms:u,vertexShader:SKY_VERTEX,fragmentShader:SKY_FRAGMENT,side:T.BackSide,depthWrite:false,depthTest:true,fog:false});
 scene.background=null; // retain scene.environment for HDRI reflections only
 const sky=new T.Mesh(new T.SphereGeometry(1,40,24),material);sky.name='Procedural angular sky';sky.frustumCulled=false;sky.renderOrder=-10000;scene.add(sky);
 function setWeather(w){const look=SKY_LOOKS[w]||SKY_LOOKS.sun;for(const [key,name] of [['top','dmSkyTop'],['horizon','dmSkyHorizon'],['cloud','dmSkyCloud'],['shade','dmSkyShade']])u[name].value.setHex(look[key]);u.dmSkyCoverage.value=look.coverage;u.dmSkySun.value=look.sun;night.value=look.night;}
 setWeather(weather);
 return {sky,time,night,setWeather,update(t){time.value=Number.isFinite(t)?t:0;}};
}

// Extend the existing water's exact shader and height, rather than laying a
// second opaque rectangle over it. No duplicate surface, no change to shore.
function extendOcean(root,scene,spec,far){
 if(!COAST.has(spec.biome))return false;
 const source=scene.getObjectByName(spec.biome+' animated water');
 if(!source?.isMesh)return false;source.updateWorldMatrix(true,false);source.geometry.computeBoundingBox();
 const box=source.geometry.boundingBox.clone().applyMatrix4(source.matrixWorld),cx=(box.min.x+box.max.x)*.5,cz=(box.min.z+box.max.z)*.5,y=(box.min.y+box.max.y)*.5,rx=(box.max.x-box.min.x)*.5,rz=(box.max.z-box.min.z)*.5,p=[],uv=[],idx=[];
 for(const [X,Z] of [[rx,rz],[Math.max(rx+5,far),Math.max(rz+5,far)]])for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(cx+u*X,y,cz+v*Z);uv.push(u*.5+.5,v*.5+.5);}
 for(let i=0;i<4;i++){const j=(i+1)%4;idx.push(i,j,i+4,j,j+4,i+4);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
 const mesh=new T.Mesh(g,source.material);mesh.name='Continuous distant ocean extension';root.add(mesh);return true;
}
export function createCircuitHorizon(scene,track,spec,{terrain,bounds,landTextures,mobile=false}={}){
 const root=new T.Group();root.name='V31 continuous real distant landscape';scene.add(root);
 const ocean=scene.getObjectByName(spec.biome+' animated water'),waterY=ocean?.position?.y??-.45;
 const surface=buildHorizonTerrain(terrain,spec,{waterY}),mesh=new T.Mesh(surface.geometry,terrain.material);mesh.name='Continuous terrain horizon beyond actual grid';mesh.receiveShadow=true;mesh.castShadow=false;root.add(mesh);
 const far=Math.max(surface.boundary.rx,surface.boundary.rz)+surface.rings.at(-1)+300,sky=createProceduralCircuitSky(scene,spec.weather||'sun');
 const trees=buildHorizonForest(root,surface,spec,mobile,sky.time),buildings=buildSkyline(root,surface,spec,mobile,sky.night),water=extendOcean(root,scene,spec,far);
 let triangles=0,batches=0;root.traverse(o=>{if(!o.isMesh)return;batches++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);});
 return {root,sky:sky.sky,surface,mesh,recommendedFar:Math.ceil(far*1.24),stats:{trees,buildings,water,triangles,batches},heightAt:surface.heightAt,update(t){sky.update(t);},setWeather:sky.setWeather};
}
