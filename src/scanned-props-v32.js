// Poly Haven CC0 props: original meshes/UVs and scanned packed PBR maps.
// The games' designed landmark districts remain intact. Small instanced
// accents are placed along safe ground outside every reserved footprint.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const PROP_FILES=Object.freeze({barrel:'ph-wine_barrel_01.glb',crate:'ph-wooden_crate_01.glb',bench:'ph-painted_wooden_bench.glb'});
const themes={vineyard:['barrel','crate','bench'],alpine:['crate','bench'],neon:['bench'],rainforest:['crate','bench'],canyon:['crate','barrel'],docks:['crate','barrel','bench'],zen:['bench'],autumn:['barrel','crate','bench'],island:['crate','bench']};
export function scannedPropFiles(biome){return (themes[biome]??[]).map(key=>PROP_FILES[key]);}
export function prepareScannedProp(root,key){
 root.updateMatrixWorld(true);const geometries=[],materials=[];
 root.traverse(o=>{if(!o.isMesh||!o.geometry||Array.isArray(o.material))return;const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);geometries.push(g);materials.push(o.material);});
 if(!geometries.length||materials.some(m=>m.name!==materials[0].name))throw new Error('Unsupported scanned prop mesh: '+key);
 const g=geometries.length===1?geometries[0]:mergeGeometries(geometries,false);
 if(!g)throw new Error('Unable to merge original prop mesh: '+key);
 g.computeBoundingBox();const b=g.boundingBox,s=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());g.translate(-c.x,-b.min.y,-c.z);g.computeBoundingBox();g.computeBoundingSphere();
 const material=materials[0].clone();material.name='Poly Haven scanned '+key;material.side=T.FrontSide;material.aoMap=material.roughnessMap;material.aoMapIntensity=.65;
 for(const t of [material.map,material.normalMap,material.roughnessMap,material.metalnessMap])if(t){t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;}
 return {key,geometry:g,material,radius:Math.hypot(s.x,s.z)*.5,height:s.y,triangles:(g.index?.count??g.attributes.position.count)/3};
}
export async function loadScannedPropKit(load,biome){
 const types=themes[biome]??[];const entries=await Promise.all(types.map(async key=>{
  try{return [key,prepareScannedProp(await load(PROP_FILES[key]),key)];}
  catch(error){console.warn('Optional Poly Haven prop skipped: '+key,error);return null;}
 }));return Object.fromEntries(entries.filter(Boolean));
}
const nearest=track=>(x,z)=>{
 let d=Infinity;for(let i=0;i<track.n;i++){const a=track.samples[i],b=track.samples[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);d=Math.min(d,Math.hypot(x-a.x-t*dx,z-a.z-t*dz));}return {d};
};
export function planScannedProps(track,spec,{kit,near=nearest(track),ground,reserved=[],mobile=false,waterY=null}={}){
 const types=(themes[spec.biome]??[]).filter(k=>kit?.[k]);if(!types.length||!ground)return [];
 const result=[],occupied=reserved.slice(),landmarks=reserved.filter(p=>p.type&&Number.isFinite(p.station)),half=track.width*.5;
 const cap={bench:mobile?5:8,barrel:mobile?2:3,crate:mobile?2:3},counts={bench:0,barrel:0,crate:0};
 const seeds=landmarks.length?landmarks:Array.from({length:14},(_,i)=>({station:Math.round((i+.25)*track.n/14),side:i%2?1:-1}));
 for(let k=0;k<seeds.length;k++){
  const site=seeds[k];
  // Keep industrial supplies beside loading areas and mine buildings.
  if(spec.biome==='canyon'&&site.type&&site.type!=='mine')continue;
  const type=types[k%types.length];if(counts[type]>=cap[type])continue;
  const model=kit[type],scale=type==='bench'?1.42:type==='crate'?1.55:1.32,r=model.radius*scale+.16;
  // Two possible pockets beside a district's edge and progressively near
  // the road, but never inside it, in water, on steep terrain or another prop.
  const i=Math.round(site.station)%track.n,p=track.samples[i],side=site.side??1,tx=p.nz,tz=-p.nx;
  let chosen=null;const candidates=[];
  if(Number.isFinite(site.x)&&Number.isFinite(site.r))for(const a of [-.8,.8,-1.25,1.25,0,Math.PI*.7,-Math.PI*.7]){
    const u=Math.cos(a),v=Math.sin(a),length=site.r+r+.75;
    candidates.push([site.x+(tx*u+p.nx*side*v)*length,site.z+(tz*u+p.nz*side*v)*length]);
  }
  for(const shift of [-11,11,-18,18,-5,5,0])for(const extra of [2.7,4.8,6.5,9.5])candidates.push([p.x+tx*shift+p.nx*(half+extra)*side,p.z+tz*shift+p.nz*(half+extra)*side]);
  for(const [x,z] of candidates){
   if(near(x,z).d<half+r+1.55||occupied.some(q=>Math.hypot(x-q.x,z-q.z)<(q.r??q.radius??3)+r+.55)||ground.blocked?.(x,z,r)||!(ground.within?.(x,z,r)??true))continue;
   const ys=[ground(x,z)];for(let j=0;j<8;j++){let a=j*Math.PI*.25;ys.push(ground(x+Math.cos(a)*r,z+Math.sin(a)*r));}
   if(ys.some(y=>!Number.isFinite(y)||Number.isFinite(waterY)&&y<waterY+.18)||Math.max(...ys)-Math.min(...ys)>.21||Math.abs(ys[0]-p.y)>3.2)continue;
   chosen={x,z,y:Math.min(...ys)-.012,r,type,scale,angle:Math.atan2(tx,tz)+((k%3)-1)*.17,station:i};break;
  }
  if(chosen){result.push(chosen);occupied.push(chosen);counts[type]++;}
 }
 return result;
}
export function createScannedPropKit(group,track,spec,options={}){
 const placements=planScannedProps(track,spec,options),dummy=new T.Object3D(),stats={triangles:0,instances:0,batches:0},reservations=placements.map(p=>({x:p.x,z:p.z,r:p.r,kind:'scanned-prop'}));
 for(const type of Object.keys(PROP_FILES)){
  const poses=placements.filter(p=>p.type===type);if(!poses.length)continue;
  const model=options.kit[type],mesh=new T.InstancedMesh(model.geometry,model.material,poses.length);
  mesh.name='Scanned roadside '+type;mesh.receiveShadow=true;mesh.castShadow=false;
  poses.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.scale.setScalar(p.scale);dummy.rotation.y=p.angle;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.computeBoundingSphere();group.add(mesh);stats.triangles+=model.triangles*poses.length;stats.instances+=poses.length;stats.batches++;
 }
 return {placements,reservations,stats};
}
