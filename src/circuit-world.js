import {customEdgeTrack,roadCoversPoint,exposedCircuitEdge} from './circuit-edge.js';
import {applyCircuitTerrainErosion} from './circuit-terrain-erosion-v60.js';
import {installCircuitBakedLighting} from './circuit-baked-light.js';
// Generated themed scenery for the nine new circuits. All geometry and pigments
// are original; the shared existing scan textures retain their recorded licenses.
// Road meshes and terrain shoulder elevations come from the exact racing samples.
import * as T from 'three';
import {installArchitectureFinish} from './architecture-material-v62.js';
import {bindRelief,reliefAvailable,installSceneryRelief} from './scenery-relief-v37.js';
import {installVertexWind,bakeWindWeights} from './nature-motion.js';
import { tuneRoadSurface,surfaceWeather } from './road-surface.js';
import {buildBotanicalWorld} from './circuit-nature.js';
import {planVegetationCorridor,createRoadsideVegetation} from './roadside-corridor.js';
import {createCircuitLandmarks} from './circuit-landmarks-v31.js';
import {createCircuitActivity} from './circuit-activity-v31.js';
import {createScannedPropKit} from './scanned-props-v32.js';
import {installDirtSurfaceShader} from './circuit-surfaces.js';
import {bakeCircuitBathymetry,createCircuitWaterMaterial,selectCircuitWaterBake} from './ocean-material.js';
const clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp;
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const tau=Math.PI*2;
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const colors={
 alpine:{grass:0xdeeefa,rock:0x72879b,sand:0xc5d8e7,roadside:0xc5d8e7,trees:[0x527d76,0x41635c,0x78968d]},
 neon:{grass:0x41535d,rock:0x555d66,sand:0x637480,roadside:0x596b77,trees:[0x476969,0x3b6460]},
 vineyard:{grass:0x6cae34,rock:0x9c885a,sand:0xb18b50,roadside:0x917744,trees:[0x79a43d,0x527d2b,0xa4b94e]},
 rainforest:{grass:0x269c50,rock:0x587375,sand:0x8e8e63,roadside:0x5c8350,trees:[0x419e53,0x2c8051,0x69ba45]},
 canyon:{grass:0xe1ab65,rock:0xaf6941,sand:0xe3ab65,roadside:0xc78c49,trees:[0x78884e,0x849959]},
 docks:{grass:0xa0a6a7,rock:0x747f82,sand:0xa2a29a,roadside:0x909da0,trees:[0x426b60]},
 zen:{grass:0x79c45f,rock:0x7c9890,sand:0xc5b598,roadside:0xa5a283,trees:[0xef87b0,0xffb7ce,0xde568e]},
 autumn:{grass:0xcfa249,rock:0x776b57,sand:0xb79a63,roadside:0xa29258,trees:[0xf3a037,0xc64b28,0xe9c355,0x963b29,0xe26c2a]},
 island:{grass:0x76c43e,rock:0xaaa08c,sand:0xe5cd98,roadside:0xe3cf9e,trees:[0x54954b,0x6eae4b,0x309050]}
};
const waterBiomes=new Set(['island','docks','rainforest','zen','autumn']);
const material=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.79,...extra});
// One connected, weathered sandstone buttress. Recessed beds follow the
// same fractured perimeter from the buried talus to the pale cap rock.
function sandstoneGeometry(){
 const sides=19,p=[],uv=[],indices=[],rings=[
  [-.55,.72],[.01,.65],[.17,.50],[.23,.47],[.29,.48],[.33,.44],
  [.58,.41],[.62,.37],[.68,.38],[.85,.34],[.90,.36],[.98,.34],[1,.30]
 ];
 for(const [j,[h,r]] of rings.entries())for(let i=0;i<sides;i++){
  const a=i*tau/sides,c=Math.cos(a),s=Math.sin(a);
  const edge=.93+.085*Math.sin(a*3+.2)+.07*Math.cos(a*7)+.04*Math.sin(a*9+j*.3);
  p.push(c*edge*r+.055*h,h+.028*c-.017*s+.011*Math.cos(a*3+j*.5),s*r*edge);
  uv.push(i/sides,h);
  if(!j)continue;
  const k=(j-1)*sides+i,next=(j-1)*sides+(i+1)%sides;
  indices.push(k,k+sides,next,next,k+sides,next+sides);
 }
 const end=(rings.length-1)*sides;
 for(let j=1;j<sides-1;j++)indices.push(0,j,j+1,end,end+j+1,end+j);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
 const flat=g.toNonIndexed();flat.computeVertexNormals();return flat;
}
function batcher(group,crags=null,tex=null){
 const batches=new Map(),geo={
  box:new T.BoxGeometry(1,1,1), cylinder:new T.CylinderGeometry(.48,.55,1,10),
  cone:new T.ConeGeometry(.58,1,12), ball:new T.SphereGeometry(.5,12,8),
  rock:new T.IcosahedronGeometry(.65,1), ring:new T.TorusGeometry(.45,.08,6,20),
  beam:new T.CylinderGeometry(.5,.5,1,8), roof:new T.CylinderGeometry(.707,.707,1,4,1,false,Math.PI/4),
 };
 // A real closed gable roof prism, with eaves and thickness.
 const roofP=[-.5,0,-.5,.5,0,-.5,0,.42,-.5,-.5,0,.5,.5,0,.5,0,.42,.5],roofI=[0,2,1,3,4,5,0,3,5,0,5,2,1,2,5,1,5,4,0,1,4,0,4,3];
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.Float32BufferAttribute(roofP,3));rg.setIndex(roofI);rg.computeVertexNormals();geo.roof=rg;
 // Keep sculpted jointed rock strata instead of visible icosahedral blobs.
 if(crags){let i=0;crags.traverse(o=>{if(o.isMesh&&o.geometry){const g=o.geometry.clone();g.computeBoundingBox();const bs=g.boundingBox,sz=bs.getSize(V()),c=bs.getCenter(V());g.translate(-c.x,-c.y,-c.z);g.scale(1.12/Math.max(.001,sz.x),1.22/Math.max(.001,sz.y),1.12/Math.max(.001,sz.z));g.computeVertexNormals();geo['crag'+i++]=g;}});}
 const mats=new Map(),urbanNight={value:0}; const dummy=new T.Object3D();
 const obtain=(kind,key,opts={})=>{const id=kind+'|'+key;if(!batches.has(id)){if(!mats.has(key)){const m=material(0xffffff,opts);
 // Semantic material identity survives procedural batching and LOD changes.
 if(/^(stone|mountain|mesaLayer|smallStone|gardenStone|shoreBoulder|retainingStone|slate|pagodaRoof)$/.test(key))m.userData.weatherSurface='rock';
 else if(key==='bark')m.userData.weatherSurface='bark';
 else if(key==='cactus')m.userData.weatherSurface='meadow';
 const architectural=installArchitectureFinish(m,key,tex,urbanNight);
 if(!architectural&&opts.map&&/stone|mountain|mesa|smallStone|bark|plaster|slate/i.test(key)){
   // Preserve each theme's stone pigment while exposing scan relief and
   // irregular strata in world space; never stretch the same UV on a cliff.
   m.onBeforeCompile=sh=>{sh.vertexShader='varying vec3 dmPropWorld;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec4 dmPropP=vec4(position,1.);
   #ifdef USE_INSTANCING
    dmPropP=instanceMatrix*dmPropP;
   #endif
   dmPropWorld=(modelMatrix*dmPropP).xyz;
   `);sh.fragmentShader='varying vec3 dmPropWorld;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   vec3 dmPropN=normalize(cross(dFdx(dmPropWorld),dFdy(dmPropWorld)));vec3 dmPropW=pow(abs(dmPropN),vec3(3.));dmPropW/=max(.001,dmPropW.x+dmPropW.y+dmPropW.z);
   vec3 dmPropScan=texture2D(map,dmPropWorld.zy*.47).rgb*dmPropW.x+texture2D(map,dmPropWorld.xz*.47).rgb*dmPropW.y+texture2D(map,dmPropWorld.xy*.47).rgb*dmPropW.z;
   float propLuma=dot(dmPropScan,vec3(.21,.72,.07));float bedding=sin(dmPropWorld.y*5.3+dmPropWorld.x*.20+sin(dmPropWorld.z*.36))*.5+.5;
   diffuseColor.rgb*=clamp(.47+propLuma*1.49,.52,1.28)*(.86+.14*bedding*(1.-dmPropW.y));
   #endif`);};m.customProgramCacheKey=()=> 'dm30-textured-material-'+key;
 }
 if(key==='neonLight'){
  const old=m.onBeforeCompile,prior=m.customProgramCacheKey();
  m.onBeforeCompile=function(sh,r){
   old.call(this,sh,r);
   // Local window coordinates let every instance share a mullion, a
   // transom and darker reveals without extra layers of glass geometry.
   const glazing=key!=='neonLight';
   if(glazing){
    sh.vertexShader='varying vec2 dmPane;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n dmPane=uv;');
    sh.fragmentShader='varying vec2 dmPane;\n'+sh.fragmentShader;
   }
   sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    totalEmissiveRadiance*=vColor.rgb;
   #endif
   ${glazing?`vec2 dmFrame=abs(dmPane-.5);
    vec2 dmAA=max(vec2(.005),fwidth(dmPane));
    float dmReveal=1.-smoothstep(.33,.52,max(dmFrame.x,dmFrame.y));
    float dmBar=smoothstep(.005,.015+dmAA.x,dmFrame.x);
    float dmCross=smoothstep(.005,.014+dmAA.y,abs(dmPane.y-.72));
    float dmGrid=mix(.18,1.,dmBar*dmCross);
    totalEmissiveRadiance*=mix(.24,1.,dmReveal*dmGrid)*(.65+.64*dmPane.y);`:''}`);
  };
  m.customProgramCacheKey=()=>prior+'-pane-'+key;
 }
 if(!architectural)installSceneryRelief(m,tex,{scale:/wood|bark/.test(key)?.66:.47,strength:/stone|rock|mesa|mountain/i.test(key)?.72:.49});
 mats.set(key,m);}batches.set(id,{geometry:geo[kind],material:mats.get(key),items:[]});}return batches.get(id);};
 function put(kind,key,pos,scale,col,rot=0,opts={}){if(kind==='rock'&&geo.crag0)kind='crag'+(Math.abs(Math.floor(pos[0]*13.7+pos[2]*29.1+scale[0]*.74))%Object.keys(geo).filter(k=>k.startsWith('crag')).length);const b=obtain(kind,key,opts);dummy.position.set(...pos);dummy.scale.set(...scale);if(rot?.isQuaternion)dummy.quaternion.copy(rot);else if(Array.isArray(rot))dummy.rotation.set(...rot);else dummy.rotation.set(0,rot,0);dummy.updateMatrix();b.items.push([dummy.matrix.clone(),new T.Color(col)]);}
 function beam(key,a,b,width,col,opts={}){const delta=V(...b).sub(V(...a)),q=new T.Quaternion().setFromUnitVectors(V(0,1,0),delta.clone().normalize());put('beam',key,a.map((x,i)=>(x+b[i])*.5),[width,delta.length(),width],col,q,opts);}
 function finish(){
  let count=0;for(const [id,b] of batches){
   // Really dense groups (city windows, wooded stone walls) are divided into
   // spatial quarters so the real game renderer can frustum-cull distant
   // districts instead of submitting every instanced object every frame.
   let subsets=[b.items];
   const tris=(b.geometry.index?.count??b.geometry.attributes.position.count)/3;
   if(crags&&b.items.length>=160&&tris*b.items.length>=18000){
    let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
    for(const [m] of b.items){const x=m.elements[12],z=m.elements[14];xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);}
    if(Math.max(xmax-xmin,zmax-zmin)>65){const cx=(xmin+xmax)*.5,cz=(zmin+zmax)*.5;subsets=[[],[],[],[]];for(const p of b.items)subsets[(p[0].elements[12]>cx?1:0)+(p[0].elements[14]>cz?2:0)].push(p);}
   }
   for(const subset of subsets){if(!subset.length)continue;
    const inst=new T.InstancedMesh(b.geometry,b.material,subset.length);inst.name='Circuit details '+id;inst.receiveShadow=true;inst.castShadow=!/window|leaf|small|lamp|flower|light|crop/.test(id);subset.forEach(([m,c],i)=>{inst.setMatrixAt(i,m);inst.setColorAt(i,c);});inst.computeBoundingSphere();group.add(inst);count++;
   }
  }return count;
 }
 return {put,beam,finish,geo,setWeather(w){urbanNight.value=w==='night'?1:0;}};
}
export function inElevatedSpan(track,i){
 const n=track.n,p=((i%n)+n)%n;
 return (track.crossings||track.bridgeSpans||[]).some(s=>s.start<=s.end?p>=s.start&&p<=s.end:p>=s.start||p<=s.end);
}
function locator(track,{groundOnly=false}={}){
 const ss=track.samples,n=ss.length,blocked=Uint8Array.from({length:n},(_,i)=>groundOnly&&inElevatedSpan(track,i+.5)?1:0);
 return (x,z)=>{
  let d2=Infinity,idx=0;
  for(let i=0;i<n;i+=5){if(blocked[i])continue;const p=ss[i],dd=(x-p.x)**2+(z-p.z)**2;if(dd<d2){d2=dd;idx=i;}}
  let y=0,bank=0,lat=0,dx0=0,dz0=0,index=idx;d2=Infinity;
  for(let j=-10;j<=10;j++){const i=(idx+j+n)%n;if(blocked[i])continue;const a=ss[i],b=ss[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/Math.max(1e-6,dx*dx+dz*dz),0,1),px=a.x+t*dx,pz=a.z+t*dz,d=(px-x)**2+(pz-z)**2;
   if(d<d2){d2=d;y=mix(a.y,b.y,t);bank=mix(a.bank,b.bank,t);lat=(x-px)*a.nx+(z-pz)*a.nz;dx0=px;dz0=pz;index=i+t;}}
  return {d:Math.sqrt(d2),y,bank,lat,x:dx0,z:dz0,index};
 };
}
function routeBounds(track){let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;for(const p of track.samples){xmin=Math.min(xmin,p.x);xmax=Math.max(xmax,p.x);zmin=Math.min(zmin,p.z);zmax=Math.max(zmax,p.z);}return {xmin,xmax,zmin,zmax,cx:(xmin+xmax)/2,cz:(zmin+zmax)/2,rx:(xmax-xmin)/2,rz:(zmax-zmin)/2};}
function heightField(track,spec,near,bounds){
 const b=spec.biome,h=track.width*.5,{cx,cz,rx,rz}=bounds;
 const noise=(x,z)=>Math.sin(x*.061+Math.sin(z*.072)*1.65)*Math.cos(z*.056)+.38*Math.cos(x*.127-z*.091)+.18*Math.sin(x*.27+z*.21);
 const ridge=(x,z)=>1.-Math.min(1,Math.abs(Math.sin(x*.041+z*.026+Math.sin(z*.067)*.72)));
 const pond=(x,z)=>{
  const X=(x-cx+8)/Math.max(9,rx*.48),Z=(z-cz-4)/Math.max(9,rz*.41),a=Math.atan2(Z,X);
  const lake=Math.hypot(X,Z)/(.96+.12*Math.sin(a*3+.8)+.07*Math.sin(a*7+1.7));
  const X2=(x-cx-rx*.43)/Math.max(7,rx*.22),Z2=(z-cz+rz*.42)/Math.max(7,rz*.18);
  return Math.min(lake,Math.hypot(X2,Z2));
 };
 return (x,z,q=near(x,z))=>{
  const n=noise(x,z),d=q.d,layer=ridge(x,z),radial=Math.hypot((x-cx)/(rx+20),(z-cz)/(rz+20));
  // Terrain is derived only from ground-bearing route branches. The upper
  // bridge is an engineered deck, not an artificial mountain through traffic.
  let target=q.y-.35;
  if(b==='alpine')target=q.y+Math.max(0,d-12)*(.40+.15*n)+n*3.8+layer*5.4;
  else if(b==='canyon')target=q.y+Math.max(0,d-19)*(.33+.13*n)+n*3.8+layer*5.1;
  else if(b==='vineyard'){
   const h=5.1+n*3.45+Math.sin(x*.028+z*.03)*3.5+layer*1.3;
   // Actual cultivated terraces, blended only beyond the graded lane.
   const step=Math.floor(h/1.9),frac=h/1.9-step;
   const terraced=(step+smooth(.32,.75,frac))*1.9;
   target=mix(h,terraced,.68)+.30*Math.sin(x*.47+z*.16)*Math.cos(z*.26);
  }
  else if(b==='autumn')target=3.5+n*4.9+Math.sin(x*.023-z*.03)*5.0+layer*2.7;
  else if(b==='rainforest')target=4.5+n*4.1+Math.max(0,d-20)*.13+layer*2.8;
  else if(b==='zen')target=1.25+n*1.5+layer*1.15;
  else if(b==='island')target=2.5+n*2.2+layer*2.45;
  else if(b==='neon'||b==='docks')target=.15;
  if(b==='island'||b==='docks'){
   const a=Math.atan2((z-cz)/(rz+20),(x-cx)/(rx+20)),coast=smooth(.93,1.25,radial/(1.+.065*Math.sin(a*5+.8)+.035*Math.sin(a*11)));
   target=mix(target,-4.0,coast);
  }
  if(['autumn','zen','rainforest','island'].includes(b)){
   const p=pond(x,z),basin=1-smooth(.66,1.13,p);target=mix(target,-1.95,basin);
  }
  const shoulder=q.y+clamp(q.lat,-h,h)*q.bank-.42;
  return mix(shoulder,target,smooth(h+1.7,h+16.8,d));
 };
}
export function terrainHeightSampler(terrain){
 const p=terrain.geometry.attributes.position,N=Math.round(Math.sqrt(p.count))-1,row=N+1,x0=p.getX(0),z0=p.getZ(0),dx=(p.getX(N)-x0)/N,dz=(p.getZ(p.count-1)-z0)/N;
 const sample=(x,z)=>{const u=clamp((x-x0)/dx,0,N-.00001),v=clamp((z-z0)/dz,0,N-.00001),i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,k=j*row+i,y0=p.getY(k),y1=p.getY(k+1),y2=p.getY(k+row),y3=p.getY(k+row+1);return f+g<=1?y0+(y1-y0)*f+(y2-y0)*g:y3+(y2-y3)*(1-f)+(y1-y3)*(1-g);};
 sample.within=(x,z,r=0)=>x-r>=x0&&x+r<=x0+N*dx&&z-r>=z0&&z+r<=z0+N*dz;return sample;
}
// Conservative terrain envelope for all levels of the road. Sampling the
// lower corridor's padded footprint before interpolation prevents a coarse
// ground triangle from rising through a lower deck near crossing approaches.
function roadEnvelope(track,radius){
 const cell=12,grid=new Map(),s=track.samples,outer=radius+4.5;
 for(let i=0;i<track.n;i++){const a=s[i],b=s[(i+1)%track.n],xmin=Math.min(a.x,b.x)-outer,xmax=Math.max(a.x,b.x)+outer,zmin=Math.min(a.z,b.z)-outer,zmax=Math.max(a.z,b.z)+outer;
  for(let x=Math.floor(xmin/cell);x<=Math.floor(xmax/cell);x++)for(let z=Math.floor(zmin/cell);z<=Math.floor(zmax/cell);z++){const key=x+','+z;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i);}
 }
 return (x,z)=>{let y=Infinity;for(const i of grid.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){const a=s[i],b=s[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1),px=a.x+t*dx,pz=a.z+t*dz,d=Math.hypot(x-px,z-pz);
  if(d>outer)continue;const lat=clamp((x-px)*a.nx+(z-pz)*a.nz,-track.width*.5,track.width*.5);
  // A slightly wider padded low envelope lowers the terrain at the crossing
  // without creating a ridge through the lower lane.
  y=Math.min(y,mix(a.y,b.y,t)+lat*mix(a.bank,b.bank,t)-.57+Math.pow(Math.max(0,d-radius),1.5)*1.2);
 }return y;};
}
// A nearest-road height changes abruptly across the watershed between two
// switchbacks. Relax only dry backcountry. Protect every vertex used by the
// shoulder sampler (including the full diagonal of the terrain grid).
function softenRidges(p,weights,N){
 const row=N+1,heights=new Float32Array(weights.length);
 for(let pass=0;pass<5;pass++){
  for(let i=0;i<heights.length;i++)heights[i]=p[i*3+1];
  for(let z=1;z<N;z++)for(let x=1;x<N;x++){
   const i=z*row+x;
   if(!weights[i])continue;
   const cardinal=heights[i-1]+heights[i+1]+heights[i-row]+heights[i+row];
   const diagonal=heights[i-row-1]+heights[i-row+1]+heights[i+row-1]+heights[i+row+1];
   p[i*3+1]=mix(heights[i],(2*cardinal+diagonal)/12,weights[i]*.78);
  }
 }
}
function terrainMesh(group,track,spec,near,hf,bounds,tex){
 const c=colors[spec.biome]||colors.island,margin=spec.biome==='alpine'||spec.biome==='canyon'?65:42;
 // Keep a known regular 132-grid for the existing physics/groundcover probes.
 const w=bounds.xmax-bounds.xmin+2*margin,d=bounds.zmax-bounds.zmin+2*margin,N=132,b=spec.biome;
 const envelope=roadEnvelope(track,track.width*.5+Math.hypot(w/N,d/N)+.55);
 const ridgeBlend=(b==='canyon'||b==='alpine')?[]:null;
 const protectedRadius=track.width*.5+2+Math.hypot(w/N,d/N);
 const p=[],col=[],uv=[],facies=[],idx=[],a=new T.Color(c.grass),rock=new T.Color(c.rock),sand=new T.Color(c.sand),roadside=new T.Color(c.roadside),tint=new T.Color(),deep=new T.Color();
 const field=(x,z)=>.5+.5*Math.sin(x*.083+Math.sin(z*.13)*1.83)*Math.cos(z*.111-x*.047);
 for(let z=0;z<=N;z++)for(let x=0;x<=N;x++){
  const X=bounds.cx+(x/N-.5)*w,Z=bounds.cz+(z/N-.5)*d,q=near(X,Z),Y=Math.min(hf(X,Z,q),envelope(X,Z));
  p.push(X,Y,Z);uv.push(X*.32,Z*.32);
  if(ridgeBlend)ridgeBlend.push(smooth(protectedRadius,protectedRadius+5,q.d));
  const wave=field(X,Z),fine=.5+.5*Math.sin(X*.38+Math.sin(Z*.21))*Math.cos(Z*.31),slope=Math.abs(hf(X+1,Z)-Y)+Math.abs(hf(X,Z+1)-Y);
  const nearRoad=1-smooth(track.width*.5+1.9,track.width*.5+7.4,q.d),beach=waterBiomes.has(b)?1-smooth(-.27,1.6,Y):0;
  let stone=smooth(.27,1.65,slope)*.83,sandMask=nearRoad*.70+beach*.85;
  let forest=.35+.65*wave;
  if(b==='autumn'){
   // Broad amber leaf litter, mossy deep greens and exposed crag strips split
   // the ground into real forest zones rather than one yellow-green carpet.
   stone=Math.max(stone,Math.pow(1-wave,3)*.38);
   deep.setHex(0x657b39).lerp(new T.Color(0xc39142),smooth(.30,.70,wave));
   tint.copy(deep).lerp(new T.Color(0x9f5d2c),smooth(.60,.94,fine)*(.2+.47*wave));
  }else if(b==='rainforest'){tint.copy(a).lerp(new T.Color(0x3f663b),wave*.55);forest=.60+.4*wave;stone=Math.max(stone,smooth(.68,.91,wave)*.35);}
  else if(b==='vineyard'){
   const fields=.5+.5*Math.sin(X*.094+Z*.037+Math.sin(Z*.13)*.47)*Math.cos(Z*.118-X*.021);
   deep.setHex(0x437d24).lerp(new T.Color(0xaac447),smooth(.30,.69,fields));
   tint.copy(deep).lerp(new T.Color(0x8c683c),smooth(.75,.95,fields)*.62);
   sandMask=Math.max(sandMask,.52*smooth(.65,.88,fields));forest=fields;
  }else if(b==='alpine'){tint.copy(a).lerp(new T.Color(0xdbe7ed),wave*.45);stone=Math.max(stone,smooth(.23,1.45,slope)*.89);sandMask=Math.max(sandMask,.14*wave);}
  else if(b==='canyon'){tint.copy(sand).lerp(new T.Color(0xc88b5f),wave*.70).lerp(new T.Color(0x9b5338),smooth(.7,.92,fine)*.44);sandMask=Math.max(.42,sandMask);stone=Math.max(stone,slope*.31);}
  else if(b==='neon'||b==='docks'){tint.copy(a).lerp(rock,wave*.25);stone=1;sandMask=nearRoad*.18;}
  else if(b==='zen'){tint.copy(a).lerp(new T.Color(0xabc47d),wave*.50);sandMask=Math.max(sandMask,Math.pow(wave,6)*.25);}
  else{tint.copy(a).lerp(new T.Color(0xa4b452),wave*.45);sandMask=Math.max(sandMask,beach);}
  tint.lerp(rock,clamp(stone*.74,0,.87)).lerp(sand,clamp(sandMask*.68,0,.9)).lerp(roadside,nearRoad*.67);tint.multiplyScalar(.82+.19*fine+.15*wave);
  col.push(tint.r,tint.g,tint.b);facies.push(clamp(stone,0,1),clamp(sandMask,0,1),forest);
  if(x<N&&z<N){let i=z*(N+1)+x;idx.push(i,i+N+1,i+1,i+1,i+N+1,i+N+2);}
 }
 if(ridgeBlend)softenRidges(p,ridgeBlend,N);
 // Apply the guarded signed offline residual to the final actual terrain.
 applyCircuitTerrainErosion(p,spec.id);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setAttribute('dmTerrainFacies',new T.Float32BufferAttribute(facies,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
 const m=material(0xffffff,{name:'Layered terrain vertex color '+b,vertexColors:true,roughness:.93});
 m.userData.weatherSurface='earth';
 // Sample the existing scanned turf, sandstone and shore material at distinct
 // frequencies. Triplanar mineral relief, slope-aware facies, and native
 // derivative detail give convincing terrain at close chase-camera distance.
 if(tex?.grass&&tex?.rock&&tex?.sand){
  m.map=tex.biomeBase||tex.grass;
  const baked=reliefAvailable(tex);
  m.onBeforeCompile=sh=>{
   sh.uniforms.dmGroundGrass={value:tex.biomeBase||tex.grass};sh.uniforms.dmGroundRock={value:tex.rock};sh.uniforms.dmGroundSand={value:tex.biomeAccent||tex.sand};
   sh.vertexShader='attribute vec3 dmTerrainFacies; varying vec3 dmGroundWorld,dmGroundFacies;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   dmGroundWorld=(modelMatrix*vec4(position,1.)).xyz;dmGroundFacies=dmTerrainFacies;`);
   if(baked)bindRelief(sh,tex,{biome:true});
   sh.fragmentShader='varying vec3 dmGroundWorld,dmGroundFacies; uniform sampler2D dmGroundGrass,dmGroundRock,dmGroundSand;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   vec3 wp=dmGroundWorld;
   vec3 gn=normalize(cross(dFdx(wp),dFdy(wp)));if(gn.y<0.)gn=-gn;
   vec3 rw=pow(abs(gn),vec3(4.));rw/=max(.001,rw.x+rw.y+rw.z);
   vec3 rock=texture2D(dmGroundRock,wp.zy*.43).rgb*rw.x+texture2D(dmGroundRock,wp.xz*.43).rgb*rw.y+texture2D(dmGroundRock,wp.xy*.43).rgb*rw.z;
   vec2 uv=wp.xz*.49+vec2(.06*sin(wp.z*.37),.08*cos(wp.x*.29));
   vec3 grass=texture2D(dmGroundGrass,uv).rgb;
   vec3 sand=texture2D(dmGroundSand,mat2(.94,.34,-.34,.94)*wp.xz*.41+vec2(.12,.28)).rgb;
   float gL=dot(grass,vec3(.21,.72,.07)),rL=dot(rock,vec3(.21,.72,.07)),sL=dot(sand,vec3(.21,.72,.07));
   float rWeight=clamp(max(dmGroundFacies.x,.82*(1.-smoothstep(.54,.89,gn.y))),0.,1.);
   float sWeight=clamp(dmGroundFacies.y*(1.-rWeight*.75),0.,1.);
   float dmPatch=.5+.5*sin(wp.x*.37+sin(wp.z*.31)*1.5)*cos(wp.z*.42-wp.x*.11);
   ${b==='vineyard'?`vec2 parcelCell=floor(wp.xz/30.);
   float parcel=.12+mod(parcelCell.x*7.+parcelCell.y*13.,5.)*.13;
   vec2 local=wp.xz-(parcelCell+.5)*30.;
   vec2 rowNormal=vec2(cos(parcel),-sin(parcel)),rowTangent=vec2(sin(parcel),cos(parcel));
   float alongRow=dot(local,rowTangent);
   float phase=mod(parcelCell.x*3.+parcelCell.y*5.,7.)*.71;
   float crossRow=dot(local,rowNormal)-.85*sin(alongRow*.12+phase);
   float wheat=1.-step(2.,mod(parcelCell.x*23.+parcelCell.y*19.,7.));
   float spacing=mix(3.2,3.1,wheat);
   float row=(crossRow+12.8)*3.14159265/spacing;
   float furrow=1.-smoothstep(.24,.48+min(.12,fwidth(row)*.12),abs(sin(row)));
   float headland=(1.-smoothstep(11.8,13.1,abs(crossRow)))*(1.-smoothstep(11.9,13.1,abs(alongRow)))*(1.-smoothstep(12.8,14.2,max(abs(local.x),abs(local.y))));
   float fieldPatch=headland*smoothstep(.56,.86,gn.y);
   sWeight=max(sWeight,furrow*.70*fieldPatch);`:b==='autumn'||b==='rainforest'?`sWeight=max(sWeight,smoothstep(.37,.79,dmPatch)*.52);`:''}
   vec3 scanned=mix(mix(grass,rock,rWeight),sand,sWeight);
   float dmGroundLuma=dot(scanned,vec3(.21,.72,.07));
   ${baked?`// Offline-derived packed normal/noise/roughness, blended by the
   // exact same facies weights as the underlying real color scans.
   vec3 dmGroundRockAxis=dmReliefAxis(rw);
   vec4 dmGroundRockPack=texture2D(dmReliefRock,dmReliefUV(wp,dmGroundRockAxis,.43));
   vec4 dmGroundBasePack=texture2D(dmReliefBase,uv);
   vec2 dmGroundSandUV=mat2(.94,.34,-.34,.94)*wp.xz*.41+vec2(.12,.28);
   vec4 dmGroundSandPack=texture2D(dmReliefAccent,dmGroundSandUV);
   float dmGroundNoise=texture2D(dmReliefBase,mat2(.81,-.58,.58,.81)*wp.xz*.037+vec2(.13,.61)).b;
   vec3 dmRockN=dmReliefWorld(dmGroundRockPack.rg,dmGroundRockAxis)*smoothstep(.34,.72,max(rw.x,max(rw.y,rw.z)));
   vec2 dmSandN=mat2(.94,-.34,.34,.94)*(dmGroundSandPack.rg*2.-1.);
   vec3 dmGroundBakedNormal=mix(mix(dmReliefWorld(dmGroundBasePack.rg,vec3(0.,1.,0.)),dmRockN,rWeight),vec3(dmSandN.x,0.,dmSandN.y),sWeight);
   vec4 dmGroundBakedFacies=mix(mix(dmGroundBasePack,dmGroundRockPack,rWeight),dmGroundSandPack,sWeight);
   `:''}
   float dmBeds=.5+.5*sin(wp.y*3.7+wp.x*.18-wp.z*.07+sin(wp.x*.15+wp.z*.14)*1.6);
   float groundMacro=${baked?'dmGroundNoise':'.5+.5*sin(wp.x*.081+sin(wp.z*.11))*cos(wp.z*.07-wp.x*.045)'};
   vec3 scanColor=scanned/max(.075,dmGroundLuma);
   float grain=clamp(.21+dmGroundLuma*2.10,.33,1.34);
   diffuseColor.rgb*=mix(vec3(1.),clamp(scanColor,.48,1.58),.40)*grain*(.70+groundMacro*.30+dmPatch*.08)*mix(1.,.72+dmBeds*.36,rWeight);
   ${b==='vineyard'?`diffuseColor.rgb*=1.-fieldPatch*furrow*.28;`:''}
   ${b==='canyon'?`// Iron-rich beds and lighter windblown sand share the existing scans.
   float dmCliff=smoothstep(.08,.48,1.-gn.y);
   float dmStrata=wp.y*.83+sin(wp.x*.075+wp.z*.056)*.46+groundMacro*.53;
   float dmRust=smoothstep(.42,.66,fract(dmStrata*.45))*.24+.56;
   vec3 dmOchre=mix(vec3(.95,.60,.42),vec3(1.08,.91,.81),dmBeds*dmRust);
   diffuseColor.rgb*=mix(vec3(1.03,1.04,1.11),dmOchre,clamp(.19+dmCliff+groundMacro*.19,0.,1.));
   `:b==='island'||b==='zen'||b==='rainforest'||b==='autumn'?`// Damp waterline and a drier, uneven upper bank.
   float dmDry=smoothstep(-.38,.46,wp.y+.26*(groundMacro-.5));
   diffuseColor.rgb*=mix(vec3(.53,.62,.66),vec3(1.),dmDry);
   `:b==='neon'||b==='docks'?`vec2 dmSeam=abs(fract(wp.xz/4.+.5)-.5);
   vec2 dmWidth=max(fwidth(wp.xz/4.),vec2(.001));
   float dmJoint=1.-smoothstep(.0,1.,min(dmSeam.x/dmWidth.x,dmSeam.y/dmWidth.y));
   diffuseColor.rgb*=1.-dmJoint*.27*(1.-smoothstep(.012,.09,max(dmWidth.x,dmWidth.y)));`:''}
   ${baked?'diffuseColor.rgb*=.90+.20*dmGroundBakedFacies.b;':''}
   #else
   float dmGroundLuma=.4;
   #endif`);
   if(baked)sh.fragmentShader=sh.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(mix(roughnessFactor,dmGroundBakedFacies.a,.65),.32,.99);`);
   sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 dmGroundDx=dFdx(-vViewPosition),dmGroundDy=dFdy(-vViewPosition);
   vec3 dmGroundR1=cross(dmGroundDy,normal),dmGroundR2=cross(normal,dmGroundDx);
   float dmGroundDet=dot(dmGroundDx,dmGroundR1);
   vec3 dmGroundGradient=sign(dmGroundDet)*(dFdx(dmGroundLuma)*dmGroundR1+dFdy(dmGroundLuma)*dmGroundR2);
   normal=normalize(max(abs(dmGroundDet),1e-8)*normal-dmGroundGradient*${baked?'.035':'.065'});
   ${baked?'normal=dmReliefApply(normal,dmGroundBakedNormal,mix(.53,.76,rWeight));':''}
   `);
  };m.customProgramCacheKey=()=> 'dm33-scanned-terrain-'+b+'-relief-v37-'+baked;
 }else if(tex?.grass)m.map=tex.grass;
 const mesh=new T.Mesh(g,m);mesh.name='Route-conforming '+b+' terrain';mesh.receiveShadow=true;group.add(mesh);return mesh;
}
function roadGeometry(track,lateral,offset=0,include=()=>true){
 const p=[],uv=[],idx=[],row=lateral.length,n=track.n;
 // No duplicated seam station except UVs are world-space continuous.
 for(let i=0;i<n;i++){const s=track.samples[i];for(const l of lateral){const x=s.x+l*s.nx,z=s.z+l*s.nz;p.push(x,s.y+l*s.bank+offset,z);uv.push(x*.42,z*.42);}}
 for(let i=0;i<n;i++)for(let k=0;k<row-1;k++){let a=i*row+k,b=((i+1)%n)*row+k;idx.push(a,b,a+1,a+1,b,b+1);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 // Lateral normal chosen to face the left of travel; guarantee the mesh upward.
 if(idx.length&&g.attributes.normal.getY(idx[0])<0){for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];g.setIndex(idx);g.computeVertexNormals();}
 // In a custom near-U-turn the inner offset may reverse locally. Preserve
 // every road triangle as a top-facing surface instead of losing it to
 // back-face culling. The outer outline is trimmed separately.
 if(customEdgeTrack(track)){
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
   const ny=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
   if(ny<0)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
  }
  g.setIndex(idx);g.computeVertexNormals();
 }
 // Split only indices after normals are derived from the full contiguous
 // road. Both branch meshes retain identical positions, UVs and normals.
 const filtered=[],trianglesPerSegment=(row-1)*6;
 for(let i=0;i<n;i++)if(include(i+.5))for(let k=i*trianglesPerSegment;k<(i+1)*trianglesPerSegment;k++)filtered.push(idx[k]);
 g.setIndex(filtered);
 g.computeBoundingSphere();return g;
}
// Broad-phase over *every* station, including near-by hairpins and approaches.
// A 25m station exclusion is invalid for folded custom tracks, whose two
// branches can be separated by just a few metres of route length.
function roadCorridor(track){
 const cell=12,h=track.width*.5,pad=h+5,grid=new Map(),samples=track.samples,n=track.n;
 for(let j=0;j<n;j++){
  const a=samples[j],b=samples[(j+1)%n];
  for(let x=Math.floor((Math.min(a.x,b.x)-pad)/cell);x<=Math.floor((Math.max(a.x,b.x)+pad)/cell);x++)for(let z=Math.floor((Math.min(a.z,b.z)-pad)/cell);z<=Math.floor((Math.max(a.z,b.z)+pad)/cell);z++){
   const k=x+','+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(j);
  }
 }
 return (x,z,radius=0,visit)=>{
  for(const j of grid.get(Math.floor(x/cell)+','+Math.floor(z/cell))||[]){
   const a=samples[j],b=samples[(j+1)%n],dx=b.x-a.x,dz=b.z-a.z,u=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1),rx=x-a.x-dx*u,rz=z-a.z-dz*u;
   if(Math.hypot(rx,rz)>h+radius)continue;
   const bank=mix(a.bank,b.bank,u),lat=clamp(rx*mix(a.nx,b.nx,u)+rz*mix(a.nz,b.nz,u),-h,h);
   if(visit(mix(a.y,b.y,u)+lat*bank,j+u,Math.abs(bank)))return true;
  }
  return false;
 };
}
// Detect visual structural geometry at car height over a neighbouring custom
// road. Probe the interior (not exact shared vertices) of each triangle.
// Using the actual ribbon polygons avoids sacrificing the rest of the bridge.
function foreignRoadIntrusion(track,vertices,progress,{aboveOnly=false}={}){
 if(!customEdgeTrack(track))return false;
 const [a,b,c]=vertices;
 return [[1/3,1/3,1/3],[.80,.10,.10],[.10,.80,.10],[.10,.10,.80],[.48,.48,.04],[.48,.04,.48],[.04,.48,.48]].some(w=>{
  const x=a[0]*w[0]+b[0]*w[1]+c[0]*w[2],y=a[1]*w[0]+b[1]*w[1]+c[1]*w[2],z=a[2]*w[0]+b[2]*w[1]+c[2]*w[2];
  return roadCoversPoint(track,x,y-(aboveOnly?1.35:0),z,progress,{heightTolerance:aboveOnly?1.30:2.7});
 });
}
function createRoad(group,track,spec,scan,probe,landTextures,hf,groundNear){
 const h=track.width/2,spans=track.bridgeSpans||track.crossings||[],corridor=roadCorridor(track);
 const layer=(span=null)=>{
 const m=material(0xffffff,{name:'Scanned asphalt '+spec.name,...scan});
 const include=span?i=>i>=span.start&&i<=span.end:i=>!inElevatedSpan(track,i);
 const road=new T.Mesh(roadGeometry(track,[-h,-h/2,0,h/2,h],0,include),m);road.name=span?'Elevated crossing road deck':'Complete drivable closed course';road.receiveShadow=true;road.castShadow=!!span;
 if(span){road.userData.dmBridgeSpan=span;road.userData.elevatedRoadDeck=true;}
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
  tuneRoadSurface(road,track,{field:probe?.field,detail:probe?.detail,wear:probe?.wear});
  m.userData.roadMap=scan?.map;
  installDirtSurfaceShader(m,road,track,landTextures,scan);
 }
 group.add(road);return road;
 };
 const road=layer();
 for(const span of spans)layer(span);
 // The bridge deck has real slab thickness, side caps and longitudinal
 // steel girders. Pillars may stand only clear of every ground-bearing
 // driving corridor; no geometry fills or occludes the lower branch.
 if(spans.length)createBridgeStructure(group,track,spans,hf,groundNear,landTextures,corridor);

 // Smooth verge ribbon, tucked under the roadway so no rectangular floating slab.
 for(const side of [-1,1]){
  const lateral=side<0?[-h-1.75,-h-.95,-h-.12,-h]:[h,h+.12,h+.95,h+1.75];
  const mm=material(colors[spec.biome]?.roadside||0x94835e,{map:landTextures?.rock||null,roughness:.93,side:T.DoubleSide});
  mm.userData.weatherSurface='trackside';
  const vg=roadGeometry(track,lateral,-.065),a=vg.attributes.position,n=track.n;
  // A bridge approach can flank/cross a lower road beyond its centreline
  // intersection. Never drape the verge down into that lower carriageway.
  // Test the complete shoulder strip at endpoints + midpoint, inflated by
  // half a sample length to cover every triangle, not just sampled points.
  const raisedSegments=Uint8Array.from({length:n},(_,i)=>inElevatedSpan(track,i+.5)?1:0),raisedVertices=new Uint8Array(n),skirtClear=new Uint8Array(n);
  const localGap=(i,j)=>{const d=Math.abs(i-j)%n;return Math.min(d,n-d)*track.length/n;};
  for(let i=0;i<n;i++){
   const k=(i+1)%n,p=track.samples[i],q=track.samples[k],step=Math.hypot(q.x-p.x,q.z-p.z);
   let overlapsLower=false,overlapsForeign=false;
   for(let j=0;j<4;j++)for(const t of [0,.5,1]){
    const x=mix(a.getX(i*4+j),a.getX(k*4+j),t),z=mix(a.getZ(i*4+j),a.getZ(k*4+j),t),y=mix(a.getY(i*4+j),a.getY(k*4+j),t);
    const r=.65+step*.26;
    corridor(x,z,r,(roadY,station,bank)=>{
     // A local segment of the same road cannot be its own underpass.
     if(localGap(i+t,station)<4)return false;
     if(roadY+1.15<y){overlapsLower=true;overlapsForeign=true;}
     else if(j===(side<0?0:3)&&roadY<=y+.55&&localGap(i+t,station)>track.width+2)overlapsForeign=true;
     return false;
    });
   }
   if(overlapsLower)raisedSegments[i]=1;
   if(raisedSegments[i])raisedVertices[i]=raisedVertices[k]=1;
   skirtClear[i]=!raisedSegments[i]&&!overlapsForeign&&exposedCircuitEdge(track,i+.5,side);
  }
  for(let i=0;i<n;i++)for(let j=0;j<lateral.length;j++){
   const f=smooth(h,h+1.75,Math.abs(lateral[j])),x=a.getX(i*4+j),z=a.getZ(i*4+j);
   a.setY(i*4+j,raisedVertices[i]?a.getY(i*4+j)-.04*f:mix(a.getY(i*4+j),hf(x,z)-.15,f));
  }
  a.needsUpdate=true;vg.computeVertexNormals();vg.computeBoundingSphere();
  const verge=new T.Mesh(vg,mm);verge.receiveShadow=true;verge.name='Continuous graded road shoulder';group.add(verge);
  {
   // Elevated shoulder is part of the cutaway-tagged deck, not ground.
   // At a tight same-level corner retain only the exposed triangle outline.
   const baseIdx=vg.index.array.slice(),bi=[],gi=[];
   for(let i=0;i<n;i++){
    const dst=raisedSegments[i]?bi:gi;
    for(let k=i*18;k<(i+1)*18;k+=3){
     const verts=[baseIdx[k],baseIdx[k+1],baseIdx[k+2]];
     if(foreignRoadIntrusion(track,verts.map(v=>[a.getX(v),a.getY(v),a.getZ(v)]),i+.5))continue;
     dst.push(...verts);
    }
   }
   vg.setIndex(gi);
   if(bi.length){
    const eg=vg.clone();eg.setIndex(bi);
    const em=mm.clone();em.name='Cast grey slab upper shoulder';const elevated=new T.Mesh(eg,em);elevated.name='Elevated crossing shoulder';elevated.receiveShadow=true;elevated.castShadow=true;elevated.userData.elevatedRoadDeck=true;group.add(elevated);
   }
  }
  // Closed dirt retaining surface to cover interpolation error in the terrain grid.
  const vp=[],vi=[],vu=[];
  for(let i=0;i<track.n;i++){
   const s=track.samples[i],l=side*(h+1.65),x=s.x+l*s.nx,z=s.z+l*s.nz,y=hf(x,z);
   vp.push(x,y+.06,z,x,y-1.65,z);vu.push(i*.12,0,i*.12,1);
   const a=i*2,b=((i+1)%track.n)*2;if(skirtClear[i]&&!raisedVertices[i]&&!raisedVertices[(i+1)%track.n])vi.push(a,b,a+1,a+1,b,b+1);
  }
  const sk=new T.BufferGeometry();sk.setAttribute('position',new T.Float32BufferAttribute(vp,3));sk.setAttribute('uv',new T.Float32BufferAttribute(vu,2));sk.setIndex(vi);sk.computeVertexNormals();
  const skirt=new T.Mesh(sk,mm);skirt.name='Roadside embankment closure';skirt.receiveShadow=true;group.add(skirt);
 }
 return road;
}
function createBridgeStructure(group,track,spans,hf,groundNear,landTextures,corridor){
 const h=track.width*.5,deckMat=material(0x6e7981,{name:'Cast grey slab engineered concrete bridge',map:landTextures?.rock||null,roughness:.87,side:T.DoubleSide}),girderMat=material(0x46525a,{name:'Cast grey slab steel deck girders',metalness:.29,roughness:.62,side:T.DoubleSide});
 const deckRoot=new T.Group();deckRoot.name='Engineered elevated crossing decks';group.add(deckRoot);
 const piers=[],caps=[];
 function clearLower(x,z,top,radius){
  // Include the entire square cap (1.42m diagonal), kerbs and a
  // shoulder safety margin. Only ignore a lane when the *whole* cap
  // safely fits below it; arc distance is never a clearance exemption.
  return !corridor(x,z,radius+.65,(roadY,i,bank)=>roadY-bank*radius<=top+.15);
 }
 for(const span of spans){
  const from=Math.max(0,Math.ceil(span.start-.5)),to=Math.min(track.n-1,Math.floor(span.end-.5))+1,positions=[],uv=[],idx=[];
  const point=(i,l,dy)=>{const p=track.samples[i%track.n];return [p.x+p.nx*l,p.y+p.bank*l+dy,p.z+p.nz*l];};
  function quad(a,b,c,d,i){
   const k=positions.length/3;positions.push(...a,...b,...c,...d);for(const p of [a,b,c,d])uv.push(p[0]*.31,p[2]*.31+p[1]*.2);
   if(!foreignRoadIntrusion(track,[a,b,c],i+.5,{aboveOnly:true}))idx.push(k,k+1,k+2);
   if(!foreignRoadIntrusion(track,[a,c,d],i+.5,{aboveOnly:true}))idx.push(k,k+2,k+3);
  }
  const strips=customEdgeTrack(track)?Math.ceil(2*(h+1.68)):1;
  for(let i=from;i<to;i++){
   // One contiguous 48cm slab. Custom folded approaches receive fine
   // transverse sections; remove only the local obstructing fascia/slab.
   for(let k=0;k<strips;k++){const l=mix(-h-1.68,h+1.68,k/strips),r=mix(-h-1.68,h+1.68,(k+1)/strips);quad(point(i,l,-.51),point(i+1,l,-.51),point(i+1,r,-.51),point(i,r,-.51),i);}
   for(const side of [-1,1])quad(point(i,side*(h+1.68),-.08),point(i+1,side*(h+1.68),-.08),point(i+1,side*(h+1.68),-.51),point(i,side*(h+1.68),-.51),i);
  }
  for(const i of [from,to%track.n])for(let k=0;k<strips;k++){const l=mix(-h-1.68,h+1.68,k/strips),r=mix(-h-1.68,h+1.68,(k+1)/strips);quad(point(i,l,-.08),point(i,r,-.08),point(i,r,-.51),point(i,l,-.51),i);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  const deck=new T.Mesh(geo,deckMat);deck.name='Elevated bridge slab underside and fascias';deck.castShadow=true;deck.receiveShadow=true;deck.userData.dmBridgeSpan=span;deck.userData.elevatedRoadDeck=true;deckRoot.add(deck);
  // Two longitudinal girders run just below the concrete. They are continuous
  // lofts on the exact banked surface and remain within the deck projection.
  for(const side of [-1,1]){
   const pg=[],ig=[],u=[];
   for(let i=from;i<=to;i++){for(const [l,d] of [[side*h*.64-.18,-.51],[side*h*.64+.18,-.51],[side*h*.64+.18,-.89],[side*h*.64-.18,-.89]]){const v=point(i,l,d);pg.push(...v);u.push(v[0]*.4,v[2]*.4);}}
   for(let i=0;i<to-from;i++)for(let j=0;j<4;j++){
    const a=i*4+j,b=i*4+(j+1)%4,c=(i+1)*4+(j+1)%4,d=(i+1)*4+j,v=k=>pg.slice(k*3,k*3+3);
    if(!foreignRoadIntrusion(track,[v(a),v(b),v(c)],from+i+.5,{aboveOnly:true}))ig.push(a,b,c);
    if(!foreignRoadIntrusion(track,[v(a),v(c),v(d)],from+i+.5,{aboveOnly:true}))ig.push(a,c,d);
   }
   const gg=new T.BufferGeometry();gg.setAttribute('position',new T.Float32BufferAttribute(pg,3));gg.setAttribute('uv',new T.Float32BufferAttribute(u,2));gg.setIndex(ig);gg.computeVertexNormals();
   const joist=new T.Mesh(gg,girderMat);joist.name='Steel longitudinal bridge girder';joist.receiveShadow=true;joist.castShadow=true;joist.userData.dmBridgeSpan=span;joist.userData.elevatedRoadDeck=true;deckRoot.add(joist);
  }
  const spacing=track.length/track.n,steps=Math.max(5,Math.round(7.5/spacing));
  const supports=[from+1,Math.max(from+1,to-1)];for(let i=from+3;i<to-2;i+=steps)supports.push(i);
  for(const i of [...new Set(supports)]){const p=track.samples[i%track.n];
   for(const side of [-1,1]){const l=side*(h*.82),x=p.x+p.nx*l,z=p.z+p.nz*l,ground=hf(x,z),top=p.y+p.bank*l-.88;
    if(!clearLower(x,z,top,Math.SQRT2*.71)||top-ground<.12)continue;
    // Piers are narrow, rounded sectional columns with foundation plinths.
    piers.push({x,y:(ground+top)*.5,z,H:top-ground,yaw:Math.atan2(p.nx,p.nz)});caps.push({x,y:top-.08,z,H:.26,yaw:Math.atan2(p.nx,p.nz)});
   }
  }
 }
 const dummy=new T.Object3D();
 for(const [name,items,g,mat,S] of [['Concrete bridge piers',piers,new T.CylinderGeometry(.53,.69,1,9),deckMat,[.89,1,.89]],['Concrete pier capitals',caps,new T.BoxGeometry(1,1,1),deckMat,[1.42,1,1.42]]]){
  const o=new T.InstancedMesh(g,mat,items.length);o.name=name;o.receiveShadow=true;o.castShadow=true;
  items.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(0,p.yaw,0);dummy.scale.set(S[0],p.H,S[2]);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);});o.computeBoundingSphere();group.add(o);
 }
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
function foundationSite(ground,x,z,w,d){
 let low=Infinity,high=-Infinity;
 for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){
  const y=ground(x+u*w,z+v*d);
  low=Math.min(y,low);high=Math.max(y,high);
 }
 return {low,high};
}
function buildScenery(group,track,spec,near,groundFn,bb,tex,leafTex,options={}){
 const rng=random(spec.seed||123),b=spec.biome,palette=colors[b]||colors.island,B=batcher(group,options.crags,tex),{beam}=B;
 const reservations=[],treePoses=[],authored=!!(options.treesHigh&&options.treesFar&&options.treesDistant&&leafTex);
 function put(kind,key,pos,scale,col,rot=0,opts={}){
  if(/^(plaster|tower|container|pagodaPlaster|silo|mesaLayer|mountain|warehouse|villageAnnex|shelter|gardenPavilion)$/.test(key))reservations.push({x:pos[0],z:pos[2],r:Math.max(scale[0],scale[2])*.54});
  B.put(kind,key,pos,scale,col,rot,opts);
 }
 const {cx,cz,rx,rz}=bb,clear=(x,z,r=2)=>(groundFn.within?.(x,z,r)??true)&&near(x,z).d>track.width*.5+2.0+r;
 const ground=(x,z)=>groundFn(x,z);
 const plantClear=(x,z,r)=>clear(x,z,r)&&!reservations.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r*.52)&&!treePoses.some(p=>Math.hypot(x-p.x,z-p.z)<(p.s+r)*.31);
 const available=(x,z,r)=>clear(x,z,r)&&!reservations.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r);
 const pos=(u,v)=>[cx+u*(rx+20),cz+v*(rz+20)];
 const pick=a=>a[Math.floor(rng()*a.length)];
 const leaflet=leavesGeometries(),leafItems=[],palmItems=[],pineItems=[];
 const darkBark={roughness:.98,map:tex?.rock||null};
 const surfaceStone={map:tex?.rock||null,roughness:.94};
 const wood={roughness:.78,map:tex?.wood||tex?.sand||null,normalMap:tex?.woodNormal||null,roughnessMap:tex?.woodArm||null,normalScale:new T.Vector2(.48,.48)};
 const paint={roughness:.72,map:tex?.plaster||null};
 const masonry={roughness:.91,map:tex?.stone||tex?.rock||null};
 function tree(x,z,s,kind='deciduous'){
  const y=ground(x,z);if(y<-.2||!plantClear(x,z,s*.61))return;
  const shade=pick(palette.trees),angle=rng()*tau;treePoses.push({x,y,z,s:s*.83,yaw:angle,kind});
  if(authored)return;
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
  if(!clear(x,z,s*.78)||reservations.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+s*.63))return;
  const y=ground(x,z);if(y<-.55)return;
  // Expose the weathered shoulders of a boulder, not a tall standing slab.
  const low=Math.min(ground(x-s*.35,z),ground(x+s*.35,z),ground(x,z-s*.35),ground(x,z+s*.35));
  const rise=h*(b==='canyon'?.54:.71);
  const yaw=rng()*tau;
  if(treePoses.some(t=>(t.x-x)**2+(t.z-z)**2<(.51*s+.09*t.s)**2))return;
  put('rock','stone',[x,y+s*.09*rise-Math.min(.14*s,y-low),z],[s,s*rise,s*.76],col,[.06,yaw,.075],surfaceStone);
 }
 function chalet(x,z,s,roofColor=0x593f39,snow=false){
  if(!clear(x,z,s*2.9)||ground(x,z)<.2||reservations.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+s*2.6))return;
  const W=(3.8+rng()*.65)*s,D=(3.0+rng()*.65)*s,H=(2.4+rng()*.43)*s,facade=pick([0xeeb45e,0xde7250,0xf3e2a8,0x77bdab,0xe9c8b8,0x8ca9d4]);
  const site=foundationSite(ground,x,z,W,D);
  if(site.low<-.05||site.high-site.low>1.55*s)return;
  const y=site.high,base=site.low-.16;
  put('box','stone',[x,(base+y+.51*s)/2,z],[W+.12,y+.51*s-base,D+.12],0x938878,0,masonry);
  // Half-timber frames and shutters read as architectural detail, not a
  // single untextured rectangle under a roof.
  for(const side of [-1,1])for(let k of [-1,1]){
   put('box','wood',[x+k*W*.46,y+H*.49+.45*s,z+side*(D*.52)],[.12*s,H,.13*s],0x795539,0,wood);
   put('box','wood',[x,y+.60*s,z+side*(D*.52)],[W,.11*s,.13*s],0x795539,0,wood);
  }
  put('box','plaster',[x,y+H*.5+.5*s,z],[W,H,D],facade,0,paint);
  put('roof','slate',[x,y+H+.40*s,z],[W*1.19,3.4*s,D*1.2],roofColor,0,{...surfaceStone,map:tex?.roof||tex?.rock||null});
  if(snow)put('roof','snowcap',[x,y+H+.47*s,z],[W*1.15,3.44*s,D*1.16],0xe6f4ff,0,paint);
  put('box','stone',[x+W*.25,y+H+1.5*s,z+.2*s],[.48*s,1.5*s,.55*s],0x98918a,0,surfaceStone);
  for(let side of [-1,1])for(let i of [-1,1]){
   const xx=x+i*.97*s,zz=z+side*(D*.5+.04);put('box','wood',[xx,y+H*.59+s*.45,zz],[.96*s,.98*s,.10*s],0x5c4030,0,wood);
   put('box','window',[xx,y+H*.59+s*.45,zz+side*.071],[.74*s,.72*s,.08*s],0x8cb3c1,0,{roughness:.22,metalness:.08});
   put('box','wood',[xx,y+H*.59+s*.45,zz+side*.13],[.065*s,.74*s,.05*s],0xe5d9c3,0,wood);
   put('box','wood',[xx,y+H*.59+s*.45,zz+side*.14],[.74*s,.055*s,.05*s],0xe5d9c3,0,wood);
   for(const shutter of [-1,1]){put('box','shutter',[xx+shutter*.56*s,y+H*.59+s*.45,zz+side*.12],[.27*s,.92*s,.09*s],snow?0x497991:0x6e8850,0,wood);for(let q=-2;q<=2;q++)put('box','wood',[xx+shutter*.56*s,y+H*.59+s*.45+q*.145*s,zz+side*.18],[.26*s,.036*s,.04*s],0xa5b398,0,wood);}
   put('box','smallFlowerPlanter',[xx,y+H*.59+s*.02,zz+side*.28],[.85*s,.16*s,.32*s],0x915b48,0,wood);
  }
  put('box','wood',[x,y+.86*s,z+D*.51],[.82*s,1.65*s,.12*s],0x735139,0,wood);
  // Finish the return walls, both gables and the roof outline.
  for(const side of [-1,1]){
   const u=x+side*(W*.5+.045),peak=y+H+1.83*s;
   for(const depth of [-.21,.21]){
    const v=z+D*depth;
    put('box','wood',[u,y+H*.58+.44*s,v],[.13*s,1.13*s,1.04*s],0xf0d6a1,0,wood);
    put('box','window',[u+side*.085*s,y+H*.58+.44*s,v],[.064*s,.94*s,.86*s],0x517083,0,paint);
    put('box','wood',[u+side*.126*s,y+H*.58+.44*s,v],[.052*s,.97*s,.062*s],0xe4d6bc,0,wood);
    put('box','wood',[u+side*.09*s,y+H*.58-.12*s,v],[.37*s,.085*s,1.23*s],0x724a34,0,wood);
   }
   put('box','wood',[x+side*W*.575,y+H+.38*s,z],[.16*s,.19*s,D*1.23],0x543725,0,wood);
   const v=z+D*.60*side;
   for(const end of [-1,1])beam('wood',[x,peak,v],[x+end*W*.59,y+H+.42*s,v],.13*s,0xa5825e,wood);
   put('box','wood',[x,y+H+.90*s,v],[.56*s,.45*s,.09*s],0x423025,0,wood);
   for(let j=-1;j<=1;j++)put('box','wood',[x,y+H+(.91+j*.112)*s,v+side*.06*s],[.54*s,.046*s,.07*s],0xb08b62,0,wood);
  }
  put('box','wood',[x,y+H+1.85*s,z],[.16*s,.14*s,D*1.24],snow?0xf1f7ff:0x81533d,0,wood);
  put('box','stone',[x+W*.25,y+H+2.25*s,z+.2*s],[.66*s,.15*s,.68*s],0x534e4b,0,masonry);
  if(rng()<.68){
   const xx=x+W*.65,zz=z-D*.15,foot=foundationSite(ground,xx,zz,1.8*s,2.4*s);
   if(clear(xx,zz,s*1.95)&&foot.low>-.05&&foot.high-foot.low<s&&Math.abs(foot.high-y)<s*.75){
    const bottom=foot.low-.12,top=foot.high+1.7*s;
    put('box','villageAnnex',[xx,(top+bottom)*.5,zz],[1.8*s,top-bottom,2.4*s],facade,0,paint);
    put('roof','slate',[xx,top-.03*s,zz],[2.12*s,1.96*s,2.78*s],roofColor,0,{...surfaceStone,map:tex?.roof||tex?.rock||null});
   }
  }
  const step=ground(x,z+D*.68)-.12,top=y+.53*s;
  if(top>step)put('box','wood',[x,(top+step)/2,z+D*.68],[1.2*s,top-step,.62*s],0x9b7852,0,wood);
 }
 function lamp(x,z,h=4,col=0xffca72){
  if(!clear(x,z,.2))return;const y=ground(x,z);put('cylinder','metal',[x,y+h*.5,z],[.17,h,.17],0x53646b,0,{metalness:.45,roughness:.36});
  put('box','lamp',[x,y+h,z],[.54,.22,.54],col,0,{emissive:0xffc36d,emissiveIntensity:b==='neon'?1.2:.12,roughness:.4});
 }
 // Prioritize designed districts and motion immediately beside actual route.
 const landmarks=createCircuitLandmarks(group,track,spec,{near,ground:groundFn,landTextures:tex,mobile:options.mobile,reserved:reservations});
 reservations.push(...landmarks.reservations);
 const activity=createCircuitActivity(group,track,spec,{near,ground:groundFn,mobile:options.mobile,reserved:reservations,waterY:options.waterY??null,landTextures:tex});
 reservations.push(...activity.reservations);
 const scannedProps=createScannedPropKit(group,track,spec,{kit:options.scannedProps,near,ground:groundFn,reserved:reservations,mobile:options.mobile,waterY:options.waterY??null});
 reservations.push(...scannedProps.reservations);
 // Bespoke landmarks and repeated fine-scale props, all batched.
 if(b==='alpine'){
  for(let i=0;i<13;i++){const [x,z]=pos(rng()*.85-.4,rng()*.7-.3);chalet(x,z,.82+rng()*.52,0x507a89,true);}
  // Cluster low granite shoulders beneath the continuous snowy ridgeline.
  for(let i=0;i<16;i++){
   const a=i*tau/16,R=1.15+rng()*.12,[x,z]=pos(Math.cos(a)*R,Math.sin(a)*R),S=10+rng()*10;
   if(!available(x,z,S*.74))continue;
   put('rock','mountain',[x,ground(x,z)-S*.09,z],[S,S*.88,S*.88],0x8496a2,[.15,a,.15],surfaceStone);
  }
 }
 if(b==='neon'){
  const lights=[0x59dcff,0xff91dc,0x91a6ff,0xffcb7b,0x88e1e0,0xffe4b3];
  for(let x=cx-rx-13;x<cx+rx+14;x+=10)for(let z=cz-rz-13;z<cz+rz+14;z+=10){
   if(!clear(x,z,5)||reservations.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+5)||rng()<.22)continue;const y=ground(x,z),w=4.8+rng()*3,d=5+rng()*2.5,h=Math.min(7+rng()*24,4.3+Math.max(0,near(x,z).d-track.width*.5-8)*.75),H=pick([0x6389d5,0x429cab,0xc76b9a,0xdeac55,0x9982ce,0x5dbfa8,0xe08b70]);
   const basement=foundationSite(ground,x,z,w,d);
   if(basement.low<y-.055)put('box','towerTrim',[x,(y+basement.low)/2,z],[w+.20,y-basement.low+.12,d+.20],0x485265,0,{roughness:.63});
   put('box','tower',[x,y+h*.5,z],[w,h,d],H,0,{roughness:.65,metalness:.08,map:tex?.plaster||tex?.rock||null,emissive:0x1a2134,emissiveIntensity:.25});
   put('box','towerTrim',[x,y+h+.2,z],[w*1.05,.4,d*1.05],0x9aaac0,0,{roughness:.4,metalness:.36});
   put('box','tower',[x,y+h+.8,z],[w*.55,1.6,d*.5],H,0,paint);
   // Distinct crowns, horizontal floors, corner pilasters and rooftop
   // mechanical enclosures; dimensions follow the actual shell.
   const style=Math.floor(rng()*4),accent=pick([0xa0b9d0,0x69818e,0xd2bd91,0x688f93]);
   if(style===0||style===2){put('box','towerTrim',[x,y+h+.83,z],[w*.84,.52,d*.82],accent,0,{roughness:.45,metalness:.2});put('box','tower',[x-w*.19,y+h+1.35,z+d*.16],[w*.34,1.1,d*.35],H,0,{roughness:.72,map:tex?.plaster||null});}
   for(const xx of [-1,1])for(const zz of [-1,1])put('box','towerTrim',[x+xx*w*.48,y+h*.50,z+zz*d*.48],[.12,h,.12],accent,0,{roughness:.45,metalness:.22});
   for(let floor=3.0;floor<h-1;floor+=style===1?3.3:5.0)put('box','towerTrim',[x,y+floor,z],[w*1.018,.12,d*1.018],accent,0,{roughness:.48,metalness:.22});
   const lc=pick(lights);
   for(let j=3.14;j<h-.38;j+=1.65){for(let k=-1;k<=1;k++){const lit=rng()>.27,windowKey=lit?'officeWindow':'officeWindowDark',color=lit?(rng()>.64?0xffdfad:lc):pick([0x233a55,0x365069,0x405b79]),glass={emissive:lit?0xffffff:0x000000,emissiveIntensity:lit?.43:0,roughness:.28,metalness:.14};for(let sign of [-1,1]){put('box',windowKey,[x+k*w*.27,y+j,z+sign*(d*.5+.035)],[w*.19,.68,.075],color,0,glass);put('box',windowKey,[x+sign*(w*.5+.035),y+j,z+k*d*.27],[.075,.68,d*.18],color,0,glass);}}}
   for(const sign of [-1,1])put('box','neonLight',[x+sign*w*.46,y+h*.5,z+d*.51],[.075,h*.90,.08],lc,0,{emissive:0xffffff,emissiveIntensity:.85,roughness:.25});
   // Street-level lobby glazing, continuous transoms and a lit canopy.
   for(const sign of [-1,1]){
    const front=z+sign*(d*.5+.065);
    put('box','lobbyGlass',[x,y+1.18,front],[w*.87,2.22,.14],0x608aa6,0,{emissive:0xffffff,emissiveIntensity:.32,roughness:.25,metalness:.18});
    put('box','lobbyGlass',[x+sign*(w*.5+.06),y+1.22,z],[.14,2.26,d*.82],0x738ca6);
    for(let k=-2;k<=2;k++)put('box','towerTrim',[x+sign*(w*.5+.15),y+1.20,z+k*d*.20],[.10,2.42,.085],accent);
    put('box','towerTrim',[x+sign*(w*.5+.13),y+2.38,z],[.41,.19,d*.95],accent);
    for(let j=-3;j<=3;j++)put('box','towerTrim',[x+j*w*.14,y+1.16,front+sign*.09],[.065,2.34,.08],accent);
    put('box','towerTrim',[x,y+2.36,front+sign*.32],[w*.93,.16,.92],0x455872);
    put('box','neonLight',[x,y+2.34,front+sign*.794],[w*.9,.079,.044],lc);
    put('box','neonLight',[x+sign*w*.503,y+h-.55,z],[.09,.098,d*.93],lc);
    for(let j=-2;j<=2;j++)put('box','towerTrim',[x+j*w*.091,y+h+1.615,z+sign*d*.12],[w*.06,.073,d*.20],0x303d49);
   }
  }
  for(let i=0;i<track.n;i+=34){const p=track.samples[i],s=i%68===0?1:-1;lamp(p.x+p.nx*s*(track.width*.5+2.7),p.z+p.nz*s*(track.width*.5+2.7),4.8,0x9be0ff);}
 }
 if(b==='vineyard'){
  // The corridor planner owns the trellises and field parcels. A second
  // rectangular crop grid would run through them and through the farmyards.
  for(const [u,v] of [[-.45,-.28],[.36,.12],[-.1,.6],[.5,-.72]]){const [x,z]=pos(u,v);chalet(x,z,1.4,0x974f36);if(available(x+6,z,2.5)){const y=ground(x+6,z);put('cylinder','silo',[x+6,y+3,z],[2.7,6,2.7],0xb8b6a7,0,{metalness:.45,roughness:.48});put('cone','siloRoof',[x+6,y+6.7,z],[2.4,1.8,2.4],0x865d48,0,paint);}}
 }
 if(b==='canyon'){
  B.geo.butte=sandstoneGeometry();
  for(let i=0;i<29;i++){
   const a=i*tau/29,R=1.05+rng()*.22,[x,z]=pos(Math.cos(a)*R,Math.sin(a)*R);
   const size=9+rng()*15,height=size*(.59+rng()*.66);
   if(!available(x,z,size*.82))continue;
   put('butte','mesaLayer',[x,ground(x,z)-.05*height,z],[size,height,size*.85],
    pick([0xd48757,0xbd6445,0xbe744d,0xaf5940]),a+.31,surfaceStone);
  }
  for(let i=0;i<42;i++){let [x,z]=pos(rng()*2-1,rng()*2-1);if(!available(x,z,.85))continue;const y=ground(x,z),h=1.3+rng()*1.9;put('cylinder','cactus',[x,y+h*.5,z],[.32,h,.32],0x73964c,0,paint);put('ball','cactus',[x,y+h,z],[.33,.34,.33],0x84a34f,0,paint);for(let s of [-1,1]){beam('cactus',[x,y+h*.46,z],[x+s*.38,y+h*.70,z],.23,0x74954d,paint);put('cylinder','cactus',[x+s*.38,y+h*.78,z],[.22,h*.36,.22],0x74954d,0,paint);}}
 }
 if(b==='docks'){
  const shipping=[0xdd6839,0xe5b741,0x4484af,0x337f82,0x9da5a1];
  // Group containers on a quay grid. Each stack has metal corner posts,
  // corrugated sides and paired lock bars on its doors.
  for(let row=-8;row<=8;row++)for(let col=-7;col<=7;col++){
   if(rng()<.56)continue;
   const x=cx+col*12,z=cz+row*11,base=foundationSite(ground,x,z,6.25,2.7);
   if(!available(x,z,3.6)||base.low<-.08||base.high-base.low>.35)continue;
   const stacks=1+Math.floor(rng()*3),y=base.high;
   put('box','containerRib',[x,y-.20,z],[6.32,.41,2.78],0x535f62,0,{roughness:.70});
   for(let j=0;j<stacks;j++){
    const yy=y+(j+.5)*2.1,c=pick(shipping);
    put('box','container',[x,yy,z],[6.25,2.1,2.7],c,0,{metalness:.35,roughness:.59,map:tex?.metal||null,normalMap:tex?.metalNormal||null,roughnessMap:tex?.metalArm||null});
    for(const side of [-1,1]){
     for(let k=-6;k<=6;k++)put('box','containerRib',[x+k*.49,yy,z+side*1.37],[.088,1.97,.09],c);
     for(const dz of [-.95,-.31,.31,.95])put('box','containerRib',[x+side*3.17,yy,z+dz],[.085,1.78,.062],0xcbc8b8);
     for(const dy of [-1,1])put('box','containerRib',[x,yy+dy,z+side*1.37],[6.34,.088,.12],0x414d52);
    }
   }
  }
  for(const [u,v] of [[-.85,-.82],[.88,.67],[-.7,.84]]){const [x,z]=pos(u,v);if(!available(x,z,3)||!available(x+8,z,2)||foundationSite(ground,x,z,4,4).low<0)continue;const y=ground(x,z);for(let s of [-1,1]){beam('crane',[x+s*2,y,z-2],[x+s*1.4,y+12,z],.53,0xe5ac2f,{metalness:.22,roughness:.55});beam('crane',[x+s*2,y,z+2],[x+s*1.4,y+12,z],.53,0xe5ac2f);}beam('crane',[x-2,y+12,z],[x+9,y+12,z],.57,0xefbe3b);beam('crane',[x,y+12,z],[x+5,y+17,z],.35,0xe6a731);beam('wire',[x+5,y+17,z],[x+9,y+12,z],.13,0x454c50);beam('wire',[x+8,y+12,z],[x+8,y+6,z],.09,0x454c50);put('box','container',[x+8,y+5.7,z],[2.0,.5,1.1],0x5f6c73,0,paint);}
 }
 if(b==='zen'){
  for(const [u,v] of [[-.36,-.39],[.25,.42],[.55,-.22]]){
   const [x,z]=pos(u,v),pad=foundationSite(ground,x,z,5.1,5.1);
   if(!available(x,z,5)||pad.low<0||pad.high-pad.low>1.4)continue;
   const y=pad.high+.18;
   put('box','stone',[x,(y+pad.low)/2,z],[5.15,y-pad.low,5.15],0x9a9b8e,0,masonry);
   for(let j=0;j<4;j++){const w=6-j*1.13,yy=y+j*2.3;put('box','pagodaPlaster',[x,yy+1.1,z],[w*.72,2.2,w*.72],0xffdfba,0,paint);for(const dx of [-1,1])for(const dz of [-1,1])put('box','pagodaRed',[x+dx*w*.37,yy+1.1,z+dz*w*.37],[.28,2.2,.28],0xc1392e,0,wood);put('roof','pagodaRoof',[x,yy+2.04,z],[w,2.25,w],0x386b6a,Math.PI/2,{roughness:.40,metalness:.04});
    for(const side of [-1,1]){
     put('box','pagodaRed',[x,yy+1.97,z+side*w*.39],[w*.89,.15,.21],0x8d3021,0,wood);
     put('box','pagodaRoof',[x+side*w*.47,yy+2.07,z],[.32,.16,w*1.03],0x234648);
     put('box','pagodaRed',[x,yy+1.13,z+side*w*.364],[w*.49,1.09,.09],0xe7b672,0,wood);
     for(let k=-2;k<=2;k++)put('box','pagodaRed',[x+k*w*.1,yy+1.13,z+side*(w*.364+.06)],[.062,1.16,.065],0x672e25,0,wood);
    }
   }
   put('cone','pagodaRed',[x,y+10.5,z],[.8,2.2,.8],0xe6b24e,0,paint);
  }
  for(const [u,v] of [[-.82,.12],[.8,-.6],[.4,.7]]){const [x,z]=pos(u,v);if(!available(x,z,3.6)||foundationSite(ground,x,z,4.2,.8).low<0)continue;
   const y=Math.max(ground(x-2,z),ground(x+2,z));
   reservations.push({x,z,r:3.4});
   for(const s of [-1,1]){
    const base=ground(x+s*2,z)-.11;
    put('cylinder','pagodaRed',[x+s*2,(y+4+base)/2,z],[.47,y+4-base,.47],0xcb4332,0,wood);
    put('cylinder','stone',[x+s*2,base+.28,z],[.79,.56,.79],0x565957,0,masonry);
   }
   put('box','pagodaRed',[x,y+3.54,z],[5.5,.42,.47],0xd04436,0,wood);put('box','pagodaRoof',[x,y+4.15,z],[6,.38,.84],0x25434c,0,paint);for(let s of [-1,1])put('box','pagodaRoof',[x+s*2.65,y+4.31,z],[1.4,.34,.83],0x25434c,[0,0,s*.22],paint);}
 }
 if(b==='autumn'){
  for(let i=0;i<8;i++){const [x,z]=pos(rng()*1.6-.8,rng()*1.35-.66);chalet(x,z,1+rng()*.3,0x6b4434);}
  // Leaf drifts on the grassy shoulders, not alpha overlays on the road.

 }
 if(b==='island'||b==='rainforest'){
  for(let i=0;i<8;i++){const [x,z]=pos(rng()*1.55-.77,rng()*1.45-.72);chalet(x,z,.88+rng()*.35,b==='island'?0xe3904d:0x6e5840);}
  // The authored boardwalk districts already provide supported piers.
 }
 // Continuous scenic roadside detail. Short clusters leave visibility at
 // hairpins and bridges; no decorative structure intrudes on the racing line.
 decorateScenicLandscape({group,track,spec,near,ground,bb,rng,put,beam,pick,clear,surfaceStone,wood,paint,tex,reservations,chalet});
 // Tree groves come after buildings/landmarks so no cabin disappears inside
 // a tree. Broad clusters contain mature specimens, saplings and clearings.
 const vegetationPlan=planVegetationCorridor(track,spec,near,groundFn,{mobile:options.mobile,blocked:(x,z,r)=>reservations.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r)});
 for(const q of vegetationPlan.trees)tree(q.x,q.z,q.s,q.kind);
 const treeCount=b==='rainforest'?290:b==='autumn'?315:b==='alpine'?205:b==='zen'?185:b==='island'?168:b==='vineyard'?98:b==='canyon'?42:38;
 const cap=treePoses.length+Math.round(treeCount*(options.mobile?.32:.42));
 const patches=Array.from({length:16},(_,i)=>{const a=i*2.39996,r=.35+rng()*.76;return [cx+Math.cos(a)*(rx+18)*r,cz+Math.sin(a)*(rz+18)*r];});
 for(let i=0;i<cap*8&&treePoses.length<cap;i++){
  let x,z;
  if(i%4===0){const p=track.samples[Math.floor(rng()*track.n)],l=(rng()<.5?-1:1)*(track.width*.5+4.1+rng()*15);x=p.x+p.nx*l;z=p.z+p.nz*l;}
  else {const p=patches[Math.floor(rng()*patches.length)],a=rng()*tau,r=3+rng()*18;x=p[0]+Math.cos(a)*r;z=p[1]+Math.sin(a)*r;}
  const kind=b==='alpine'?'pine':b==='island'||b==='rainforest'&&rng()<.35?'palm':b==='autumn'&&rng()<.14?'pine':'deciduous';
  const sz=(b==='rainforest'?5+rng()*7:b==='alpine'?4+rng()*6:b==='island'?4.5+rng()*5:b==='canyon'?2.2+rng()*1.7:3.8+rng()*5.5)*(i%7===0?.63:1);
  // Authored specimens use their original branching skeleton and textured
  // leaves; fallback retains smaller procedural canopy groups.
  if(!authored&&treePoses.length>Math.round(cap*.62))break;
  tree(x,z,sz,kind);
 }
 if(b!=='neon'&&b!=='docks'&&b!=='vineyard')for(let i=0;i<(b==='canyon'?113:b==='alpine'?135:b==='autumn'?110:75);i++){const p=track.samples[Math.floor(rng()*track.n)],off=(rng()<.5?-1:1)*(track.width*.5+3.0+rng()*15);const x=p.x+p.nx*off,z=p.z+p.nz*off;rock(x,z,.65+rng()*(b==='canyon'?4.5:2.9),.7+rng()*.7);}
 // Never bury a tree trunk in one of the scattered hillside outcrops.
 if(b==='alpine'||b==='canyon'){
  vegetationPlan.midground=vegetationPlan.midground.filter(q=>!treePoses.some(t=>
   (t.x-q.x)**2+(t.z-q.z)**2<(.78*q.s+.09*t.s)**2));
  vegetationPlan.stats.midground=vegetationPlan.midground.length;
 }
 // Ground contact shade rings are built on actual terrain triangle elevations.
 createTreeContactShadows(group,track,near,ground,treePoses);
 const corridor=createRoadsideVegetation(group,track,spec,near,groundFn,vegetationPlan,{mobile:!!options.mobile,leafTex,landTextures:tex});
 const groundCoverCount=vegetationPlan.details.length;
  const batchCount=B.finish();
 // More detailed crowns use the existing licensed leaf atlas with coverage
 // preserving mipmaps. Geometry is instanced and bends subtly in wind.
 const foliageMaterials=[];
 const addCrowns=(name,geo,items,mat)=>{
  if(!items.length)return;mat.userData.weatherSurface='canopy';const inst=new T.InstancedMesh(geo,mat,items.length),o=new T.Object3D();inst.name=name;inst.castShadow=false;inst.receiveShadow=true;
  items.forEach(([p,s,a,c],i)=>{o.position.set(...p);o.scale.set(...s);o.rotation.set(0,a,0);o.updateMatrix();inst.setMatrixAt(i,o.matrix);inst.setColorAt(i,new T.Color(c));});inst.computeBoundingSphere();group.add(inst);foliageMaterials.push(mat);
 };
 const sway={value:0};const botanical=authored?buildBotanicalWorld(group,spec,treePoses,{...options,leafTex,barkTex:tex?.rock,time:sway}):null;const wind=(m,opts={})=>{if(m.map===leafTex){const old=m.onBeforeCompile;m.onBeforeCompile=s=>{old(s);s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec4 crownScan=texture2D(map,vMapUv);
 float crownLuma=dot(crownScan.rgb,vec3(.21,.72,.07));
 diffuseColor.rgb*=clamp(.65+crownLuma*.82,.58,1.22);
 diffuseColor.a*=crownScan.a;
 #endif`);};}m.customProgramCacheKey=()=> 'dm-procedural-circuit-canopy-'+(m.map===leafTex);return installVertexWind(m,{gain:.09,...opts});};
 addCrowns('Branch leaf sprays',leaflet,leafItems,wind(material(0xffffff,{map:leafTex||null,alphaTest:leafTex?.isTexture ? .29 : 0,side:T.DoubleSide,alphaToCoverage:true,roughness:.91})));
 addCrowns('Curved palm fronds',bakeWindWeights(palmsGeo(),(x,y,z)=>Math.min(1,Math.hypot(x,z))**2),palmItems,wind(material(0xffffff,{map:tex?.grass||null,side:T.DoubleSide,roughness:.78}),{gain:.12,weighted:true,cloth:true}));
 // Conifers: many individual boughs, frosted slope palette, not a single cone.
 const pine=bakeWindWeights(new T.ConeGeometry(.64,1,8,2),(x,y,z)=>Math.min(1,Math.hypot(x,z)*1.56));addCrowns('Layered alpine boughs',pine,pineItems,installVertexWind(material(0xffffff,{map:tex?.grass||null,roughness:.96}),{gain:.025,base:1,weighted:true}));
 if(b==='alpine')addCrowns('Snow on conifer boughs',pine,pineItems.filter((_,i)=>i%3===0).map(([p,s,a])=>[[p[0],p[1]+s[1]*.22,p[2]],[s[0]*.76,s[1]*.86,s[2]*.76],a,0xe4f0fa]),installVertexWind(material(0xffffff,{roughness:.89,map:tex?.rock||null}),{gain:.025,base:1,weighted:true}));
 return {update(t,camera){sway.value=t;botanical?.update(t,camera);corridor.update(t,camera);activity.update(t,camera);landmarks.update(t,camera);},setWeather(w){B.setWeather(w);activity.setWeather(w);},batchCount,treeCount:treePoses.length,groundCoverCount,botanical,corridor,landmarks,activity,scannedProps,vegetationPlan};
}
function createTreeContactShadows(group,track,near,ground,poses){
 if(!poses.length)return;const p=[],c=[],idx=[];
 for(const t of poses){const r=Math.max(.5,t.s*.54),k=p.length/3;p.push(t.x,ground(t.x,t.z)+.035,t.z);c.push(.075,.11,.075,.50);
  for(let j=0;j<12;j++){const a=j*tau/12,x=t.x+r*Math.cos(a),z=t.z+r*Math.sin(a),y=ground(x,z);p.push(x,y+.04,z);c.push(.15,.19,.14,0);idx.push(k,k+1+j,k+1+(j+1)%12);}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(c,4));geo.setIndex(idx);geo.computeVertexNormals();
 const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const mesh=new T.Mesh(geo,m);mesh.name='Botanical ground contact occlusion';group.add(mesh);
}
function decorateScenicLandscape({group,track,spec,near,ground,bb,rng,put,beam,pick,clear,surfaceStone,wood,paint,tex,reservations,chalet}){
 const b=spec.biome,h=track.width*.5,{cx,cz,rx,rz}=bb,n=track.n;
 const sAt=i=>track.samples[((Math.round(i)%n)+n)%n];
 const blocked=(x,z,r)=>reservations.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+r);
 const safe=(x,z,r)=>clear(x,z,r)&&!blocked(x,z,r)&&ground(x,z)>.05;
 const edge=(i,side,l)=>{const p=sAt(i),x=p.x+p.nx*l*side,z=p.z+p.nz*l*side;return {x,y:ground(x,z),z,p};};
 const line=(a,b,key,w,col,opt)=>beam(key,[a.x,a.y,a.z],[b.x,b.y,b.z],w,col,opt);
 // Long coherent roadside objects, not random square props. Rail fences are
 // real segmented posts/rails; an adjacent route always takes precedence.
 for(const [start,side] of [[70,-1],[185,1],[360,-1],[520,1],[690,-1],[845,1]]){
  const step=Math.max(3,Math.round(2.5/(track.length/n)));let prev=null;
  for(let i=start;i<start+Math.round(46/(track.length/n));i+=step){
   if(inElevatedSpan(track,i)){prev=null;continue;}
   const p=edge(i,side,h+3.1);
   if(p.y<.0||near(p.x,p.z).d<h+1.8||blocked(p.x,p.z,.9)){prev=null;continue;}
   const isMetal=b==='neon'||b==='docks',isStone=b==='canyon'||b==='zen',height=isStone?.62:1.04;
   if(isStone){put('rock','retainingStone',[p.x,p.y+.20,p.z],[.62,.47,.61],b==='canyon'?0xbd8d5e:0x7e8b78,p.p.nx, surfaceStone);}
   else{
    put('box',isMetal?'fenceMetal':'fenceTimber',[p.x,p.y+height*.48,p.z],[.14,height,.14],isMetal?0x6d8d9a:0x956a43,0,isMetal?{metalness:.56,roughness:.48}:wood);
    if(b==='alpine')put('box','snowcap',[p.x,p.y+height,p.z],[.20,.10,.20],0xe3f2f7,0,paint);
   }
   if(prev&&Math.hypot(p.x-prev.x,p.z-prev.z)<4.4&&Math.abs(p.y-prev.y)<1.25){
    for(const yy of isStone?[.26]:[.37,.80]){
     const a={...prev,y:prev.y+yy},z={...p,y:p.y+yy};
     line(a,z,isMetal?'fenceMetal':'fenceTimber',isStone?.37:.095,isStone?0x8e928a:isMetal?0x6e929f:0xa67b4e,isStone?surfaceStone:isMetal?{metalness:.48,roughness:.51}:wood);
    }
   }prev=p;
  }
 }
 function cabinCluster(u,v,count,scale,roof){
  let anchorX=cx+u*rx,anchorZ=cz+v*rz;
  for(let i=0;i<count*4;i++){const a=i*2.39996,r=2.5+i*.95,x=anchorX+Math.cos(a)*r,z=anchorZ+Math.sin(a)*r;if(safe(x,z,3.3*scale))chalet(x,z,scale*(.82+rng()*.26),roof,b==='alpine');}
 }
 if(b==='autumn'||b==='alpine'||b==='vineyard'){
  cabinCluster(-.56,.22,3,b==='alpine'?1.12:1.03,b==='alpine'?0x507486:b==='autumn'?0x9b533c:0xad623a);
  cabinCluster(.46,-.51,3,.95,0x744735);
  // Timber yards with staggered cut logs, stacked stones and benches near the
  // cottages; overhanging plank roofs and rustic split rail enclosures.
  for(let i=0;i<30;i++){const a=i*2.39996,R=.31+rng()*.65,x=cx+Math.cos(a)*rx*R,z=cz+Math.sin(a)*rz*R;if(!safe(x,z,1.3))continue;
   const base=foundationSite(ground,x,z,1.25,1.75);
   if(base.high-base.low>.20)continue;
   const y=(base.low+base.high)*.5-.04;reservations.push({x,z,r:1.1});
   for(let j=0;j<3;j++)for(let k=0;k<3-j;k++)put('cylinder','woodLog',[x+(k-(2-j)/2)*.38,y+.18+j*.32,z],[.38,1.68,.38],pick([0x88704e,0xa68a60,0xb89c72]),[Math.PI*.5,0,0],wood);
  }
 }
 if(b==='island'||b==='rainforest'||b==='zen'||b==='autumn'){
  // Irregular shoreline stones and reed belts follow the actual pond shore.
  // Water remains transparent/reflective; its banks now clearly read as a
  // developed miniature landscape rather than a smooth empty ellipse.
  let placed=0;
  for(let i=0;i<1200&&placed<120;i++){const x=cx+(rng()-.5)*rx*1.9,z=cz+(rng()-.5)*rz*1.8,y=ground(x,z);
   if(y<.05||y>1.25||!safe(x,z,1.1)||Math.min(ground(x+1.8,z),ground(x-1.8,z),ground(x,z-1.8),ground(x,z+1.8))>-.22)continue;
   const r=.28+rng()*.90;put('rock','shoreBoulder',[x,y+.16*r,z],[r,r*.62,r*.81],b==='island'?0xc5ac81:b==='autumn'?0x8c7b63:0x7f9990,rng()*tau,surfaceStone);
   if(i%2===0)for(let k=0;k<3;k++){const a=k*2.39996;put('cylinder','reed',[x+Math.cos(a)*.15,y+.38,z+Math.sin(a)*.15],[.055,.75,.055],pick([0x5f863d,0x9a9f59,0xc2b36f]),[.2,a,.15],paint);}
   placed++;
  }
 }
 if(b==='zen'){
  for(const [u,v] of [[-.65,-.37],[.38,.51],[.5,-.23]]){
   const x=cx+u*rx,z=cz+v*rz,site=foundationSite(ground,x,z,5.1,4.1);
   if(!safe(x,z,4.5)||site.low<0||site.high-site.low>1.25)continue;
   const y=site.high,top=y+.48;
   put('box','stone',[x,(top+site.low)/2,z],[5.1,top-site.low,4.1],0x888e7e,0,surfaceStone);
   for(const xx of [-1,1])for(const zz of [-1,1])put('box','pagodaRed',[x+xx*1.9,y+1.43,z+zz*1.4],[.23,2.42,.23],0xb44637,0,wood);
   put('roof','gardenPavilion',[x,y+2.62,z],[5.7,2.8,4.6],0x446c64,Math.PI*.5,{roughness:.45});
   for(const side of [-1,1]){
    put('box','pagodaRed',[x+side*1.9,y+2.49,z],[.26,.29,4.15],0xaa382b,0,wood);
    put('box','pagodaRoof',[x+side*2.24,y+2.66,z],[.18,.16,5.83],0x203e40,0,paint);
    put('box','pagodaRed',[x+side*1.9,y+1.24,z],[.14,.12,3.11],0xb73825,0,wood);
    for(let j=-3;j<=3;j++)put('box','pagodaRed',[x+side*1.9,y+.85,z+j*.37],[.07,.77,.07],0xa43528,0,wood);
   }
   for(let i=0;i<9;i++){const a=i*tau/9,xx=x+Math.cos(a)*3.3,zz=z+Math.sin(a)*3.0;if(safe(xx,zz,.7))put('rock','gardenStone',[xx,ground(xx,zz)+.15,zz],[.48,.28,.59],0x819585,a,surfaceStone);}
  }
  for(let i=0;i<70;i++){const x=cx+(rng()-.5)*rx*1.65,z=cz+(rng()-.5)*rz*1.65;if(!safe(x,z,.8))continue;const y=ground(x,z);put('rock','gardenStone',[x,y+.13,z],[.8,.25,.67],0xa9ae92,rng()*tau,surfaceStone);if(i%6===0){put('cylinder','stone',[x,y+.5,z],[.29,.80,.29],0x879981,0,surfaceStone);put('box','stone',[x,y+1.10,z],[.47,.40,.47],0xa8b3a2,0,surfaceStone);put('roof','slate',[x,y+1.28,z],[.74,.7,.74],0x627d71,0,surfaceStone);}}
 }
 if(b==='island'){
  // Small beach huts with vivid striped parasols and lounge furniture.
  for(let i=0;i<24;i++){const p=track.samples[Math.floor(rng()*n)],side=i%2?1:-1,off=h+5+rng()*14,x=p.x+p.nx*off*side,z=p.z+p.nz*off*side,y=ground(x,z);
   if(y<.02||y>1.35||!safe(x,z,1.9))continue;
   const pad=foundationSite(ground,x,z,2.1,2.1);
   if(pad.high-pad.low>.24||Math.min(ground(x-5,z),ground(x+5,z),ground(x,z-5),ground(x,z+5))>-.45)continue;
   reservations.push({x,z,r:1.9});
   const c=pick([0xf0bd42,0xe9664b,0x47b6c1,0xf9df92]);
   put('cylinder','wood',[x,y+1.15,z],[.11,2.3,.11],0xc39e70,0,wood);
   put('cone','resortCanopy',[x,y+2.4,z],[1.85,.62,1.85],c,0,{roughness:.54});
   put('box','wood',[x+.65,y+.27,z+.44],[.52,.13,1.25],0x997c53,.25,wood);
   for(const dx of [-.70,.65])for(const dz of [-.42,.42])put('box','wood',[x+dx,y+.08,z+dz+.29],[.41,.35,.11],0x81593c,dx<0?-.15:.25,wood);
   put('box','resortCushion',[x+.65,y+.37,z+.44],[.49,.12,1.19],c,.25,paint);
   put('box','wood',[x-.70,y+.28,z+.18],[.51,.13,1.21],0x997c53,-.15,wood);
  }
 }
 if(b==='docks'||b==='neon'){
  // Loading warehouses, low-rise buildings, service lanes and bollards give
  // the built-up maps legible districts, unlike uniformly tall generic towers.
  for(let i=0;i<38;i++){const [u,v]=[rng()*1.78-.89,rng()*1.72-.86],x=cx+u*rx,z=cz+v*rz;
   if(!safe(x,z,5.1))continue;
   const W=5+rng()*2.7,D=4+rng()*2.4,H=3.55+rng()*1.3,base=foundationSite(ground,x,z,W,D);
   if(base.low<-.16||base.high-base.low>1.1)continue;
   const y=base.high+.08,tint=b==='docks'?pick([0xa0acaf,0xcdc7af,0x769296]):pick([0x526982,0x735e79,0x486d74]);
   put('box','warehouse',[x,(base.low+y)/2,z],[W+.24,y-base.low,D+.24],0x565961,0,{roughness:.71});
   put('box','warehouse',[x,y+H*.5,z],[W,H,D],tint,0,{roughness:.65});
   put('roof','slate',[x,y+H,z],[W*1.08,2.4,D*1.1],b==='neon'?0x3c506b:0x5d7b83,0,{metalness:.25,roughness:.63});
   const edge=0x38444d,stripe=b==='neon'?0x61d2f5:0xe3a232;
   const trim=(u,v,w,a,c,d,col)=>put('box','warehouseDoorTrim',[x+u,y+v,z+w],[a,c,d],col,0,paint);
   trim(0,H+1.02,0,.23,.14,D*1.13,edge);
   for(const side of [-1,1]){
    trim(side*W*.525,H,0,.22,.23,D*1.12,edge);
    trim(0,H-.13,side*D*.51,W+.24,.23,.15,stripe);
    for(let k=-2;k<=2;k++){
     trim(side*W*.507,H*.50,k*D*.24,.14,H,.11,edge);
     trim(k*W*.189,H-.69,side*(D*.5+.052),W*.17,.61,.12,0x384c59);
     trim(k*W*.189,H-.69,side*(D*.5+.12),W*.15,.44,.044,0x84a7ac);
    }
   }
   for(let j=-1;j<=1;j++){
    const u=j*W*.31;
    put('box','warehouseDoor',[x+u,y+1.19,z+D*.5+.06],[W*.26,2.38,.13],edge,0,{metalness:.32,roughness:.45});
    for(let k=0;k<7;k++)trim(u,.22+.31*k,D*.5+.14,W*.235,.27,.06,0x63747b);
    trim(u,2.41,D*.5+.20,W*.29,.14,.41,stripe);
    for(const side of [-1,1])trim(u+side*W*.132,.44,D*.5+.27,.09,.86,.11,stripe);
   }
  }
  if(b==='docks'){
   // Trace the real breakwater. Stop rail runs at buildings, yards, bends
   // and shallow coves. Never span an inlet or a road with a rail.
   let previous=null;
   const steps=240;
   for(let i=0;i<=steps;i++){
    const a=tau*i/steps,dx=Math.cos(a)*(rx+20),dz=Math.sin(a)*(rz+20);
    let lo=.65,hi=1.52;
    for(let j=0;j<11;j++){
     const q=(lo+hi)*.5;
     if(ground(cx+dx*q,cz+dz*q)>.01)lo=q;else hi=q;
    }
    const x=cx+dx*lo,z=cz+dz*lo,y=ground(x,z);
    if(y>.08||!clear(x,z,.58)||blocked(x,z,.65)){previous=null;continue;}
    const p={x,y,z};
    if(previous){
     const len=Math.hypot(x-previous.x,z-previous.z);
     if(len<6.8&&safe((x+previous.x)/2,(z+previous.z)/2,.32)){
      for(const h of [.38,.86])line({...previous,y:previous.y+h},{...p,y:y+h},'fenceMetal',.073,0x667b83,{metalness:.34,roughness:.56});
     }
    }
    const bollard=i%4===0;
    put('cylinder','metal',[x,y+.34,z],[bollard?.43:.13,1.13,bollard?.43:.13],0x32424c,0,{metalness:.42,roughness:.54});
    put('cylinder','metal',[x,y+.85,z],[bollard?.57:.15,.14,bollard?.57:.15],bollard?0xeaa634:0xe8dbc9);
    previous=p;
   }
  }
 }
 // Walkways are built with their destination (depot, house or pier).
 // No free-standing path fragments across fields or water.
}
function makeWater(group,spec,bb,tex,track,hf,mobile=false,terrain=null,bakedWater=null){
 if(!waterBiomes.has(spec.biome))return {update(){},setWeather(){},source:'none'};
 const time={value:0},waterY=Math.min(-.45,...track.samples.map(p=>p.y-Math.abs(p.bank)*track.width*.5-.14));
 const ocean=spec.biome==='island'||spec.biome==='docks',W=ocean?430:bb.rx*1.65,D=ocean?430:bb.rz*1.65;
 const segments=ocean?(mobile?88:112):(mobile?48:64);
 const packed=terrain&&selectCircuitWaterBake(bakedWater,track,terrain,bb,waterY,mobile,W,D,segments);
 const bathy=packed?.bathy||bakeCircuitBathymetry(hf,waterY,bb);
 const m=createCircuitWaterMaterial(time,bathy,{biome:spec.biome,center:new T.Vector2(bb.cx,bb.cz),halfExtent:new T.Vector2(W*.5,D*.5)});
 const g=new T.PlaneGeometry(W,D,segments,segments);g.rotateX(-Math.PI/2);
 // Baked conservative displacement mask: no crest enters any driving deck
 // or shoulder, even when the lower crossing is very close to sea level.
 const p=g.attributes.position,mask=new Float32Array(p.count*3);let near,guard;
 if(!packed){near=locator(track);guard=track.width*.5+2.75+Math.hypot(W/segments,D/segments);}
 for(let i=0;i<p.count;i++){
  let safety;
  if(packed)safety=packed.mask[i];
  else{const x=p.getX(i)+bb.cx,z=p.getZ(i)+bb.cz,q=near(x,z),depth=waterY-hf(x,z);safety=smooth(guard,guard+9.0,q.d)*smooth(.15,1.30,depth);}
  mask[i*3]=safety;mask[i*3+1]=mask[i*3+2]=1;
 }
 g.setAttribute('color',new T.BufferAttribute(mask,3));
 const mesh=new T.Mesh(g,m);mesh.name=spec.biome+' animated water';mesh.position.set(bb.cx,waterY,bb.cz);mesh.receiveShadow=true;mesh.castShadow=false;mesh.renderOrder=1;group.add(mesh);
 const source=packed?'offline':'custom-once';mesh.userData.bathymetrySource=source;
 return {waterY,source,update(t){time.value=t;},setWeather(w){m.userData.setWeather(w);}};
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
export function createCircuitWorld(scene,track,spec,{scan={},landTextures={},roadProbe=null,foliage=null,treesHigh=null,treesFar=null,treesDistant=null,crags=null,mobile=false,scannedProps=null,skipLightingBake=false,bakedWater=null}={}){
 const group=new T.Group();group.name=spec.name+' generated world';scene.add(group);
 const near=locator(track),groundNear=locator(track,{groundOnly:true}),bounds=routeBounds(track),hf=heightField(track,spec,groundNear,bounds);
 const terrain=terrainMesh(group,track,spec,groundNear,hf,bounds,landTextures),ground=terrainHeightSampler(terrain),road=createRoad(group,track,spec,scan,roadProbe,landTextures,ground,groundNear);
 addStuntMarkings(group,track,ground);
 const water=makeWater(group,spec,bounds,landTextures,track,ground,mobile,terrain,bakedWater),scenery=buildScenery(group,track,spec,near,ground,bounds,landTextures,foliage,{treesHigh,treesFar,treesDistant,crags,mobile,waterY:water.waterY,scannedProps});
 const bakedLighting=installCircuitBakedLighting(group,track,spec,terrain,ground,{mobile,skip:skipLightingBake});
 return {group,terrain,road,bakedLighting,waterBake:water.source,fallPaths:[],bounds,update(t,camera){water.update(t);scenery.update(t,camera);},setWeather(w){water.setWeather(w);scenery.setWeather(w);},get stats(){return {waterBake:water.source,sceneryBatches:scenery.batchCount,trees:scenery.treeCount,groundCover:scenery.groundCoverCount,botanical:scenery.botanical?.stats||null,corridor:scenery.corridor.stats,landmarks:scenery.landmarks.stats,activity:scenery.activity.stats,scannedProps:scenery.scannedProps.stats,coverage:scenery.vegetationPlan.stats};}};
}
