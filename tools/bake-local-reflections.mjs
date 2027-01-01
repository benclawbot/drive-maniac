// Offline scene-derived directional radiance. No runtime cube renders.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installGltfDiagnosticImages} from './gltf-diagnostic-images.mjs';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {routeLightingKey} from '../src/circuit-baked-light.js';
import {loadScannedPropKit} from '../src/scanned-props-v32.js';
installGltfDiagnosticImages();
const root=new URL('../',import.meta.url),load=async name=>{const b=fs.readFileSync(new URL('assets/runtime/'+name,root));return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;};
const [treesHigh,treesFar,treesDistant,crags,course,props]=await Promise.all(['hero-botanical.glb','hero-botanical-far.glb','hero-botanical-distant.glb','crag-variants.glb','hero-course-erosion-v60.glb','hero-props-grounded.glb'].map(load));
const texture=new T.Texture(),landTextures=Object.fromEntries(['rock','grass','sand','biomeBase','biomeAccent','plaster','roof','pavers','wood','woodNormal','woodArm','metal','metalNormal','metalArm','brick','brickNormal','brickArm','brickAlt','brickAltNormal','brickAltArm','stone','stoneNormal','stoneArm'].map(k=>[k,texture]));
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const color=new T.Color(),vertex=new T.Color(),tmp=new T.Color(),matrix=new T.Matrix4(),worldMat=new T.Matrix4(),box=new T.Box3();
function surfaceColor(o,m){
 const c=m.color?.clone()||new T.Color(.22,.23,.22);
 const v=o.geometry.attributes.color;
 if(v&&m.vertexColors){tmp.setRGB(0,0,0);let n=0;for(let j=0;j<v.count;j+=Math.max(1,Math.floor(v.count/48))){tmp.add(vertex.fromBufferAttribute(v,j));n++;}c.multiply(tmp.multiplyScalar(1/n));}
 return c;
}
function collect(group){
 const objects=[],terrain=[];group.updateMatrixWorld(true);
 group.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes.position||o.count===0)return;
  const m=Array.isArray(o.material)?o.material[0]:o.material,n=(o.name+' '+m?.name).toLowerCase();
  if(m?.transparent||m?.isMeshBasicMaterial||/foam|waterfall|ocean|puddle|ripple|water surface|glass|window|letter|hazard|contact|wind\s|racing line|kerb|road shoulder|roadside embankment|road deck|road ribbon|asphalt/.test(n))return;
  if(/terrain/.test(n)){terrain.push(o);return;}
  const botanical=/botan|tree|leaf|palm|foliage|canopy/.test(n),rock=/crag|rock|mesa|mountain|stone/.test(n);
  o.geometry.computeBoundingBox();
  for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
   if(o.isInstancedMesh){o.getMatrixAt(j,matrix);worldMat.multiplyMatrices(o.matrixWorld,matrix);}else worldMat.copy(o.matrixWorld);
   box.copy(o.geometry.boundingBox).applyMatrix4(worldMat);
   const x=(box.min.x+box.max.x)/2,y=(box.min.y+box.max.y)/2,z=(box.min.z+box.max.z)/2,rx=(box.max.x-box.min.x)/2,ry=(box.max.y-box.min.y)/2,rz=(box.max.z-box.min.z)/2;
   if(rx<.25||ry<.3||rz<.25||rx>27||rz>27||ry>35)continue;
   color.copy(surfaceColor(o,m));if(o.instanceColor){o.getColorAt(j,vertex);color.multiply(vertex);}
   objects.push({x,y,z,rx,ry,rz,color:color.toArray(),soft:botanical||rock,opacity:botanical?.72:.95});
  }
 });
 return {objects,terrain};
}
function gridFor(objects){
 const map=new Map(),cell=8,key=(x,z)=>x+','+z;
 for(const o of objects)for(let x=Math.floor((o.x-o.rx)/cell);x<=Math.floor((o.x+o.rx)/cell);x++)for(let z=Math.floor((o.z-o.rz)/cell);z<=Math.floor((o.z+o.rz)/cell);z++){const k=key(x,z);if(!map.has(k))map.set(k,[]);map.get(k).push(o);}
 return (x,z)=>map.get(key(Math.floor(x/cell),Math.floor(z/cell)))||[];
}
function terrainSampler(o,regular){
 if(!o)return null;
 const p=o.geometry.attributes.position,c=o.geometry.attributes.color;
 if(regular){const h=terrainHeightSampler(o),N=Math.round(Math.sqrt(p.count))-1,x0=p.getX(0),z0=p.getZ(0),dx=(p.getX(N)-x0)/N,dz=(p.getZ(p.count-1)-z0)/N,base=o.material.color?.toArray()||[1,1,1];return (x,z)=>{if(!h.within(x,z))return null;const i=Math.round(clamp((x-x0)/dx,0,N)),j=Math.round(clamp((z-z0)/dz,0,N)),k=j*(N+1)+i;return [h(x,z),c?[c.getX(k)*base[0],c.getY(k)*base[1],c.getZ(k)*base[2]]:base];};}
 // Rasterize actual authored terrain triangles to a 2 m offline height grid.
 const base=(Array.isArray(o.material)?o.material[0]:o.material).color?.toArray()||[1,1,1],cache=new Map(),index=o.geometry.index;
 const verts=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 for(let i=0;i<(index?.count||p.count);i+=3){
  const ids=[i,i+1,i+2].map(j=>index?index.getX(j):j);
  for(let j=0;j<3;j++)verts[j].fromBufferAttribute(p,ids[j]).applyMatrix4(o.matrixWorld);
  const [a,b,d]=verts,det=(b.z-d.z)*(a.x-d.x)+(d.x-b.x)*(a.z-d.z);if(Math.abs(det)<.00001)continue;
  const minX=Math.ceil(Math.min(a.x,b.x,d.x)/2),maxX=Math.floor(Math.max(a.x,b.x,d.x)/2),minZ=Math.ceil(Math.min(a.z,b.z,d.z)/2),maxZ=Math.floor(Math.max(a.z,b.z,d.z)/2);
  for(let xi=minX;xi<=maxX;xi++)for(let zi=minZ;zi<=maxZ;zi++){
   const x=xi*2,z=zi*2,k=xi+','+zi,u=((b.z-d.z)*(x-d.x)+(d.x-b.x)*(z-d.z))/det,v=((d.z-a.z)*(x-d.x)+(a.x-d.x)*(z-d.z))/det,w=1-u-v;
   if(Math.min(u,v,w)<-.00001)continue;const y=u*a.y+v*b.y+w*d.y;if(cache.has(k)&&cache.get(k)[0]>y)continue;
   cache.set(k,[y,c?[c.getX(ids[0])*base[0],c.getY(ids[0])*base[1],c.getZ(ids[0])*base[2]]:base]);
  }
 }
 return (x,z)=>cache.get(Math.round(x/2)+','+Math.round(z/2))||null;
}
function capture(track,objects,terrain){
 const grid=gridFor(objects),count=Math.max(32,Math.ceil(track.length/11)),a=new Uint8Array(count*24),road=track.gravel?[.22,.16,.095]:[.105,.108,.115];
 for(let i=0;i<count;i++){
  const s=track.samples[Math.floor(i*track.n/count)];
  for(let f=0;f<6;f++){
   const axis=new T.Vector3(...axes[f]),u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.8?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize(),v=new T.Vector3().crossVectors(axis,u),rgb=[0,0,0];let coverage=0;
   for(let k=0;k<9;k++){
    const ang=k*2.399963,rad=k===0?0:.73*Math.sqrt(k/8),d=axis.clone().addScaledVector(u,Math.cos(ang)*rad).addScaledVector(v,Math.sin(ang)*rad).normalize();
    let hit=null;for(let t=.7;t<=40;t+=t<5?.65:t<15?1.1:2.0){
     const x=s.x+t*d.x,y=s.y+1.35+t*d.y,z=s.z+t*d.z;
     if(d.y<-.24&&t<track.width*.49&&y<s.y+.06){hit={color:road,opacity:1};break;}
     for(const o of grid(x,z)){
      const X=(x-o.x)/o.rx,Y=(y-o.y)/o.ry,Z=(z-o.z)/o.rz;
      if(Math.abs(X)>1||Math.abs(Y)>1||Math.abs(Z)>1||(o.soft&&X*X+Y*Y+Z*Z>1))continue;
      hit=o;break;
     }
     if(hit)break;
     const g=terrain?.(x,z);if(g&&y<g[0]+.05){hit={color:g[1],opacity:1};break;}
    }
    if(hit){coverage+=hit.opacity;for(let j=0;j<3;j++)rgb[j]+=hit.color[j]*hit.opacity;}
   }
   const at=i*24+f*4;for(let c=0;c<3;c++)a[at+c]=Math.round(clamp(rgb[c]/Math.max(.001,coverage))*255);
   a[at+3]=Math.round(clamp(coverage/9)*255);
  }
 }
 return {count,data:Buffer.from(a).toString('base64')};
}
const fields=process.argv[2]?{...(await import('../src/local-reflection-fields.js')).LOCAL_REFLECTION_FIELDS}:{};
for(const spec of CIRCUITS){
 if(process.argv[2]&&spec.id!==process.argv[2])continue;
 let track,g,ground,objects;
 if(spec.id==='cascade'){
  track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('assets/hero/hero-route.json',root))));track.id='cascade';
  g=new T.Group();g.add(course,props);let c=collect(g);objects=c.objects;ground=terrainSampler(c.terrain[0],false);
  // Add the same authored botanical placements, using bounds of actual asset geometry.
  const meta=JSON.parse(fs.readFileSync(new URL('assets/runtime/hero-scene.json',root)));for(const [k,poses] of Object.entries(meta.trees)){
   const node=treesHigh.getObjectByName('Botanical-'+k);if(!node)continue;
   node.updateMatrixWorld(true);
   node.traverse(o=>{if(!o.isMesh||!/leaf/i.test(o.material?.name))return;
    o.geometry.computeBoundingBox();const c=surfaceColor(o,o.material).toArray();
    for(const p of poses){const obj=new T.Object3D();obj.position.set(...p.p);obj.rotation.y=-p.yaw;obj.scale.set(...p.s);obj.updateMatrix();box.copy(o.geometry.boundingBox).applyMatrix4(obj.matrix);objects.push({x:(box.min.x+box.max.x)/2,y:(box.min.y+box.max.y)/2,z:(box.min.z+box.max.z)/2,rx:(box.max.x-box.min.x)/2,ry:(box.max.y-box.min.y)/2,rz:(box.max.z-box.min.z)/2,color:c,soft:true,opacity:.72});}
   });
  }
 }else{
  track=makeCircuitRoute(spec);const scannedProps=await loadScannedPropKit(load,spec.biome),scene=new T.Scene(),w=createCircuitWorld(scene,track,spec,{mobile:false,landTextures,foliage:texture,treesHigh,treesFar,treesDistant,crags,scannedProps,skipLightingBake:true});
  ({objects}=collect(w.group));ground=terrainSampler(w.terrain,true);
 }
 const key=routeLightingKey(track,false);fields[spec.id]={key,...capture(track,objects,ground),objects:objects.length};
 console.log(spec.id,fields[spec.id].count,objects.length);
}
fs.writeFileSync(new URL('src/local-reflection-fields.js',root),'// Generated from production scenery and route geometry by tools/bake-local-reflections.mjs.\nexport const LOCAL_REFLECTION_FIELDS='+JSON.stringify(fields)+';\n');
