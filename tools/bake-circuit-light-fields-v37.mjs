// Bake exact deterministic generated route versions with the production
// botanical models, sculpted rocks and licensed original static prop kits.
// Run: node tools/bake-circuit-light-fields-v37.mjs
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installGltfDiagnosticImages} from './gltf-diagnostic-images.mjs';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
import {bakeCircuitLighting,routeLightingKey} from '../src/circuit-baked-light.js';
import {loadScannedPropKit} from '../src/scanned-props-v32.js';
installGltfDiagnosticImages();
const root=new URL('../',import.meta.url),load=async name=>{
 const b=fs.readFileSync(new URL('assets/runtime/'+name,root));return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;
};
const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical.glb','hero-botanical-far.glb','hero-botanical-distant.glb','crag-variants.glb'].map(load));
const texture=new T.Texture(),landTextures=Object.fromEntries(['rock','grass','sand','biomeBase','biomeAccent','plaster','roof','pavers','wood','woodNormal','woodArm','metal','metalNormal','metalArm','brick','brickNormal','brickArm','brickAlt','brickAltNormal','brickAltArm','stone','stoneNormal','stoneArm'].map(k=>[k,texture]));
const stats=[],result={};
function encode(a){
 // Reorder RGBA into channel planes, then lossless PackBits literal/run
 // tokens. No runtime decompression libraries or network roundtrip.
 const b=new Uint8Array(a.length);for(let i=0;i<a.length;i++)b[(i%4)*(a.length/4)+(i>>2)]=a[i];
 const out=[];for(let i=0;i<b.length;){
  let r=1;while(i+r<b.length&&r<128&&b[i+r]===b[i])r++;
  if(r>=3){out.push(127+r,b[i]);i+=r;continue;}
  const start=i;i+=r;while(i<b.length&&i-start<128){let k=1;while(i+k<b.length&&k<3&&b[i+k]===b[i])k++;if(k>=3||i-start+k>128)break;i+=k;}
  out.push(i-start-1,...b.slice(start,i));
 }return Buffer.from(out).toString('base64');
}
for(const s of CIRCUITS.slice(1)){
 if(process.argv[2]&&s.id!==process.argv[2])continue;
 const scannedProps=await loadScannedPropKit(load,s.biome),track=makeCircuitRoute(s);
 for(const mobile of [true,false]){
  const start=performance.now(),scene=new T.Scene(),world=createCircuitWorld(scene,track,s,{mobile,landTextures,foliage:texture,treesHigh,treesFar,treesDistant,crags,scannedProps,skipLightingBake:true});
  const d=bakeCircuitLighting(world.group,track,world.terrain,terrainHeightSampler(world.terrain)),key=routeLightingKey(track,mobile);
  const {road,land,...other}=d;result[key]={...other,road:encode(road),land:encode(land)};
  const summary=(a,i)=>{let min=255,sum=0,covered=0;for(let j=i;j<a.length;j+=4){let x=a[j];min=Math.min(min,x);sum+=x;covered+=x<235?1:0;}return {min,mean:sum/(a.length/4),covered};};
  const row={key,occluders:d.occluders,roadAO:summary(road,0),roadSun:summary(road,1),groundAO:summary(land,0),groundSun:summary(land,1),bytes:result[key].road.length+result[key].land.length,ms:Math.round(performance.now()-start)};stats.push(row);console.log(JSON.stringify(row));
 }
}
fs.mkdirSync(new URL('assets/pbr/circuit-light-v37/',root),{recursive:true});
for(const [key,field] of Object.entries(result)){const [id,profile]=key.split(':');fs.writeFileSync(new URL('assets/pbr/circuit-light-v37/'+id+'-'+profile+'.json',root),JSON.stringify({key,field})+'\n');}
const report=new URL('assets/pbr/circuit-light-fields-v37-report.json',root);
const previous=process.argv[2]&&fs.existsSync(report)?JSON.parse(fs.readFileSync(report,'utf8')):[];
fs.writeFileSync(report,JSON.stringify([...previous.filter(row=>!row.key.startsWith(process.argv[2]+':')),...stats],null,2)+'\n');
