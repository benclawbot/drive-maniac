// Deterministic, readable surface hazards. All hazards occupy one side only,
// leave a clean central line, and use exactly the same station/lateral envelope
// for the visual decal, minimap markers and tyre grip (player and rivals).
// No RNG during a race, no scripted velocity changes or blocking obstacles.
import * as T from 'three';

const mod=(x,n)=>((x%n)+n)%n;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(v)=>{const x=clamp(v,0,1);return x*x*(3-2*x);};
const wrappedDelta=(a,b,n)=>mod(a-b+n/2,n)-n/2;
const START_LINE=130;
const configurations=Object.freeze({
 cascade:{kind:'sea-spray',label:'Waterfall spray',grip:.80,color:0x709eaa,detail:0xb8e4e7,wet:true,slots:[.31,.73],sides:[1,-1]},
 alpine:{kind:'ice',label:'Polished ice',grip:.79,color:0xb1d6eb,detail:0xecfaff,wet:true,slots:[.34,.78],sides:[-1,1]},
 neon:{kind:'steel',label:'Slick utility strip',grip:.84,color:0x555e79,detail:0x9aafc8,wet:true,slots:[.39,.82],sides:[1,-1]},
 vineyard:{kind:'earth',label:'Tractor-track dirt',grip:.84,color:0xa87646,detail:0xcda572,wet:false,slots:[.28,.69],sides:[-1,1]},
 rainforest:{kind:'water',label:'Standing water',grip:.77,color:0x496f76,detail:0x90b5b8,wet:true,slots:[.42,.81],sides:[1,-1]},
 canyon:{kind:'shale',label:'Loose shale',grip:.86,color:0xa8613b,detail:0xe9bc82,wet:false,slots:[.35,.70],sides:[1,-1]},
 docks:{kind:'grit',label:'Quayside grit',grip:.83,color:0x847c67,detail:0xb4b4a8,wet:false,slots:[.26,.77],sides:[-1,1]},
 zen:{kind:'petals',label:'Fallen blossoms',grip:.86,color:0xca8ca9,detail:0xffc8d9,wet:false,slots:[.38,.66],sides:[1,-1]},
 autumn:{kind:'leaves',label:'Leaf-covered road',grip:.81,color:0x98552c,detail:0xe6a052,wet:false,slots:[.44,.83],sides:[-1,1]},
 island:{kind:'sand',label:'Windblown sand',grip:.82,color:0xc4aa71,detail:0xf7dd9c,wet:false,slots:[.32,.79],sides:[1,-1]}
});
export const CIRCUIT_HAZARD_TYPES=configurations;

function themeFor(track,spec){
 return configurations[spec?.id]||configurations[spec?.biome]||configurations[track?.id]||configurations[track?.biome]||configurations.vineyard;
}
function sampleAt(track,index){return track.samples[mod(index,track.n)];}
function courseYaw(track,index){
 const a=sampleAt(track,index),b=sampleAt(track,index+2);
 return Math.atan2(b.x-a.x,b.z-a.z);
}
// Candidate patches avoid start/grid (including ten-car rear row), all
// stunt incl. approach/catch slopes, and even unconnected crossings at a
// different height, where an overlay could interfere with bridge cutaways.
function evaluate(track,start,end,forbidden,metres){
 if(forbidden.some(([a,b])=>start<=b&&end>=a))return null;
 const span=end-start,skip=Math.max(1,Math.floor(span/7)),mid=(start+end)>>1,base=courseYaw(track,mid);
 let bend=0,grade=0;
 for(let i=start;i<=end;i+=skip){
  const p=sampleAt(track,i),q=sampleAt(track,i+1);
  bend=Math.max(bend,Math.abs(wrappedDelta(courseYaw(track,i),base,Math.PI*2)));
  grade=Math.max(grade,Math.abs((q.y-p.y)/metres));
  if(bend>.86||grade>.24)return null;
  const radius=track.width+2.2,nearArc=Math.ceil((track.width+12)/metres);
  for(let j=0;j<track.n;j+=4){
   if(Math.abs(wrappedDelta(j,i,track.n))<nearArc)continue;
   const r=sampleAt(track,j);
   if((p.x-r.x)**2+(p.z-r.z)**2<radius*radius)return null;
  }
 }
 return {bend,grade};
}

/** Build a small immutable-by-convention list for built-in or custom courses.
 *  An unsuitable very short/tight custom route may omit a hazard, never
 *  place one unsafely just to meet a fixed count. */
