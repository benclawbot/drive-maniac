// V39: a narrower convex elliptical enamel kerb, with true molded geometry.
// Built once from the exact route and original inner toe. No
// collision, handling, road geometry, ramp profile or track layout changes.
import * as T from 'three';
import {routePose,rampElevation,RAMP,JUMP_LANDING} from './race-engine.js';
import {exposedEdgeIntervals} from './circuit-edge.js';

// Inner toe -> continuous half-ellipse dome -> outer toe -> underside. The
// 9 angularly spaced arc samples retain the old crown height, but the narrower
// footprint and symmetric arc make the rounded crown visibly more pronounced.
export const KERB_PROFILE=Object.freeze([
 [0,-.018],[0,.032],[.038060,.103562],[.146447,.164229],[.308658,.204766],[.5,.219],
 [.691342,.204766],[.853553,.164229],[.961940,.103562],[1,.032],[1,-.018]
].map(Object.freeze));
export const KERB_SECTORS=8;
export const KERB_WIDTH_SCALE=.65;
const FAR_PROFILE=Object.freeze([0,1,3,5,7,9,10].map(i=>KERB_PROFILE[i]));
export const KERB_FINISH=Object.freeze({roughness:.34,metalness:0,clearcoat:.92,clearcoatRoughness:.095,envMapIntensity:.94});
export function kerbRuns(track){
 const half=track.width*.5,inner=half-.50,outer=inner+(half+.89-inner)*KERB_WIDTH_SCALE,rampOuter=inner+(half+.22-inner)*KERB_WIDTH_SCALE;
 if(track.stuntGap===false)return [{name:"circuit",start:0,end:track.n,inner,outer,step:4,origin:0,scale:1}];
 return [
  {name:'circuit',start:JUMP_LANDING.end,end:RAMP.start,inner,outer,step:4,origin:0,scale:1},
  {name:'launch',start:RAMP.start,end:RAMP.end,inner,outer:rampOuter,step:2,origin:RAMP.start,scale:.85},
  {name:'landing',start:JUMP_LANDING.start,end:JUMP_LANDING.end,inner,outer:rampOuter,step:2,origin:JUMP_LANDING.start,scale:.85}
 ];
}
export function kerbBlocks(track){
 const m=track.length/track.n,blocks=[];
 for(const run of kerbRuns(track))for(const side of [-1,1]){
  let start=run.start;
  while(start<run.end-1e-6){
   const color=Math.floor((start-run.origin)/run.step)%2;
   const end=Math.min(run.end,run.origin+(Math.floor((start-run.origin)/run.step)+1)*run.step);
   for(const [visibleStart,visibleEnd] of exposedEdgeIntervals(track,start,end,side)){
    // 18 mm joints and fully closed end caps, including trimmed hairpins.
    const gap=Math.min(.009/m,(visibleEnd-visibleStart)*.025);
    const a=visibleStart+gap,b=visibleEnd-gap,bevel=Math.min(.08/m,(b-a)*.19);
    const rings=[a,a+bevel];
    for(let i=Math.ceil(a+bevel+.0001);i<b-bevel-.0001;i++)rings.push(i);
    rings.push(b-bevel,b);
    blocks.push({...run,side,start:visibleStart,end:visibleEnd,color,rings});
   }
   start=end;
  }
 }
 return blocks;
}
function geomData(){return {positions:[],colors:[],arcs:[],indices:[],blocks:[]};}
function point(track,block,progress,u,h,end){
 const spread=(block.outer-block.inner),inset=end?Math.min(.029,spread*.048):0;
 const lateral=block.side*(block.inner+inset+u*(spread-2*inset)),pose=routePose(track,progress,lateral);
 const taper=block.name==='launch'?Math.min(1,(progress-RAMP.start+1)/3):block.name==='landing'?Math.min(1,(JUMP_LANDING.end-progress)/3):1;
 const height=h<0?h:h*block.scale*Math.max(0,taper)*(end?.76:1);
 return [pose.x,pose.y+rampElevation(progress,track)+height,pose.z];
}
function pushVertex(d,p,light,arc){
 d.positions.push(...p);d.colors.push(light,light,light);d.arcs.push(arc);
}
function tri(d,side,a,b,c){if(side>0)d.indices.push(a,b,c);else d.indices.push(a,c,b);}
export function kerbGeometryData(track,{detail='high',sectors=1}={}){
 const profile=detail==='far'?FAR_PROFILE:KERB_PROFILE,M=profile.length;
 const groups=Array.from({length:sectors*2},geomData);
 for(const source of kerbBlocks(track)){
  const r=source.rings;
  let rings=r;
  if(detail==='far'&&r.length>4){
   const mid=(r[1]+r.at(-2))*.5;
   const a=routePose(track,r[1],source.side*source.outer),b=routePose(track,r.at(-2),source.side*source.outer),m=routePose(track,mid,source.side*source.outer);
   // Keep the midpoint on tightly curved blocks, but let straighter far
   // blocks use just the two true end bevels (sub-pixel at the LOD threshold).
   const bend=Math.hypot(m.x-(a.x+b.x)*.5,m.z-(a.z+b.z)*.5,m.y-(a.y+b.y)*.5);
   rings=bend>.035?[r[0],r[1],mid,r.at(-2),r.at(-1)]:[r[0],r[1],r.at(-2),r.at(-1)];
  }
  const block={...source,rings};
  const sector=Math.min(sectors-1,Math.floor((block.start+block.end)*.5/track.n*sectors));
  const d=groups[sector*2+block.color],base=d.positions.length/3,R=block.rings.length,arc=progress=>progress/track.n*track.length;
  // Weak moulded-tone variation: crown is cleaner and toe is marginally
  // darker. All high-frequency detail comes from the true surface normals.
  const tint=.975+.037*Math.sin(block.start*.731+block.side*1.17);
  const top=profile.map(([_,h])=>T.MathUtils.lerp(.78,1,Math.min(1,Math.max(0,h)/.19)));
  for(let j=0;j<R;j++)for(let k=0;k<M;k++){
   const [u,h]=profile[k];pushVertex(d,point(track,block,block.rings[j],u,h,j===0||j===R-1),tint*top[k],arc(block.rings[j]));
  }
  for(let j=0;j<R-1;j++)for(let k=0;k<M;k++){
   const a=base+j*M+k,b=a+M,c=base+(j+1)*M+(k+1)%M,e=base+j*M+(k+1)%M;
   tri(d,block.side,a,b,c);tri(d,block.side,a,c,e);
  }
  // End caps are real indexed geometry, not lines drawn over a flat strip.
  // Share cap/rim vertices to interpolate physically rounded end normals.
  for(const end of [false,true]){
   const ring=base+(end?(R-1)*M:0),center=[0,0,0];
   for(let k=0;k<M;k++)for(let axis=0;axis<3;axis++)center[axis]+=d.positions[(ring+k)*3+axis]/M;
   const c=d.positions.length/3;pushVertex(d,center,tint*.86,arc(block.rings[end?R-1:0]));
   for(let k=0;k<M;k++)tri(d,end?-block.side:block.side,c,ring+k,ring+(k+1)%M);
  }
  d.blocks.push({...block,base,vertexCount:R*M+2,indexCount:(R-1)*M*6+2*M*3});
 }
 return groups;
}
export function makeKerbGeometry(d){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(d.positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(d.colors,3));
 g.setAttribute('kerbArc',new T.Float32BufferAttribute(d.arcs,1));g.setIndex(d.indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
export function makeKerbMaterial(white){
 // Same original baseColorFactor values (linear scene color), now with
 // clear-coat enamel and physically dielectric reflections.
 const color=white?new T.Color().setRGB(.94,.93,.83):new T.Color().setRGB(.65,.016,.023);
 const material=new T.MeshPhysicalMaterial({name:white?'Curb ivory':'Curb red',color,vertexColors:true,side:T.FrontSide,...KERB_FINISH});
 material.userData.mouldedKerb=true;
 // Preserve the existing bridge's local branch guard for the new curb. The
 // shader knows the exact arc metres, including lofted receiving ramps.
 material.onBeforeCompile=s=>{
  s.vertexShader='attribute float kerbArc; varying vec3 roadSurface;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n roadSurface=vec3(0.,kerbArc,0.);');
  s.fragmentShader='varying vec3 roadSurface;\n'+s.fragmentShader;
 };
 material.customProgramCacheKey=()=> 'dm-rounded-enamel-kerb-v39';return material;
}
export function hideAuthoredKerbs(root){
 let count=0;
 root.traverse(o=>{
  if(!o.isMesh)return;const mats=Array.isArray(o.material)?o.material:[o.material];
  if(mats.length&&mats.every(m=>/^Curb (red|ivory)$/.test(m?.name)&&!m.userData?.mouldedKerb)){o.visible=false;o.castShadow=false;count++;}
 });
 return count;
}
export function createRoundedKerbs(scene,track){
 const group=new T.Group();group.name='V39 narrow convex rounded enamel kerb blocks';
 const mats=[makeKerbMaterial(false),makeKerbMaterial(true)],hi=kerbGeometryData(track,{sectors:KERB_SECTORS}),far=kerbGeometryData(track,{sectors:KERB_SECTORS,detail:'far'});
 for(let sector=0;sector<KERB_SECTORS;sector++){
  const hg=hi.slice(sector*2,sector*2+2).map(makeKerbGeometry),lg=far.slice(sector*2,sector*2+2).map(makeKerbGeometry);
  const box=new T.Box3();for(const g of hg){g.computeBoundingBox();box.union(g.boundingBox);}
  const bs=box.getBoundingSphere(new T.Sphere()),lod=new T.LOD();lod.name='Rounded kerb sector '+sector;lod.position.copy(bs.center);
  function level(geos){
   const l=new T.Group();for(let i=0;i<2;i++){const g=geos[i];g.translate(-bs.center.x,-bs.center.y,-bs.center.z);g.computeBoundingSphere();
    const o=new T.Mesh(g,mats[i]);o.name='Painted kerb '+(i?'ivory':'red')+' narrow convex blocks';o.receiveShadow=true;o.castShadow=true;l.add(o);}
   return l;
  }
  // Same shape, color joints, banks and ring endpoints in both levels.
  // Switch only when the closest edge is at least ~27 m away, with hysteresis.
  lod.addLevel(level(hg),0);lod.addLevel(level(lg),bs.radius+27,.12);group.add(lod);
 }
 scene.add(group);
 return {group,setWeather(weather){
  for(const m of mats){
   m.roughness=weather==='rain'?.25:weather==='snow'?.58:KERB_FINISH.roughness;
   m.clearcoat=weather==='snow'?.19:KERB_FINISH.clearcoat;
   m.clearcoatRoughness=weather==='rain'?.068:weather==='snow'?.32:KERB_FINISH.clearcoatRoughness;
  }
 }};
}
