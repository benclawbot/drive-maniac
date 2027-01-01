import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installGltfDiagnosticImages} from '../tools/gltf-diagnostic-images.mjs';
installGltfDiagnosticImages();
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {routePose} from '../src/race-engine.js';
import {startingCameraPose,CHASE_DISTANCE,startDistance} from '../src/mobile-controls.js';
import {SmoothOrbit, CAMERA_FOV, CAMERA_TARGET_HEIGHT} from '../src/camera-follow.js';
const loader=new GLTFLoader();
async function model(name){const b=fs.readFileSync(new URL('../assets/runtime/'+name+'.glb',import.meta.url));return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical','hero-botanical-far','hero-botanical-distant','crag-variants'].map(model));
const tx=()=>new T.Texture(),foliage=tx(),landTextures=Object.fromEntries(['rock','grass','sand','detail','erosion','biomeBase','biomeAccent','plaster','roof','pavers','wood','brick','brickAlt','metal','stone'].flatMap(k=>[[k,tx()],[k+'Normal',tx()],[k+'Arm',tx()],[k+'Relief',tx()]])),scan={map:tx(),normalMap:tx(),roughnessMap:tx()},roadProbe={field:tx(),detail:tx()};
const spec=CIRCUITS.find(s=>s.id===process.argv[2]),mobile=process.argv[3]==='mobile',scene=new T.Scene(),track=makeCircuitRoute(spec);
const w=createCircuitWorld(scene,track,spec,{scan,landTextures,foliage,roadProbe,treesHigh,treesFar,treesDistant,crags,mobile,skipLightingBake:true});
scene.updateMatrixWorld(true);
const tris=o=>(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);
const meshes=[];scene.traverse(o=>{if(o.isMesh)meshes.push(o)});
const category=o=>o.name.startsWith('Circuit details ')?o.name:'other:'+o.name;
const initial=new Map();for(const o of meshes){let a=initial.get(category(o))||[0,0,0];a[0]++;a[1]+=tris(o);a[2]+=o.count||0;initial.set(category(o),a);}
console.log('nominal', [...initial].sort((a,b)=>b[1][1]-a[1][1]).slice(0,30));
const cpu=[],stateRows=[];const frustum=new T.Frustum(),pv=new T.Matrix4(),center=new T.Vector3(),cam=new T.PerspectiveCamera(CAMERA_FOV,mobile?390/844:1920/1080,.15,1000),orbit=new SmoothOrbit(),stats=[],map=new Map();
for(let i=0;i<track.n;i+=10){const p=routePose(track,i);for(const [yaw,elev,zoom] of [[p.yaw+Math.PI,.75,startDistance(cam.aspect)/CHASE_DISTANCE],[.52,1.03,1],[p.yaw+1.5,.655,1.3],[p.yaw+Math.PI,1.15,2]]){
 const d=CHASE_DISTANCE*zoom;orbit.reset(yaw,elev,zoom);center.set(p.x,p.y+CAMERA_TARGET_HEIGHT,p.z);const c=orbit.position(center,CHASE_DISTANCE);cam.position.set(c.x,c.y,c.z);cam.lookAt(center);cam.updateMatrixWorld(true);
 w.update((i*4+stats.length)*.12,cam);scene.updateMatrixWorld(true);const ts=performance.now();w.staticCulling.update(cam,{shadowMap:{enabled:false}});cpu.push(performance.now()-ts);stateRows.push({...w.staticCulling.state});pv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
 let count=0,sum=0;
 scene.traverseVisible(o=>{if(!o.isMesh||o.isInstancedMesh&&!o.count||o.frustumCulled&&!frustum.intersectsObject(o))return;
 const t=tris(o);count++;sum+=t;let a=map.get(category(o))||[0,0];a[0]+=1;a[1]+=t;map.set(category(o),a);});stats.push([count,sum]);}
}
const mean=i=>stats.reduce((s,a)=>s+a[i],0)/stats.length;console.log('means', stats.length,mean(0),mean(1),'p95',stats.map(x=>x[0]).sort((a,b)=>a-b)[Math.floor(stats.length*.95)],stats.map(x=>x[1]).sort((a,b)=>a-b)[Math.floor(stats.length*.95)]);
console.log('mean top', [...map].sort((a,b)=>b[1][1]-a[1][1]).slice(0,25).map(([n,[d,t]])=>[n,d/stats.length,t/stats.length]));

console.log('culling CPU mean,median,p95',cpu.reduce((a,b)=>a+b)/cpu.length,cpu.sort((a,b)=>a-b)[Math.floor(cpu.length*.50)],cpu[Math.floor(cpu.length*.95)],'states',stateRows[0],stateRows.at(-1));
