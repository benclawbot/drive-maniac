import fs from 'node:fs';
import * as T from 'three';
import {leafCards,leafMaterial} from '../src/foliage.js';
import {makeNatureMotion} from '../src/nature-motion.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose,rampElevation,inJumpGap} from '../src/race-engine.js';
import {createBridgeVisibility,createBridgeFootprint,guardProjection,guardCoverage,sceneryNearCoverage} from '../src/bridge-visibility.js';

const readJSON=name=>JSON.parse(fs.readFileSync(new URL('../assets/'+name,import.meta.url)));
const tr=prepareHeroRoute(readJSON('hero/hero-route.json')),meta=readJSON('runtime/hero-scene.json');
const gate=createBridgeFootprint(tr);
function actualLeafGeometry(){
 const b=fs.readFileSync(new URL('../assets/runtime/hero-botanical.glb',import.meta.url));
 const length=b.readUInt32LE(12),data=JSON.parse(b.subarray(20,20+length)),start=28+length;
 const pieces=new Map();
 for(const node of data.nodes){
  const id=node.name.match(/^Botanical-(\d+)$/)?.[1];if(id===undefined)continue;
  const primitive=data.meshes[node.mesh].primitives.find(p=>data.materials[p.material].name.includes('Leaf shade'));
  const a=data.accessors[primitive.attributes.POSITION],v=data.bufferViews[a.bufferView],offset=start+(a.byteOffset||0)+(v.byteOffset||0),ar=new Float32Array(a.count*3);
  for(let row=0;row<a.count;row++)for(let k=0;k<3;k++)ar[row*3+k]=b.readFloatLE(offset+row*(v.byteStride||12)+k*4);
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(ar,3));
  const cards=leafCards(geom,.054,1541+Number(id));cards.computeBoundingBox();
  pieces.set(id,cards);
 }return pieces;
}
const geoms=actualLeafGeometry(),forest=[];
for(const [species,poses] of Object.entries(meta.trees)){
 const geo=geoms.get(species);
 for(const pose of poses){
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}));mesh.position.fromArray(pose.p);mesh.scale.fromArray(pose.s);mesh.rotation.y=-pose.yaw;mesh.updateMatrixWorld(true);
  forest.push({mesh,species,box:geo.boundingBox.clone().applyMatrix4(mesh.matrixWorld)});
 }
}
function cameraAt(i,angle,elev,distance,aspect=1.628){
 const q=routePose(tr,i,0),p={...q,y:q.y+(tr.stuntGap?rampElevation(i):0),progress:i};
 const c=new T.PerspectiveCamera(47,aspect,.15,420),target=new T.Vector3(p.x,p.y+.76,p.z);
 c.position.copy(target).add(new T.Vector3(distance*Math.cos(elev)*Math.sin(angle),distance*Math.sin(elev),distance*Math.cos(elev)*Math.cos(angle)));
 c.lookAt(target);c.updateMatrixWorld(true);return {p,c,target};
}

const station=Number(process.argv[2]||325),heading=Number(process.argv[3]||Math.PI),{p,c,target}=cameraAt(station,heading,Number(process.env.VIS_ELEV||.655),Number(process.env.VIS_DISTANCE||22),Number(process.argv[4]||960/540));
const root=new T.Group(),material=new T.MeshStandardMaterial({name:'Leaf shade 4'});root.add(new T.Mesh(geoms.get('4'),material));
const bridge=createBridgeVisibility(root,tr);bridge.update(c,p,1/60,true);
const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};material.onBeforeCompile(shader);
const u=Object.fromEntries(Object.entries(shader.uniforms).map(([k,v])=>[k,Array.isArray(v.value)?v.value.map(x=>x.toArray()):v.value?.toArray?.()??v.value]));
const foliage=[];
for(const {mesh,box,species} of forest)if(box.distanceToPoint(c.position)<Number(process.env.VIS_FOREST_RADIUS||30)){
 const g=mesh.geometry,p=g.attributes.position,uv=g.attributes.uv,v=new T.Vector3(),data=[];
 for(let j=0;j<p.count;j++){v.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld);data.push(v.x,v.y,v.z,uv.getX(j),uv.getY(j));}
 foliage.push({color:new T.Color([0x639242,0x93b44d,0xea621b,0xf2a532,0xb14536,0x42795b,0xa1b54b][Number(species)]).toArray(),verts:data,indices:Array.from(g.index.array)});
}
console.log(JSON.stringify({view:c.matrixWorldInverse.toArray(),projection:c.projectionMatrix.toArray(),eye:c.position.toArray(),player:p,uniforms:u,foliage,bridge:bridge.state}));
