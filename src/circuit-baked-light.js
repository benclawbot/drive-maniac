// Route-specific static lighting, baked from the generated scene before release.
// Direct sunlight is disabled whenever real dynamic shadows are authoritative;
// diffuse sky/contact and a restrained first bounce remain on both profiles.
import * as T from 'three';
import {roadLightingControl} from './cinematic-lighting.js';
import {assetURL} from './asset-revisions.js';
import {terrainErosionLightingKey} from './circuit-terrain-erosion-v60.js';
// Browser startup downloads only the selected circuit/profile. Node-only
// diagnostic tooling loads the full generator fixture via a variable URL,
// deliberately outside esbuild's static browser dependency graph.
let NODE_FIELDS={};
if(typeof process!=='undefined'&&process.versions?.node&&typeof window==='undefined'){
 const fixtureURL=new URL('./circuit-light-fields-v37.js',import.meta.url).href;
 try{NODE_FIELDS=(await import(fixtureURL)).PACKED_LIGHT_FIELDS||{};}catch{}
}
const preloadedFields=new Map(),builtins=new Set(['alpine','neon','vineyard','rainforest','canyon','docks','zen','autumn','island']);
export function circuitLightFieldPath(spec,mobile){
 return builtins.has(spec?.id)?'./assets/pbr/circuit-light-v37/'+spec.id+'-'+(mobile?'m':'d')+'.json':null;
}
function validRow(row){
 return row&&row.rw===512&&row.rh===16&&row.gw===112&&row.gh===112&&Array.isArray(row.bounds)&&row.bounds.length===6&&row.bounds.every(Number.isFinite)&&row.bounds[2]>0&&row.bounds[3]>0&&row.bounds[5]>0&&typeof row.road==='string'&&typeof row.land==='string'&&row.road.length<120000&&row.land.length<180000&&Number.isFinite(row.occluders);
}
export async function preloadCircuitLighting(spec,mobile,{fetcher=globalThis.fetch,timeoutMs=3500}={}){
 const path=circuitLightFieldPath(spec,mobile);if(!path||typeof fetcher!=='function')return false;
 const controller=new AbortController();let timer;
 try{
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Baked lighting timeout'));},timeoutMs);});
  const payload=await Promise.race([(async()=>{const response=await fetcher(assetURL(path),{signal:controller.signal});if(!response.ok)throw Error('Baked lighting unavailable');return response.json();})(),timeout]);
  if(typeof payload?.key!=='string'||!payload.key.startsWith(spec.id+':'+(mobile?'m':'d')+':')||!validRow(payload.field))return false;
  const row=payload.field,road=decodeCircuitLightField(row.road,row.rw*row.rh*4),land=decodeCircuitLightField(row.land,row.gw*row.gh*4);
  preloadedFields.set(payload.key,{...row,road,land});return true;
 }catch{return false;}finally{clearTimeout(timer);}
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const TAU=Math.PI*2,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const sun=V(-80,46,39).normalize(),sunU=V().crossVectors(sun,V(0,1,0)).normalize(),sunV=V().crossVectors(sun,sunU).normalize();
export function routeLightingKey(track,mobile,terrain=null){
 let h=2166136261;for(const s of track.samples){for(const q of [s.x,s.y,s.z,s.bank]){h=Math.imul(h^Math.round(q*1000),16777619);}}
 const terrainKey=terrainErosionLightingKey(track.id,terrain?.geometry?.attributes?.position?.array);
 return track.id+':'+(mobile?'m':'d')+':'+(h>>>0).toString(16)+':'+track.width+(terrainKey?':'+terrainKey:'');
}
function collectOccluders(group){
 const list=[],bb=new T.Box3(),matrix=new T.Matrix4(),world=new T.Matrix4();
 group.updateMatrixWorld(true);
 group.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes.position||o.count===0||o.userData.elevatedRoadDeck)return;
  const n=o.name.toLowerCase(),m=o.material;
  if(Array.isArray(m)||m?.transparent||m?.isMeshBasicMaterial||/water|foam|roadside embankment|road shoulder|road deck|drivable closed|ground contact|terrain|window|letter|circuit hazard|roadside activity|roadside .* lod|fence|lamp|wire|spectator|racing line|kerb|start finish/.test(n))return;
  const botanical=/circuit botanical.*leaf/.test(n),rock=/crag|rock|mesa|mountain|stone/.test(n),solid=/circuit details|craft(ed)? landmark|scanned roadside|bridge|guard|roadside static/.test(n);
  if(!botanical&&!rock&&!solid)return;
  // Botanical LOD is initialized to the complete distant cohort. Dynamic
  // small props and movable actors are deliberately never baked.
  const g=o.geometry;g.computeBoundingBox();const count=o.isInstancedMesh?o.count:1;
  for(let j=0;j<count;j++){
   if(o.isInstancedMesh){o.getMatrixAt(j,matrix);world.multiplyMatrices(o.matrixWorld,matrix);}else world.copy(o.matrixWorld);
   bb.copy(g.boundingBox).applyMatrix4(world);const sx=bb.max.x-bb.min.x,sy=bb.max.y-bb.min.y,sz=bb.max.z-bb.min.z;
   if(sx<.38||sy<.36||sz<.38||sx>55||sz>55)continue;
   if(!botanical&&!rock&&sy<.72)continue;
   const cx=(bb.min.x+bb.max.x)*.5,cy=(bb.min.y+bb.max.y)*.5,cz=(bb.min.z+bb.max.z)*.5;
   list.push({cx,cy,cz,rx:sx*.5,ry:sy*.5,rz:sz*.5,botanical,rock,opacity:botanical?.65:rock?.91:1});
  }
 });return list;
}
function buildOcclusionGrid(occluders,track){
 const cell=7,grid=new Map(),key=(x,z)=>x+','+z;
 function insert(o){for(let x=Math.floor((o.cx-o.rx)/cell);x<=Math.floor((o.cx+o.rx)/cell);x++)for(let z=Math.floor((o.cz-o.rz)/cell);z<=Math.floor((o.cz+o.rz)/cell);z++){const k=key(x,z);let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(o);}}
 for(const o of occluders)insert(o);
 // Explicit elevated deck proxies sampled from its exact branch and bank;
 // lower receivers see the bridge overhead, upper receivers do not see it
 // as a phantom surface above themselves.
 for(const span of track.crossings||[])for(let i=Math.floor(span.start);i<span.end;i+=2){
  const a=track.samples[i%track.n],b=track.samples[(i+2)%track.n],half=track.width*.5+.8;
  const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2-.30,dx=b.x-a.x,dz=b.z-a.z,dl=Math.hypot(dx,dz)||1;
  insert({cx:x,cy:y,cz:z,rx:Math.abs(dx)*.5+half*Math.abs(a.nx),rz:Math.abs(dz)*.5+half*Math.abs(a.nz),ry:.33+Math.abs(a.bank)*half+Math.abs(a.y-b.y)*.5,deck:true,dx:dx/dl,dz:dz/dl,half,len:dl*.5+.25,opacity:1});
 }
 return {get(x,z){return grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))||[];}};
}
const diffuseDirections=Array.from({length:10},(_,i)=>{const h=Math.sqrt((i+.5)/10),r=Math.sqrt(1-h*h),a=i*2.399963;return [Math.cos(a)*r,h,Math.sin(a)*r];});
const sunDirections=Array.from({length:5},(_,i)=>{const a=i*2.399963,r=.075*Math.sqrt(i/4);return sun.clone().addScaledVector(sunU,Math.cos(a)*r).addScaledVector(sunV,Math.sin(a)*r).normalize().toArray();});
function visibilityAt(x,y,z,ground,grid,dirs,maxDist,normal=null){
 let loss=0;
 for(const base of dirs){
  let [dx,dy,dz]=base;
  if(normal){const n=normal,tx=n[1],ty=-n[0],tz=0,txl=Math.hypot(tx,ty)||1;
   const ux=tx/txl,uy=ty/txl,uz=tz,vx=-n[2]*uy,vy=n[2]*ux,vz=n[0]*uy-n[1]*ux;
   [dx,dy,dz]=[ux*base[0]+n[0]*base[1]+vx*base[2],uy*base[0]+n[1]*base[1]+vy*base[2],uz*base[0]+n[2]*base[1]+vz*base[2]];
  }
  let hit=0;
  // Short soft contact taps, then coarser distant visibility.
  for(let d=.34;d<=maxDist;d+=d<3?.65:d<12?1.4:2.7){
   const X=x+dx*d,Y=y+dy*d,Z=z+dz*d;
   if(ground.within?.(X,Z)===false)break;
   if(Y<ground(X,Z)+.035){hit=1;break;}
   for(const o of grid.get(X,Z)){
    if(Math.abs(Y-o.cy)>o.ry||Math.abs(X-o.cx)>o.rx||Math.abs(Z-o.cz)>o.rz)continue;
    const xx=X-o.cx,zz=Z-o.cz;
    if(o.deck&&(y>=o.cy-.25||Math.abs(xx*o.dx+zz*o.dz)>o.len||Math.abs(xx*o.dz-zz*o.dx)>o.half))continue;
    if((o.botanical||o.rock)&&((xx/o.rx)**2+((Y-o.cy)/o.ry)**2+(zz/o.rz)**2>1))continue;
    hit=Math.max(hit,o.opacity*(maxDist<20?.36+.64*(1-d/maxDist):1));
   }
   if(hit>.91)break;
  }
  loss+=hit;
 }
 return 1-loss/dirs.length;
}
export function bakeCircuitLighting(group,track,terrain,ground,{quick=false}={}){
 const occluders=collectOccluders(group),grid=buildOcclusionGrid(occluders,track),rw=quick?256:512,rh=quick?8:16,gw=quick?56:112,gh=gw;
 terrain.geometry.computeBoundingBox();const bb=terrain.geometry.boundingBox,bounds=[bb.min.x,bb.min.z,bb.max.x-bb.min.x,bb.max.z-bb.min.z,bb.min.y,Math.max(1,bb.max.y-bb.min.y)];
 const road=new Uint8Array(rw*rh*4),land=new Uint8Array(gw*gh*4),position=terrain.geometry.attributes.position;
 const sample=(x,y,z,normal,arr,p)=>{
  const sky=visibilityAt(x,y+.105,z,ground,grid,quick?diffuseDirections.slice(0,6):diffuseDirections,13,normal);
  const light=visibilityAt(x,y+.13,z,ground,grid,sunDirections,52);
  arr[p]=Math.round(255*(.37+.63*sky));arr[p+1]=Math.round(255*(.18+.82*light));
  // A bounded, non-directional first bounce retained in shaded areas. A
  // little adjacent surface color is applied in shader, not fake extra sun.
  arr[p+2]=Math.round(255*clamp((1-sky)*.58+(1-light)*.14,0,.76));
  arr[p+3]=Math.round(255*clamp((y-bounds[4])/bounds[5],0,1));
 };
 for(let j=0;j<rh;j++)for(let i=0;i<rw;i++){
  const p=(i+.5)/rw*track.n,k=Math.floor(p)%track.n,a=track.samples[k],b=track.samples[(k+1)%track.n],t=p-Math.floor(p),lat=(.5-(j+.5)/rh)*track.width;
  const x=a.x+(b.x-a.x)*t+(a.nx+(b.nx-a.nx)*t)*lat,z=a.z+(b.z-a.z)*t+(a.nz+(b.nz-a.nz)*t)*lat,y=a.y+(b.y-a.y)*t+(a.bank+(b.bank-a.bank)*t)*lat;
  const n=V(-a.nx*a.bank,1,-a.nz*a.bank).normalize().toArray();sample(x,y,z,n,road,(j*rw+i)*4);
 }
 for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){
  const x=bounds[0]+(i+.5)/gw*bounds[2],z=bounds[1]+(j+.5)/gh*bounds[3],y=ground(x,z),n=V(ground(x-.5,z)-ground(x+.5,z),1,ground(x,z-.5)-ground(x,z+.5)).normalize().toArray();
  sample(x,y,z,n,land,(j*gw+i)*4);
 }
 return {road,land,rw,rh,gw,gh,bounds,occluders:occluders.length};
}
export function decodeCircuitLightField(encoded,length){
 const packed=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),planes=new Uint8Array(length),out=new Uint8Array(length);
 let i=0,j=0;while(i<packed.length&&j<length){const c=packed[i++];if(c>=128){const n=c-127;if(i>=packed.length||j+n>length)throw Error("Corrupt circuit light field");planes.fill(packed[i++],j,j+n);j+=n;}else{const n=c+1;if(i+n>packed.length||j+n>length)throw Error("Corrupt circuit light field");planes.set(packed.subarray(i,i+n),j);i+=n;j+=n;}}
 if(j!==length||i!==packed.length)throw Error('Corrupt circuit light field');
 for(let k=0;k<length;k++)out[k]=planes[(k%4)*(length/4)+(k>>2)];
 return out;
}
function packedFor(track,mobile,terrain){
 const key=routeLightingKey(track,mobile,terrain),ready=preloadedFields.get(key);if(ready)return ready;
 const row=NODE_FIELDS[key];if(!validRow(row))return null;
 try{return {...row,road:decodeCircuitLightField(row.road,row.rw*row.rh*4),land:decodeCircuitLightField(row.land,row.gw*row.gh*4)};}catch{return null;}
}
function texture(data,w,h,repeat=false){const t=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType);t.colorSpace=T.NoColorSpace;t.wrapS=repeat?T.RepeatWrapping:T.ClampToEdgeWrapping;t.wrapT=T.ClampToEdgeWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;}
const bounceTint={alpine:[.76,.87,1],canyon:[1,.62,.36],vineyard:[.64,.83,.34],rainforest:[.44,.79,.40],autumn:[1,.64,.32],zen:[.76,.81,.62],island:[.70,.85,.60],neon:[.67,.75,.90],docks:[.66,.76,.80]};
export function installCircuitBakedLighting(group,track,spec,terrain,ground,{mobile=false,skip=false}={}){
 if(skip)return null;
 let data=packedFor(track,mobile,terrain),source='offline';
 if(!data){data=bakeCircuitLighting(group,track,terrain,ground,{quick:true});source='custom-once';}
 const rt=texture(data.road,data.rw,data.rh,true),lt=texture(data.land,data.gw,data.gh),bounds= new T.Vector4(...data.bounds.slice(0,4)),yrange=new T.Vector2(...data.bounds.slice(4,6)),tint=V(...(bounceTint[spec.biome]||bounceTint.island));
 let roads=0,groundMats=0;const used=new Set();
 group.traverse(o=>{
  if(!o.isMesh||Array.isArray(o.material)||!o.material?.isMeshStandardMaterial)return;
  let m=o.material;
  const isRoad=/Complete drivable closed course|Elevated crossing road deck/.test(o.name);
  const isGround=o===terrain||/Continuous graded road shoulder|Roadside embankment closure|Circuit details|Crafted landmark|Scanned roadside|Botanical/.test(o.name);
  if(!isRoad&&!isGround||m.transparent)return;
  // Scanned models may share material across separate tracks. Clone only
  // those shared materials; all other materials are already scene-local.
  if(/Scanned roadside/.test(o.name)){const old=m;m=old.clone();m.onBeforeCompile=old.onBeforeCompile;m.customProgramCacheKey=old.customProgramCacheKey;o.material=m;}
  if(used.has(m))return;used.add(m);
  const prev=m.onBeforeCompile,prevKey=m.customProgramCacheKey();
  if(isRoad){
   const p=o.geometry.attributes.position,arr=new Float32Array(p.count*3);
   for(let i=0;i<p.count;i++){const k=Math.floor(i/5)%track.n,v=track.samples[k],lat=(p.getX(i)-v.x)*v.nx+(p.getZ(i)-v.z)*v.nz,a=k/track.n*TAU;arr[i*3]=lat;arr[i*3+1]=Math.cos(a);arr[i*3+2]=Math.sin(a);}
   o.geometry.setAttribute('dmCircuitLightFrame',new T.BufferAttribute(arr,3));roads++;
  }else groundMats++;
  m.onBeforeCompile=function(s,r){prev.call(this,s,r);
   s.uniforms.dmCircuitBake={value:isRoad?rt:lt};s.uniforms.dmCircuitBakeControl=roadLightingControl;s.uniforms.dmCircuitBakeBounds={value:bounds};s.uniforms.dmCircuitBakeYRange={value:yrange};s.uniforms.dmCircuitBounceTint={value:tint};
   s.vertexShader=(isRoad?'attribute vec3 dmCircuitLightFrame; varying vec3 dmCircuitBakeFrame;\n':'varying vec3 dmCircuitBakePosition;\n')+s.vertexShader.replace('#include <begin_vertex>',isRoad?'#include <begin_vertex>\ndmCircuitBakeFrame=dmCircuitLightFrame;':`#include <begin_vertex>
   vec4 dmCircuitBP=vec4(position,1.);
   #ifdef USE_INSTANCING
   dmCircuitBP=instanceMatrix*dmCircuitBP;
   #endif
   dmCircuitBakePosition=(modelMatrix*dmCircuitBP).xyz;`);
   s.fragmentShader=(isRoad?'varying vec3 dmCircuitBakeFrame;\n':'varying vec3 dmCircuitBakePosition;\n')+'uniform sampler2D dmCircuitBake;uniform vec2 dmCircuitBakeControl,dmCircuitBakeYRange;uniform vec4 dmCircuitBakeBounds;uniform vec3 dmCircuitBounceTint;\n'+s.fragmentShader;
   s.fragmentShader=s.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
   ${isRoad?`vec2 dmBakePhase=dmCircuitBakeFrame.yz;
   vec2 dmBakeGrad=vec2(-dmBakePhase.y,dmBakePhase.x)*(.1591549431/max(dot(dmBakePhase,dmBakePhase),.001));
   vec2 dmBakeUV=vec2(atan(dmBakePhase.y,dmBakePhase.x)*.1591549431,.5-dmCircuitBakeFrame.x/${track.width.toFixed(5)});
   vec4 dmBakedLight=textureGrad(dmCircuitBake,dmBakeUV,vec2(dot(dmBakeGrad,dFdx(dmBakePhase)),dFdx(dmBakeUV.y)),vec2(dot(dmBakeGrad,dFdy(dmBakePhase)),dFdy(dmBakeUV.y)));
   float dmBakeWeight=1.;`:`vec2 dmBakeUV=(dmCircuitBakePosition.xz-dmCircuitBakeBounds.xy)/dmCircuitBakeBounds.zw;
   vec4 dmBakedLight=texture2D(dmCircuitBake,dmBakeUV);
   float dmBakeHeight=dmCircuitBakeYRange.x+dmBakedLight.a*dmCircuitBakeYRange.y;
   float dmBakeWeight=1.-smoothstep(.6,4.5,dmCircuitBakePosition.y-dmBakeHeight);
   dmBakeWeight*=step(0.,dmBakeUV.x)*step(0.,dmBakeUV.y)*step(dmBakeUV.x,1.)*step(dmBakeUV.y,1.);`}
   float dmBakeSky=mix(1.,dmBakedLight.r,dmCircuitBakeControl.y*dmBakeWeight);
   float dmBakeSun=mix(1.,dmBakedLight.g,dmCircuitBakeControl.x*dmBakeWeight);
   vec3 dmBakeIndirect=reflectedLight.indirectDiffuse;
   reflectedLight.indirectDiffuse=dmBakeIndirect*dmBakeSky+dmBakeIndirect*dmCircuitBounceTint*(dmBakedLight.b*.18*dmCircuitBakeControl.y*dmBakeWeight);
   reflectedLight.indirectSpecular*=mix(1.,dmBakeSky,.36);
   reflectedLight.directDiffuse*=dmBakeSun;
   reflectedLight.directSpecular*=dmBakeSun;
   `);
  };
  m.customProgramCacheKey=()=>prevKey+'|dm37-baked-'+(isRoad?'road-'+track.width:'land');m.needsUpdate=true;
 });
 return {source,roads,groundMats,occluders:data.occluders,bytes:data.road.length+data.land.length,textures:[rt,lt]};
}