export function planCircuitHazards(track,spec){
 if(!track?.samples||track.samples.length<80||!Number.isFinite(track.length)||track.length<160||!Number.isFinite(track.width)||track.width<8.5)return [];
 const theme=themeFor(track,spec),n=track.n||track.samples.length,metres=track.length/n,edge=track.width*.5-.38,inner=2.0;
 if(edge-inner<1.55)return [];
 const margin=Math.ceil(9/metres),gridBehind=Math.ceil(27/metres),gridAhead=Math.ceil(12/metres);
 const forbidden=[[START_LINE-gridBehind-margin,START_LINE+gridAhead+margin]];
 // Cascade's original discontinuous stage gap/launch/landing (authored
 // station coordinates are not derived from generated course stunts).
 if(track.stuntGap!==false){forbidden.push([0,80+margin],[960-margin,n-1]);}
 for(const s of track.stunts||[]){forbidden.push([s.start-margin,s.end+margin]);}
 // New flyovers are rendered as taggable elevated decks. Keep untagged
 // surface decal meshes entirely off these spans, so opening a cutaway
 // can never leave decorative hazard flecks floating over the lower road.
 for(const s of track.crossings||track.bridgeSpans||[]){if(Number.isFinite(s.start)&&Number.isFinite(s.end))forbidden.push([s.start-margin,s.end+margin]);}
 const picked=[];
 for(let k=0;k<theme.slots.length;k++){
  const lengthMetres=k?11.6:14.5,span=Math.max(8,Math.round(lengthMetres/metres)),target=theme.slots[k]*n;
  let best=null;
  for(let start=margin+2;start+span<n-margin-2;start+=3){
   const end=start+span,mid=(start+end)/2;
   if(picked.some(z=>start<z.end+Math.ceil(30/metres)&&end>z.start-Math.ceil(30/metres)))continue;
   const quality=evaluate(track,start-margin*.45|0,end,forbidden,metres);
   if(!quality)continue;
   const score=Math.abs(mid-target)/n+quality.bend*.021+quality.grade*.035;
   if(!best||score<best.score)best={start,end,score};
  }
  if(!best)continue;
  picked.push({id:`${theme.kind}-${k+1}`,kind:theme.kind,label:theme.label,start:best.start,end:best.end,
   side:theme.sides[k],inner,outer:edge,grip:theme.grip,fadeMetres:2.7,
   color:theme.color,detail:theme.detail,wet:theme.wet});
 }
 return picked.sort((a,b)=>a.start-b.start);
}
// Smooth contact envelope is expressed using measured route stations and the
// actual tyre centre lateral coordinate. At either end reduce friction
// progressively over metres, not a fixed wall-clock time.
function zoneStrength(track,z,c){
 if(c.air||c.finished||!Number.isFinite(c.progress)||!Number.isFinite(c.lateral))return 0;
 const p=mod(c.progress,track.n);
 if(p<=z.start||p>=z.end)return 0;
 const lat=z.side*c.lateral;
 if(lat<=z.inner||lat>=z.outer+.7)return 0;
 const metres=track.length/track.n;
 return smooth(Math.min(p-z.start,z.end-p)*metres/z.fadeMetres)*smooth((lat-z.inner)/.65);
}
export function hazardGrip(track,c,_time=0){
 if(!c||!track?.hazards?.length)return 1;
 let grip=1;for(const z of track.hazards)grip=Math.min(grip,1-(1-z.grip)*zoneStrength(track,z,c));return grip;
}
/** UI cue is separate from physics: warning ahead, side, actual current grip.
 *  Always available even on a clean line; never show a warning from behind. */
export function hazardCue(track,c,lookAhead=34){
 if(!track?.hazards?.length||!c||c.finished||!Number.isFinite(c.progress))return null;
 const p=mod(c.progress,track.n),metres=track.length/track.n;
 let best=null;
 for(const z of track.hazards){
  const inside=p>=z.start&&p<=z.end,distance=inside?0:mod(z.start-p,track.n)*metres;
  if(distance>lookAhead)continue;
  const strength=zoneStrength(track,z,c),g=1-(1-z.grip)*strength;
  const result={id:z.id,kind:z.kind,label:z.label,side:z.side>0?'right':'left',distance,active:strength>.035,inside,grip:g,zone:z};
  if(!best||result.distance<best.distance||result.active&&!best.active)best=result;
 }
 return best;
}

function pose(track,p,l,dy=0){
 const i=Math.floor(p),f=p-i,a=sampleAt(track,i),b=sampleAt(track,i+1);
 let nx=a.nx+(b.nx-a.nx)*f,nz=a.nz+(b.nz-a.nz)*f;
 const nl=Math.hypot(nx,nz)||1;nx/=nl;nz/=nl;
 const bank=a.bank+(b.bank-a.bank)*f;
 return [a.x+(b.x-a.x)*f+nx*l,a.y+(b.y-a.y)*f+l*bank+dy,a.z+(b.z-a.z)*f+nz*l];
}
const seedFrom=(s)=>{let h=1779033703;for(const c of s)h=Math.imul(h^c.charCodeAt(0),3432918353);return h>>>0;};
function rng(seed){
 let x=seed>>>0;
 return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
}
function batch(geometryData,scene,name,material){
 const {positions,colors,indices}=geometryData;if(!positions.length)return null;
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,4));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=false;scene.add(mesh);return mesh;
}
const makeBatch=()=>({positions:[],colors:[],indices:[]});
function vertex(b,p,c,a){b.positions.push(...p);b.colors.push(c.r,c.g,c.b,a);return b.positions.length/3-1;}
function triangle(b,track,p1,p2,p3,color,alpha,dy){
 const ix=[p1,p2,p3].map(([p,l])=>vertex(b,pose(track,p,l,dy),color,alpha));b.indices.push(...ix);
}

