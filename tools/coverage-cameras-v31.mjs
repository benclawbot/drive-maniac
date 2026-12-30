// Deterministic actual-scene coverage export, not a replacement game renderer.
// Run against V30 or V31 using the same camera samples, real GLB assets,
// actual world creation and LOD updater. Meshes/matrices are written losslessly
// for GLES depth-tested diagnostic rasterization by coverage-raster-v31.py.
import fs from 'node:fs';
import path from 'node:path';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installGltfDiagnosticImages} from './gltf-diagnostic-images.mjs';
installGltfDiagnosticImages();
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {createCircuitLife} from '../src/circuit-life.js';
import {planCircuitSurfaces} from '../src/circuit-surfaces.js';
import {planCircuitHazards,createCircuitHazards} from '../src/circuit-hazards.js';
import {createRoundedKerbs} from '../src/rounded-kerbs.js';
import {createTrackDressing} from '../src/track-dressing.js';
import {createRace,routePose,stepRace} from '../src/race-engine.js';
import {startingCameraPose,CHASE_DISTANCE,startDistance} from '../src/mobile-controls.js';
import {CAMERA_FOV,CAMERA_TARGET_HEIGHT,SmoothOrbit,previewFov} from '../src/camera-follow.js';
import {roadQuaternion,sprungQuaternion,sprungOrigin} from '../src/vehicle-presentation.js';
import {createBridgeFootprint} from '../src/bridge-visibility.js';
import * as resolutionModule from '../src/render-resolution.js';
const {resolutionLimits,playerLod}=resolutionModule;
const horizonModule=await import('../src/circuit-horizon.js').catch(()=>null),occlusionModule=await import('../src/scenery-occlusion.js').catch(()=>null),landModule=await import('../src/land-material.js'),scannedPropsModule=await import('../src/scanned-props-v32.js').catch(()=>null);
const output=path.resolve(process.argv[2]||'/tmp/dm31-coverage'),selected=process.argv.slice(3);
fs.mkdirSync(output,{recursive:true});
const loader=new GLTFLoader();
async function model(name){const b=fs.readFileSync(new URL('../assets/runtime/'+name+'.glb',import.meta.url));return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
const [treesHigh,treesFar,treesDistant,crags,carHigh,carFar,carMedium,carDistant]=await Promise.all(['hero-botanical','hero-botanical-far','hero-botanical-distant','crag-variants','gt3-high','gt3-far','gt3-medium','gt3-distant'].map(model));
const tx=()=>new T.Texture(),foliage=tx(),landTextures=Object.fromEntries(['rock','grass','sand','detail','erosion','biomeBase','biomeAccent','plaster','roof','pavers','wood','woodNormal','woodArm','metal','metalNormal','metalArm','brick','brickNormal','brickArm','brickAlt','brickAltNormal','brickAltArm','stone','stoneNormal','stoneArm'].map(k=>[k,tx()])),scan={map:tx(),normalMap:tx(),roughnessMap:tx()},roadProbe={field:tx(),detail:tx()};
const classLegend={0:'sky',1:'terrain/bare',2:'drivable road/kerbs',3:'water',4:'trees and canopies',5:'structures and trackside life',6:'rocks and stonework',7:'groundcover, crops and shrubs',8:'car'};
// Preserve the original mobile diagnostic by default; run the same station
// sweep with the desktop/camera/geometry profile when requested.
const mobile=process.env.DM_COVERAGE_PROFILE!=='desktop',viewport=mobile?[390,844,3]:[1920,1080,1],aspect=viewport[0]/viewport[1],renderHeight=viewport[1]*resolutionLimits(...viewport,mobile,'auto').start,colors=[0xe51b24,0x20a8bc,0xfac52e,0x348e5d,0x765cc0];
const dummy=new T.Object3D(),tmp=new T.Matrix4(),p3=new T.Vector3(),q1=new T.Quaternion(),q2=new T.Quaternion(),center=new T.Vector3(),box=new T.Box3();
const mod=(x,n)=>((x%n)+n)%n;
const solid=kind=>[4,5,6,7].includes(kind);
function classify(o,m){
 const n=(o.name+' '+m.name).toLowerCase();
 if(o.userData.coverageCar||o.parent?.userData.coverageCar||/runtime (scarlet|restored|window|aero|interior|dark|lamp|headlamp|red optical|radiator|gunmetal|machined|brake)/.test(n))return 8;
 if(/route-conforming|continuous terrain horizon|layered terrain vertex|embankment closure|ground contact occlusion|scenic side paths/.test(n))return 1;
 if(/drivable closed course|road deck|scanned asphalt|scanned loose gravel|road shoulder|painted kerb|crest warning|stunt ramp edge|circuit hazard|road paint|start.?finish|starting line|grid markers|road pools|rubber strips|kerb red|kerb ivory|road barrier|tyre barrier/.test(n))return 2;
 if(/animated water|ocean|waterfall|shoreline foam|spillway foam|plunge pool/.test(n)&&!/rock|stone|boulder|pier/.test(n))return 3;
 if(/circuit botanical|far .* grove|tree trunk|crown|canop|pine foliage|bark|palm frond|branch leaf|alpine bough/.test(n)&&!/groundcover|parasol|resort canopy/.test(n))return 4;
 if(/groundcover|wildflower|grass|crop|trellis|short shrub|ferns|hedge|leaf litter|reed|flower|bush|understory|meadow|sunflower|vine row|vine foliage/.test(n)&&!/circuit botanical/.test(n))return 7;
 if(/crag|rock|stone|boulder|mesa/.test(n)&&!/wall|building|house|villa|bridge|pillar|pier|fence/.test(n))return 6;
 return 5;
}
// Strict drivable lane intersection check against actual surface. We report
// vertex penetrations on scenery only, not a broad bounding-box collision.
function roadIndex(track){
 const cell=12,half=track.width*.5-.25,grid=new Map(),key=(x,z)=>x+','+z;
 for(let i=0;i<track.n;i++){const a=track.samples[i],b=track.samples[(i+1)%track.n];
  for(let x=Math.floor((Math.min(a.x,b.x)-half)/cell);x<=Math.floor((Math.max(a.x,b.x)+half)/cell);x++)
   for(let z=Math.floor((Math.min(a.z,b.z)-half)/cell);z<=Math.floor((Math.max(a.z,b.z)+half)/cell);z++){
    const k=key(x,z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push([a,b,i]);
   }
 }
 function candidates(bb){const result=new Set();for(let x=Math.floor(bb.min.x/cell);x<=Math.floor(bb.max.x/cell);x++)for(let z=Math.floor(bb.min.z/cell);z<=Math.floor(bb.max.z/cell);z++)for(const a of grid.get(key(x,z))||[])result.add(a);return result;}
 function point(x,y,z){for(const [a,b,i] of grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))||[]){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/Math.max(1e-7,dx*dx+dz*dz))),px=a.x+t*dx,pz=a.z+t*dz,l=(x-px)*a.nx+(z-pz)*a.nz,ry=a.y+(b.y-a.y)*t+l*(a.bank+(b.bank-a.bank)*t);
  if(Math.hypot(x-px,z-pz)<half&&y>ry+.03&&y<ry+1.48)return i;
 }return -1;}
 return {point,candidates};
}
function auditScenery(world,track,{idx=roadIndex(track),dynamicOnly=false}={}){
 const hits=[],mat=new T.Matrix4(),worldMat=new T.Matrix4(),bb=new T.Box3(),v=new T.Vector3();
 let checked=0,objects=0;
 world.group.updateMatrixWorld(true);
 world.group.traverseVisible(o=>{
  if(!o.isMesh||Array.isArray(o.material)||!o.geometry.attributes.position||!solid(classify(o,o.material)))return;
  if(dynamicOnly&&!(o.isInstancedMesh&&o.instanceMatrix.usage===T.DynamicDrawUsage))return;
  // Near-road intentional signage/guard devices are not dense scenery.
  if(/yellow crest|stunt|sign|gantry|race marker|bridge|roadside embankment/i.test(o.name))return;
  const geom=o.geometry,attr=geom.attributes.position;geom.computeBoundingBox();
  for(let j=0,count=o.isInstancedMesh?o.count:1;j<count;j++){
   if(o.isInstancedMesh){o.getMatrixAt(j,mat);worldMat.multiplyMatrices(o.matrixWorld,mat);}else worldMat.copy(o.matrixWorld);
   bb.copy(geom.boundingBox).applyMatrix4(worldMat);objects++;if(!idx.candidates(bb).size)continue;
   let at=-1;for(let k=0;k<attr.count;k++){v.fromBufferAttribute(attr,k).applyMatrix4(worldMat);checked++;at=idx.point(v.x,v.y,v.z);if(at>=0)break;}
   if(at>=0)hits.push({mesh:o.name,instance:j,station:at,vertex:v.toArray()});
  }
 });return {objects,checkedVertices:checked,hits};
}
function writeBuffer(chunks,typed){const offset=chunks.bytes;const bytes=Buffer.from(typed.buffer,typed.byteOffset,typed.byteLength);chunks.list.push(bytes);chunks.bytes+=bytes.length;return offset;}
function sceneExporter(out){
 const chunks={list:[],bytes:0},geos=[],geoMap=new Map(),frames=[];
 function geometry(g){if(geoMap.has(g.uuid))return geoMap.get(g.uuid);
  const a=g.attributes,p=a.position,n=a.normal,c=a.color,u=a.uv,v=new Float32Array(p.count*11);
  for(let i=0;i<p.count;i++){const k=i*11;v[k]=p.getX(i);v[k+1]=p.getY(i);v[k+2]=p.getZ(i);v[k+3]=n?n.getX(i):0;v[k+4]=n?n.getY(i):1;v[k+5]=n?n.getZ(i):0;v[k+6]=c?c.getX(i):1;v[k+7]=c?c.getY(i):1;v[k+8]=c?c.getZ(i):1;v[k+9]=u?u.getX(i):0;v[k+10]=u?u.getY(i):0;}
  const indices=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
  const id=geos.length;geoMap.set(g.uuid,id);geos.push({vertex:writeBuffer(chunks,v),vertices:p.count,index:writeBuffer(chunks,indices),indices:indices.length});return id;
 }
 function frame({scene,cam,player,station,view,track,world,extra}){
  scene.updateMatrixWorld(true);cam.updateMatrixWorld();const pv=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),frustum=new T.Frustum().setFromProjectionMatrix(pv),draws=[];
  let triangles=0,sceneryTriangles=0,sceneryDraws=0,sceneryInstances=0;
  scene.traverseVisible(o=>{
   if(!o.isMesh||!o.geometry?.attributes.position?.count||o.isInstancedMesh&&!o.count||/procedural angular sky/i.test(o.name))return;
   if(o.frustumCulled&&!frustum.intersectsObject(o))return;
   const g=o.geometry,actualCount=o.isInstancedMesh?o.count:1,id=geometry(g);
   const mat=new Float32Array(actualCount*19);
   for(let i=0;i<actualCount;i++){
    if(o.isInstancedMesh){o.getMatrixAt(i,tmp);dummy.matrix.multiplyMatrices(o.matrixWorld,tmp);}else dummy.matrix.copy(o.matrixWorld);
    const k=i*19;mat.set(dummy.matrix.elements,k);
    mat[k+16]=o.instanceColor?o.instanceColor.getX(i):1;mat[k+17]=o.instanceColor?o.instanceColor.getY(i):1;mat[k+18]=o.instanceColor?o.instanceColor.getZ(i):1;
   }
   const offset=writeBuffer(chunks,mat),groups=Array.isArray(o.material)?g.groups:[{start:0,count:geos[id].indices,materialIndex:0}],materials=Array.isArray(o.material)?o.material:[o.material];
   for(const group of groups){
    const m=materials[group.materialIndex];if(!m||!m.visible||m.opacity===0)continue;
    const start=Math.max(group.start,g.drawRange.start||0),end=Math.min(group.start+group.count,g.drawRange.start+g.drawRange.count,geos[id].indices),count=Math.max(0,end-start);if(count<3)continue;
    const kind=classify(o,m),tri=count/3*actualCount,color=m.color?.toArray()||[.6,.6,.6];
    draws.push({geometry:id,offset,instances:actualCount,start,count,color,kind,side:m.side,vertexColor:!!m.vertexColors,leafAtlas:m.map===foliage,terrainScan:/route-conforming|continuous terrain horizon/i.test(o.name),guardEligible:!!m.userData?.dmSceneryInstalled,asphalt:m.map===scan.map&&/scanned asphalt/i.test(m.name),gravel:/scanned loose gravel/i.test(m.name),alpha:m.alphaTest||0});
    triangles+=tri;if(solid(kind)){sceneryTriangles+=tri;sceneryDraws++;sceneryInstances+=actualCount;}
   }
  });
  const carDraws=new Set(draws.filter(d=>d.kind===8).map(d=>[d.geometry,d.start,d.count].join(':'))).size,actualDrawEstimate=draws.filter(d=>d.kind!==8).length+carDraws;
  frames.push({station,view,eye:cam.position.toArray(),viewMatrix:cam.matrixWorldInverse.elements,target:[player.x,player.y+CAMERA_TARGET_HEIGHT,player.z],pv:pv.elements,draws,triangles,drawCalls:actualDrawEstimate,diagnosticDrawCalls:draws.length,sceneryTriangles,sceneryDraws,sceneryInstances,stats:world.stats,...extra});
 }
 return {frame,finish(meta){fs.writeFileSync(out+'.bin',Buffer.concat(chunks.list,chunks.bytes));fs.writeFileSync(out+'.json',JSON.stringify({...meta,classLegend,geos,frames}));}};
}
function carSet(scene){
 const sources=[carHigh,carFar,carMedium,carDistant],groups=Array.from({length:5},(_,i)=>{
  return sources.map((src,k)=>{const o=src.clone(true);o.name='Diagnostic actual Porsche GT3 '+i; o.userData.coverageCar=true;o.scale.setScalar(.84);o.traverse(m=>{if(m.isMesh){m.userData.coverageCar=true;m.material=m.material.clone();if(/livery/i.test(m.material.name))m.material.color.setHex(colors[i]);}});scene.add(o);return o;});
 });
 return function place(cars,cam){
  for(let i=0;i<cars.length;i++){
   const c=cars[i],dx=c.x-cam.position.x,dy=c.y-cam.position.y,dz=c.z-cam.position.z,dist=Math.hypot(dx,dy,dz),px=(i===0||!mobile?renderHeight:Math.min(renderHeight,viewport[1]))*3.8/(2*Math.tan(T.MathUtils.degToRad(cam.fov*.5))*Math.max(.01,dist));
   // V36 baseline can run this same script without the V37 helper. Each
   // independent camera starts from no prior LOD, just as a fresh replay cut.
   let lod=resolutionModule.vehicleLod?resolutionModule.vehicleLod(px,undefined,i===0):px>185?'high':px>136?'far':px>85?'medium':'distant';if(i===0)lod=playerLod(lod,px);
   let selected=lod==='high'?0:lod==='far'?1:lod==='medium'?2:3;
   for(let k=0;k<4;k++){const o=groups[i][k];o.visible=k===selected;if(!o.visible)continue;roadQuaternion(c,q1);sprungQuaternion(c,q1,q2);sprungOrigin(c,q1,q2,p3);o.position.copy(p3);o.quaternion.copy(q2);}
  }
 };
}
globalThis.document={createElement(){return {width:1024,height:128,getContext(){return {fillRect(){},fillText(){}};}};}};
for(const spec of CIRCUITS.slice(1).filter(s=>!selected.length||selected.includes(s.id))){
 const started=performance.now(),track=makeCircuitRoute(spec),scene=new T.Scene();
 track.name=spec.name;track.surfaceSectors=planCircuitSurfaces(track,spec);track.hazards=planCircuitHazards(track,spec);
 const scannedProps=await scannedPropsModule?.loadScannedPropKit(file=>model(file.replace(/\.glb$/,'')),spec.biome);
 const world=createCircuitWorld(scene,track,spec,{scan,landTextures,roadProbe,foliage,treesHigh,treesFar,treesDistant,crags,mobile,scannedProps});
 const audit=auditScenery(world,track),dynamicAudit={samples:0,objects:0,checkedVertices:0,hits:[]},roadAuditIndex=roadIndex(track),horizon=horizonModule?.createCircuitHorizon(scene,track,spec,{terrain:world.terrain,bounds:world.bounds,landTextures,mobile});createRoundedKerbs(scene,track);createTrackDressing(scene,track);createCircuitHazards(scene,track,spec);const life=createCircuitLife(scene,track,spec,{mobile});const place=carSet(scene),occlusion=occlusionModule?.createSceneryOcclusion(scene,track);
 const footprint=createBridgeFootprint(track),race=createRace(track,{count:5}),start=startingCameraPose(race.cars[0],aspect);
 const epi=[...Array.from({length:25},(_,i)=>({station:i*track.n/25,view:'fixed-start',k:i})),...[140,160,180].map((station,k)=>({station,view:'fixed-start',k:25+k})),...Array.from({length:25},(_,i)=>({station:i*track.n/25,view:'angled-closer',k:28+i}))];
 if(spec.id==='vineyard'){for(let i=0;i<288;i++)stepRace(race,{},1/60,{autopilot:true});epi.push({station:race.cars[0].progress,view:'simulation-4.8s',k:53,actualRace:race});}
 const ex=sceneExporter(path.join(output,spec.id)),maxDist=Math.max(420,Math.max(world.bounds.rx*2+30,world.bounds.rz*2+30)*2.4,horizon?.recommendedFar||0);
 for(const e of epi){
  const p=routePose(track,e.station,-.75),speed=15,player=e.actualRace?.cars[0]||{...p,id:0,progress:e.station,lateral:-.75,vx:Math.sin(p.yaw)*speed,vz:Math.cos(p.yaw)*speed,steer:0};
  const others=e.actualRace?.cars||[player,...Array.from({length:4},(_,i)=>{const j=mod(e.station-(i+1)*5/track.length*track.n,track.n),q=routePose(track,j,i%2?1.4:-1.7);return {...q,id:i+1,progress:j,vx:Math.sin(q.yaw)*speed,vz:Math.cos(q.yaw)*speed};})];
  const orb=new SmoothOrbit();orb.reset(e.view==='angled-closer'?player.yaw+Math.PI+.63:start.yaw,e.view==='angled-closer'?.82:start.elevation,start.distance*(e.view==='angled-closer'?.86:1));
  center.set(player.x,player.y+CAMERA_TARGET_HEIGHT,player.z);const pos=orb.position(center,CHASE_DISTANCE);
  const d=CHASE_DISTANCE*orb.distance,cam=new T.PerspectiveCamera(CAMERA_FOV,aspect,.15,maxDist);
  cam.position.set(pos.x,pos.y,pos.z);cam.lookAt(center);cam.fov=previewFov(track,player,orb,d,aspect,startDistance(aspect));cam.updateProjectionMatrix();cam.updateMatrixWorld();
  world.update(e.k*.25,cam);const da=auditScenery(world,track,{idx:roadAuditIndex,dynamicOnly:true});dynamicAudit.samples++;dynamicAudit.objects+=da.objects;dynamicAudit.checkedVertices+=da.checkedVertices;dynamicAudit.hits.push(...da.hits.map(h=>({...h,cameraStation:e.station,view:e.view})));life.update(e.k*.25);horizon?.update(e.k*.25,cam);place(others,cam);
  occlusion?.update(cam,player,1,true);const guard=occlusion?Object.fromEntries(Object.entries(occlusion.uniforms).map(([k,u])=>[k,Array.isArray(u.value)?u.value.map(v=>v.toArray()):u.value?.toArray?u.value.toArray():u.value])):null;
  ex.frame({scene,cam,player,station:e.station,view:e.view,track,world,extra:{underBridge:!!footprint.above(player),simulatedSeconds:e.actualRace?.time||null,guard}});
 }
 ex.finish({id:spec.id,name:spec.name,length:track.length,n:track.n,weather:spec.weather,profile:mobile?'mobile':'desktop',aspect,estimatedRenderHeight:renderHeight,biomeScans:landModule.BIOME_SCANS?.[spec.biome]?.map(k=>'ground-v31/'+k+'.jpg')||['meadow-original.jpg','cliff-stone-original.jpg'],audit,dynamicAudit,notes:'Actual geometry + material colors, fixed camera/LOD poses. No full game shader lighting, shadows, water shaders, procedural sky, post processing or bridge cutaway; actual V31 scenery cutaway is applied in diagnostic. Native metric excludes underpass frames. Draw counts batch equivalent car geometries, other effects/shadow/post passes omitted; duplicate mesh instances may represent one object.'});
 console.log(spec.id,epi.length+' cameras',Math.round(performance.now()-started)+'ms',JSON.stringify({audit:{objects:audit.objects,hits:audit.hits.length},dynamicAudit:{samples:dynamicAudit.samples,objects:dynamicAudit.objects,hits:dynamicAudit.hits.length},firstHits:[...audit.hits,...dynamicAudit.hits].slice(0,4)}));
}
