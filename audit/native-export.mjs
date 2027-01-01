import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installGltfDiagnosticImages} from '../tools/gltf-diagnostic-images.mjs';
installGltfDiagnosticImages();
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
import {routePose} from '../src/race-engine.js';
const loader=new GLTFLoader(),path=process.argv[2]||'audit/native-data';
fs.mkdirSync(path,{recursive:true});
async function model(name){const b=fs.readFileSync(new URL('../assets/runtime/'+name+'.glb',import.meta.url));return (await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}
const [treesHigh,treesFar,treesDistant,crags]=await Promise.all(['hero-botanical','hero-botanical-far','hero-botanical-distant','crag-variants'].map(model));
const tx=()=>new T.Texture(),foliage=tx(),landTextures=Object.fromEntries(['rock','grass','sand','detail','erosion','biomeBase','biomeAccent','plaster','roof','pavers','wood','brick','brickAlt','metal','stone'].flatMap(k=>[[k,tx()],[k+'Normal',tx()],[k+'Arm',tx()],[k+'Relief',tx()]])),scan={map:tx(),normalMap:tx(),roughnessMap:tx()},roadProbe={field:tx(),detail:tx()};
const spec=CIRCUITS.find(s=>s.id==='neon'),scene=new T.Scene(),track=makeCircuitRoute(spec),world=createCircuitWorld(scene,track,spec,{scan,landTextures,foliage,roadProbe,treesHigh,treesFar,treesDistant,crags,skipLightingBake:true}),c=world.staticCulling;
const sun=new T.DirectionalLight();sun.castShadow=true;Object.assign(sun.shadow.camera,{near:1,far:220,left:-35,right:35,bottom:-35,top:35});sun.shadow.camera.updateProjectionMatrix();scene.add(sun,sun.target);
scene.updateMatrixWorld(true);
const data=[],manifest={batches:[],frames:[]};let offset=0;
function bin(a){const start=offset,b=Buffer.from(a.buffer,a.byteOffset,a.byteLength);data.push(b);offset+=b.length;return start;}
const m=new T.Matrix4();
function pack(b,current=false){const n=current?b.o.count:b.n,a=new Float32Array(n*19);
 for(let i=0;i<n;i++){const source=current?b.o.instanceMatrix.array:b.source,color=current?b.o.instanceColor?.array:b.colors;m.fromArray(source,i*16).premultiply(b.o.matrixWorld);a.set(m.elements,i*19);a.set(color?color.subarray(i*3,i*3+3):[1,1,1],i*19+16);}
 return {offset:bin(a),count:n};}
for(const b of c.batches){const g=b.o.geometry,p=g.attributes.position,n=g.attributes.normal,v=new Float32Array(p.count*6);for(let i=0;i<p.count;i++)v.set([p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)],i*6);const index=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
 manifest.batches.push({name:b.o.name,vertices:bin(v),vertexCount:p.count,indices:bin(index),indexCount:index.length,source:pack(b),shadow:b.o.castShadow});
}
for(const [i,station] of [0,130,315,610,805,924].entries()){
 const p=routePose(track,station),cam=new T.PerspectiveCamera(i%2?62:47,16/9,.15,420),center=new T.Vector3(p.x,p.y+.76,p.z),az=i%2?p.yaw+Math.PI:.52,d=i===5?44:22,elev=i%2?.655:1.03;
 cam.position.copy(center).add(new T.Vector3(Math.sin(az)*Math.cos(elev)*d,Math.sin(elev)*d,Math.cos(az)*Math.cos(elev)*d));cam.lookAt(center);cam.updateMatrixWorld(true);
 sun.target.position.copy(center);sun.position.copy(center).add(new T.Vector3(-80,46,39));scene.updateMatrixWorld(true);const renderShadow=i===2||i===4;
 c.update(cam,{shadowMap:{enabled:true,autoUpdate:false,needsUpdate:renderShadow,type:T.PCFShadowMap}});
 let vp=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),f=new T.Frustum().setFromProjectionMatrix(vp),shadowCam=sun.shadow.camera,shadowVP=new T.Matrix4().multiplyMatrices(shadowCam.projectionMatrix,shadowCam.matrixWorldInverse);
 const candidate=c.batches.map(b=>pack(b,true));
 manifest.frames.push({station,kind:'camera',vp:vp.elements,orig:c.batches.map(b=>f.intersectsObject(b.o)),candidate});
 if(renderShadow){const f=sun.shadow.getFrustum();manifest.frames.push({station,kind:'shadow',vp:shadowVP.elements,orig:c.batches.map(b=>b.o.castShadow&&f.intersectsObject(b.o)),candidate});}
}
fs.writeFileSync(path+'/buffers.bin',Buffer.concat(data));fs.writeFileSync(path+'/manifest.json',JSON.stringify(manifest));console.log('wrote',path,manifest.batches.length,manifest.frames.length,offset);