/** Actual conformal 3D surface overlays, built once per selected track. 
 *  Batches are capped at 3 draw calls. Wet overlays catch light/environment;
 *  dry zones have mottled grit, leaf/petal chips or dirt flicks. Amber
 *  chevrons stay within the hazardous edge and are readable at speed.
 *  Nothing casts shadow or introduces physics geometry. */
export function createCircuitHazards(scene,track,spec){
 if(!track.hazards)track.hazards=planCircuitHazards(track,spec);
 const wetBatch=makeBatch(),dryBatch=makeBatch(),details=makeBatch(),marks=makeBatch();
 const metres=track.length/track.n;
 for(const z of track.hazards){
  const r=rng(seedFrom(z.id)),color=new T.Color(z.color),detail=new T.Color(z.detail);
  const data=z.wet?wetBatch:dryBatch;
  const cols=6,base=data.positions.length/3;
  // Use exact integer route samples; close irregular feathered strip follows
  // bank, grade and curve instead of a flat coplanar quad.
  for(let i=z.start;i<=z.end;i++){
   const phase=(i-z.start)/(z.end-z.start),taper=smooth(Math.min(phase,1-phase)*4.1);
   const asym=.10*Math.sin(i*.67)+.08*Math.cos(i*.24);
   const low=z.inner+(1-taper)*.38+asym,high=z.outer-(1-taper)*.46;
   for(let j=0;j<=cols;j++){
    const t=j/cols,lat=z.side*(low+(high-low)*t);
    const feather=smooth(Math.min(t*5.9,(1-t)*5.9));
    const alpha=(.59+r()*.20)*taper*feather*(z.wet?.91:1);
    const hue=color.clone().lerp(detail,r()*.13);
    vertex(data,pose(track,i,lat,.046),hue,alpha);
   }
  }
  for(let i=0;i<z.end-z.start;i++)for(let j=0;j<cols;j++){
   const q=base+i*(cols+1)+j,next=q+cols+1;data.indices.push(q,next,q+1,q+1,next,next+1);
  }
  // Sparse small flakes: clustered at both the verge and interior streak.
  // Long slender flecks are reflective ripple lines or utility-cover joints.
  const count=z.kind==='petals'||z.kind==='leaves'?110:68;
  for(let i=0;i<count;i++){
   const p=z.start+1+(z.end-z.start-2)*r();
   const l=z.side*(z.inner+.25+(z.outer-z.inner-.61)*r());
   const half=(z.wet?.28+r()*.65:.06+r()*.18)/metres;
   const w=(z.wet?.025+r()*.075:.045+r()*.11)*z.side;
   triangle(details,track,[p-half,l],[p+half,l+w],[p+half*.34,l-w],detail,.34+r()*.42,.060);
  }
  // Three sets of compact warning chevrons before the entrance. Amber only
  // inside hazardous edge, leaving the centre as an uninterrupted racing line.
  const amber=new T.Color(0xffb34b),white=new T.Color(0xffe7bd);
  for(let j=0;j<3;j++){
   const p=z.start-(6.1-j*1.7)/metres,a=z.side*(z.inner+.10),b=z.side*(z.inner+.36),c=z.side*(z.inner+.72),h=.31/metres;
   triangle(marks,track,[p-h,a],[p+h,b],[p-h,c],amber,.94,.058);
   if(j===2)triangle(marks,track,[p-h*.55,a],[p+h*1.4,b],[p-h*.55,c],white,.96,.062);
  }
 }
 const poly={vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2};
 // Separate wet/dry batched surfaces may be present on custom circuits; the
 // authored current list uses two same-theme surfaces, i.e. <=3 draw calls.
 const wet=batch(wetBatch,scene,'Readable circuit hazards • slick strip',new T.MeshPhysicalMaterial({...poly,roughness:.20,metalness:.07,clearcoat:.72,clearcoatRoughness:.18,envMapIntensity:1.2}));
 const dry=batch(dryBatch,scene,'Readable circuit hazards • loose debris',new T.MeshStandardMaterial({...poly,roughness:.92,metalness:0}));
 const flecks=batch(details,scene,'Circuit hazard surface flecks',new T.MeshStandardMaterial({...poly,roughness:.72}));
 const warning=batch(marks,scene,'Circuit hazard warning chevrons',new T.MeshBasicMaterial({...poly,opacity:.92,toneMapped:false}));
 // Draw warning after details; the overlays still respect depth-tested cars
 // and remain below the wheels. A marker is not a collidable road object.
 if(wet)wet.renderOrder=1;if(dry)dry.renderOrder=1;if(flecks)flecks.renderOrder=2;if(warning)warning.renderOrder=3;
 return {zones:track.hazards,meshes:[wet,dry,flecks,warning].filter(Boolean),setWeather(){},update(){}};
}
