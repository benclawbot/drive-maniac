// Reuse the original detailed botanical specimens in new environments, with
// species-specific colors and distance/camera aware instancing. No per-tree
// material clones, no new downloaded assets, no collision changes.
import * as T from 'three';
import {leafCards,leafMaterial} from './foliage.js';
import {tuftSource,bloomSource} from './track-dressing.js';
export {planVegetationCorridor,createRoadsideVegetation} from './roadside-corridor.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),TAU=Math.PI*2;
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const speciesByBiome={alpine:[5,5,5,0],neon:[0,1,2],vineyard:[0,1,1,6],rainforest:[0,0,1,6],canyon:[5,6,1],docks:[0,1],zen:[2,3,4,0],autumn:[2,2,3,4,3,0],island:[6,6,0,1]};
const colors={
 alpine:{0:0x648578,5:0x577c70},neon:{0:0x355f54,1:0x567e68,2:0x779e6b},
 vineyard:{0:0x68ab32,1:0xaacb48,5:0x4c8734,6:0x83b444},rainforest:{0:0x2baf45,1:0x82c24b,6:0x50b758},
 canyon:{1:0x75995c,5:0x638850,6:0x799a53},docks:{0:0x527f69,1:0x688e65},
 zen:{0:0x80ba4e,2:0xff8fc0,3:0xffcddd,4:0xee428d},
 autumn:{0:0x78a43c,2:0xf77820,3:0xffc224,4:0xd74a1b,5:0x4c8a44},
 island:{0:0x71c73b,1:0x8ac944,6:0x54b837}
};
function createWindMaterial(m,time,key,amplitude=.028){
 const compile=m.onBeforeCompile,oldKey=m.customProgramCacheKey();
 m.onBeforeCompile=function(s,r){compile.call(this,s,r);s.uniforms.dmCircuitCanopyTime=time;
  s.vertexShader='uniform float dmCircuitCanopyTime;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  #ifdef USE_INSTANCING
  float phase=dot(instanceMatrix[3].xz,vec2(.21,.17));
  float flexible=pow(max(0.,position.y),1.7);
  transformed.x+=sin(dmCircuitCanopyTime*1.73+phase+position.y*3.)*flexible*${amplitude.toFixed(4)};
  transformed.z+=sin(dmCircuitCanopyTime*1.37+phase*.61+position.x*3.)*flexible*${(.7*amplitude).toFixed(4)};
  #endif
  `);};
 m.customProgramCacheKey=()=>oldKey+'|dm-tree-breeze-'+key;m.needsUpdate=true;return m;
}
function atlasPalette(m,leafTex,biome,k,time){
 leafMaterial(m,leafTex);
 m.color.setHex(colors[biome]?.[k]??0x7ab04b);
 const old=m.onBeforeCompile,key=m.customProgramCacheKey();
 m.onBeforeCompile=function(s,r){old.call(this,s,r);
  // The original atlas contains real leaf pigment/alpha detail. Desaturating
  // only its RGB modulation preserves vivid autumn, cherry and snow colors.
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
  vec4 leafScan=texture2D(map,vMapUv);
  float leafLuma=dot(leafScan.rgb,vec3(.21,.72,.07));
  diffuseColor.rgb*=clamp(.62+leafLuma*.94,.58,1.32);
  diffuseColor.a*=leafScan.a;
  #endif`);
  if(biome==='alpine')s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float snowyLeaf=clamp((dmPlantTone-.40)*1.8,0.,.70);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.66,.72),snowyLeaf*.63);
  `);
 };
 m.customProgramCacheKey=()=>key+'|dm-tree-palette-'+biome+'-'+k;
 return createWindMaterial(m,time,'leaf-'+biome+'-'+k);
}
function meshChildren(root,key){
 const node=root?.getObjectByName(key);const a=[];node?.traverse(o=>{if(o.isMesh&&o.geometry)a.push(o);});return a;
}
export function buildBotanicalWorld(group,spec,poses,{treesHigh,treesFar,treesDistant,leafTex,barkTex,mobile=false,time}={}){
 if(!treesHigh||!treesFar||!treesDistant||!leafTex?.isTexture)return null;
 const choices=speciesByBiome[spec.biome]||speciesByBiome.island,groups=new Map(),dummy=new T.Object3D(),R=rand((spec.seed||137)+96513);
 const scatter=poses.map((p,i)=>{
  const variant=.86+R()*.29,k=p.kind==='palm'?6:p.kind==='pine'?5:choices[Math.floor(R()*choices.length)];
  dummy.position.set(p.x,p.y-.016,p.z);dummy.rotation.set(0,p.yaw,0);dummy.scale.set(p.s,p.s*(.94+.06*variant),p.s*(.87+.13*variant));dummy.updateMatrix();
  return {...p,k,variant,id:i,matrix:dummy.matrix.clone(),pigment:new T.Color().setRGB(variant*(.91+.16*rand(801+i*17)()),variant*(.96+.10*rand(319+i*27)()),variant*(.86+.25*rand(561+i*31)())),center:V(p.x,p.y+p.s*.57,p.z)};
 });
 for(const p of scatter){if(!groups.has(p.k))groups.set(p.k,{poses:[],batches:[[],[],[]],previous:[[],[],[]]});groups.get(p.k).poses.push(p);}
 const levels=[treesHigh,treesFar,treesDistant],cells=mobile?[.068,.111,.199]:[.059,.101,.188];let fullTri=0;
 for(const [k,g] of groups){
  const high=meshChildren(treesHigh,'Botanical-'+k),leaf=high.find(o=>o.material?.name?.includes('Leaf shade'))?.geometry;
  if(!high.length||!leaf)return null;
  for(let l=0;l<3;l++){
   const nodes=meshChildren(levels[l],'Botanical-'+k+(l>0?'-far':''));
   const bark=nodes.find(o=>!o.material?.name?.includes('Leaf shade'))||high[0];
   const mB=bark.material.clone();mB.side=T.FrontSide;mB.roughness=.96;
   // Authored branch mesh retains bark ridge geometry. Its color is the real
   // material; no misleading repetitive billboard trunk.
   if(barkTex&&bark.geometry.attributes.uv){mB.map=barkTex;mB.color.multiplyScalar(1.28);}
   const gL=leafCards(leaf,cells[l],1541+k*17),base=high.find(o=>o.material?.name?.includes('Leaf shade')),mL=atlasPalette(base.material.clone(),leafTex,spec.biome,k,time);
   for(const [geo,m,part] of [[bark.geometry,mB,'bark'],[gL,mL,'leaf']]){
    const o=new T.InstancedMesh(geo,m,g.poses.length);o.name='Circuit botanical '+k+' detail-'+l+' '+part;o.frustumCulled=false;o.receiveShadow=true;o.castShadow=l===0&&!mobile;o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.count=0;group.add(o);g.batches[l].push(o);
   }
  }
 }
 const frustum=new T.Frustum(),pv=new T.Matrix4(),sphere=new T.Sphere(),eye=V(),look=V(),lastLook=V();let last=-1,lastEye=V(Infinity,Infinity,Infinity);
 function fill(camera=null){
  if(camera){camera.updateMatrixWorld();pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);camera.getWorldPosition(eye);}
  let allTriangles=0,trees=0,draws=0;
  for(const g of groups.values()){
   const bins=[[],[],[]];
   for(const p of g.poses){
    if(!camera){bins[2].push(p);continue;}
    const r=p.s*.73+3.5;sphere.center.copy(p.center);sphere.radius=r;
    if(!frustum.intersectsSphere(sphere))continue;
    const dist=Math.max(1,sphere.center.distanceTo(eye)),ratio=p.s/dist;
    // Hysteresis avoids hard canopy transitions while steering. Only the
    // genuinely nearby, large-in-screen trees use the intricate branch model.
    const hi=p.lod===0?(mobile?.20:.15):(mobile?.23:.18),mid=p.lod===1?.062:.078;
    p.lod=ratio>hi?0:ratio>mid?1:2;bins[p.lod].push(p);
   }
   for(let l=0;l<3;l++){
    const src=bins[l];trees+=src.length;
    // Re-upload transforms only if this visibility/LOD membership changed.
    // Leaves wave in the shader; static trunks do not need a CPU matrix
    // rewrite when the player's camera simply follows an empty straight.
    const prev=g.previous[l],changed=prev.length!==src.length||src.some((p,i)=>prev[i]!==p.id);
    if(changed)g.previous[l]=src.map(p=>p.id);
    for(const o of g.batches[l]){o.count=src.length;o.visible=src.length>0;
     if(changed){src.forEach((p,i)=>{o.setMatrixAt(i,p.matrix);if(o.name.endsWith('leaf'))o.setColorAt(i,p.pigment);});o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true;}
     if(src.length){draws++;allTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*src.length;}
    }
   }
  }
  fullTri=allTriangles;
  return {trees,triangles:allTriangles,draws};
 }
 let stats=fill(null);
 return {update(t,camera){if(!camera)return;camera.getWorldPosition(eye);camera.getWorldDirection(look);const rotated=lastLook.lengthSq()>0&&look.dot(lastLook)<.992;if(last>=0&&t-last<.10&&eye.distanceToSquared(lastEye)<2.25&&!rotated)return;last=t;lastEye.copy(eye);lastLook.copy(look);stats=fill(camera);},get stats(){return stats;},get triangles(){return fullTri;},treeCount:scatter.length};
}
function fernGeometry(){
 const p=[],c=[],idx=[];
 for(let k=0;k<8;k++){const a=k*2.39996,L=.52+.17*Math.sin(k*9.76),ux=Math.cos(a),uz=Math.sin(a);
  for(let j=1;j<=6;j++){const t=j/7,h=.4*Math.sin(t*Math.PI*.83),r=L*t,s=.17*Math.sin(Math.PI*t);
   for(const sign of [-1,1]){const x=r*ux,z=r*uz,xx=x-sign*uz*s+ux*.065,zz=z+sign*ux*s+uz*.065,h2=h-.03;
    const k=p.length/3;p.push(x,h,z,xx,h2,zz,x+ux*.085,h+.013,z+uz*.085);idx.push(k,k+1,k+2);
    c.push(.53,.74,.40, .79,.98,.55, .64,.87,.44);
   }
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function roughLeafGeometry(){
 const p=[],c=[],idx=[];for(let i=0;i<6;i++){const a=i*2.39996,x=Math.cos(a)*.11,z=Math.sin(a)*.11,v=p.length/3;const ux=Math.cos(a),uz=Math.sin(a);p.push(x-uz*.07,.025,z+ux*.07,x+uz*.07,.018,z-ux*.07,x+ux*.22,.16,z+uz*.22,x+ux*.09,.09,z+uz*.09);c.push(.48,.51,.39,.76,.76,.57,1,.90,.64,.67,.69,.48);idx.push(v,v+1,v+3,v+1,v+2,v+3);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
export function createDenseGroundcover(group,track,spec,near,ground,treePositions,{mobile=false}={}){
 const b=spec.biome,R=rand((spec.seed||429)+7177),p=track.samples,n=p.length,h=track.width*.5,dummy=new T.Object3D();
 const palette={alpine:[0x91a4a4,0xbbbeba],vineyard:[0x709233,0xaec64e,0xd7b94a],rainforest:[0x48943f,0x79b841,0x376c39],canyon:[0x8a8b43,0xac9855,0xc1a76c],zen:[0x6da955,0x99ba61,0x77ab4b],autumn:[0xb79a3c,0xd09d40,0xcc7e34,0x8c9747],island:[0x7fb64a,0xa2c65e,0x80a957]};
 if(b==='neon'||b==='docks')return 0;
 const clusters=[],ferns=[],flowers=[],litter=[],tints=palette[b]||palette.island;
 const limit=mobile?780:1450;
 // Actual forest clearings and dense edges: seeded clumps around the road and
 // tree roots, not an even random scatter across a featureless field.
 for(let i=0;i<limit*2&&clusters.length<limit;i++){
  let s=p[Math.floor(R()*n)],side=R()<.5?-1:1,d=side*(h+1.75+R()*10),x=s.x+s.nx*d,z=s.z+s.nz*d;
  if(i%3===0&&treePositions?.length){const q=treePositions[Math.floor(R()*treePositions.length)],a=R()*TAU,r=R()*4;x=q.x+Math.cos(a)*r;z=q.z+Math.sin(a)*r;}
  const q=near(x,z),y=ground(x,z);if(y<.12||q.d<h+1.2||!Number.isFinite(y))continue;
  const patch=.5+.5*Math.sin(x*.37+Math.sin(z*.19)*2.1)*Math.cos(z*.27-x*.05);
  if(R()>(.35+.65*patch))continue;
  const item={x,y:y-.015,z,angle:R()*TAU,s:.72+R()*.76,c:tints[Math.floor(R()*tints.length)]};
  if((b==='rainforest'||b==='zen'||b==='autumn'||b==='island')&&R()<.24&&ferns.length<(mobile?110:210)){ferns.push({...item,s:1.1+R()*1.45});}
  else if(b==='autumn'&&R()<.32){litter.push({...item,s:.75+R()*.6});}
  else if(b!=='alpine'&&b!=='canyon'&&R()<.13&&flowers.length<(mobile?90:180)){flowers.push({...item,c:[0xf2cf68,0xf3a5bf,0xcadbb0,0xc8a0f4][Math.floor(R()*4)],s:.9+R()*.65});}
  else clusters.push(item);
 }
 function draw(name,geometry,items,mat){
  if(!items.length)return;const o=new T.InstancedMesh(geometry,mat,items.length);o.name='Circuit groundcover '+name;o.receiveShadow=true;o.castShadow=false;
  items.forEach((x,i)=>{dummy.position.set(x.x,x.y,x.z);dummy.rotation.set(0,x.angle,0);dummy.scale.set(x.s,x.s*(.8+R()*.24),x.s);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);o.setColorAt(i,new T.Color(x.c));});o.computeBoundingSphere();group.add(o);
 }
 const mat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.92,side:T.DoubleSide});
 draw('textured grass meadow tufts',tuftSource(34578),clusters,mat);
 draw('arched paired fern foliage',fernGeometry(),ferns,mat);
 draw('wildflower glades',bloomSource(),flowers,mat);
 draw('curled autumn leaf litter',roughLeafGeometry(),litter,mat);
 return clusters.length+ferns.length+flowers.length+litter.length;
}
