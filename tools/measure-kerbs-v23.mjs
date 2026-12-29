// CPU submission approximation: real mesh bounds, actual game camera scale,
// Three's Frustum + LOD, no claim about frame time or physical hardware FPS.
import fs from 'node:fs';
import * as T from 'three';
import {prepareHeroRoute,projectHeroRoute} from '../src/hero-route.js';
import {routePose,RAMP,JUMP_LANDING,inJumpGap} from '../src/race-engine.js';
import {createRoundedKerbs,kerbGeometryData} from '../src/rounded-kerbs.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));track.stuntGap=true;
const file=fs.readFileSync(new URL('../assets/runtime/hero-course-ao.glb',import.meta.url));
const n=file.readUInt32LE(12),g=JSON.parse(file.subarray(20,20+n)),base=28+n;
const curb=g.meshes.find(m=>m.name.toLowerCase().includes('curb'));
let raw=0,kept=0;
for(const prim of curb.primitives){
 const pos=g.accessors[prim.attributes.POSITION],ix=g.accessors[prim.indices],pv=g.bufferViews[pos.bufferView],iv=g.bufferViews[ix.bufferView];
 function vertex(idx,axis){return file.readFloatLE(base+(pv.byteOffset||0)+(pos.byteOffset||0)+idx*(pv.byteStride||12)+axis*4);}
 function read(j){const a=base+(iv.byteOffset||0)+(ix.byteOffset||0);return ix.componentType===5125?file.readUInt32LE(a+j*4):file.readUInt16LE(a+j*2);}
 raw+=ix.count/3;
 for(let i=0;i<ix.count;i+=3){const a=read(i),b=read(i+1),c=read(i+2),v=[0,1,2].map(k=>(vertex(a,k)+vertex(b,k)+vertex(c,k))/3);let cut=false;
 if(v[1]>16&&Math.abs(v[0])<36&&Math.abs(v[2])<32){
 const q=projectHeroRoute(track,v[0],v[2],{previousIndex:0,window:101}),p=q.progress;
 const replace=p>=RAMP.start||p<=JUMP_LANDING.end,upper=Math.sqrt(q.score)<track.width*.5+1.5&&Math.abs(v[1]-q.height)<2.4;
 cut=upper&&(inJumpGap(p)||replace);
 } if(!cut)kept++;
 }
}
const ramp=(RAMP.end-RAMP.start+JUMP_LANDING.end-JUMP_LANDING.start)*2*3*2;
const old={raw,kept,ramp,maxTriangles:kept+ramp,maxDraws:6,minimumRegularTriangles:kept,minimumRegularDraws:2};
const scene=new T.Scene(),{group}=createRoundedKerbs(scene,track);scene.updateMatrixWorld(true);
const full=detail=>kerbGeometryData(track,{detail}).reduce((sum,d)=>sum+d.indices.length/3,0);
const worlds={high:full('high'),far:full('far')},cam=new T.PerspectiveCamera(47,16/9,.15,420),fr=new T.Frustum(),matrix=new T.Matrix4();
function capture(){
 cam.updateMatrixWorld(true);fr.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
 for(const lod of group.children)lod.update(cam);
 let triangles=0,draws=0,high=0,far=0;
 group.traverseVisible(o=>{if(!o.isMesh||!fr.intersectsObject(o))return;draws++;triangles+=o.geometry.index.count/3;const ld=o.parent.parent;if(ld.getCurrentLevel()===0)high++;else far++;});
 return {triangles,draws,high,far};
}
function stats(samples,k){
 const a=samples.map(s=>s[k]).sort((a,b)=>a-b);return {min:a[0],median:a[Math.floor(a.length/2)],p95:a[Math.floor((a.length-1)*.95)],max:a.at(-1)};
}
const results={};
for(const [name,aspect,distance] of [['desktop',16/9,22],['portrait',480/840,38],['close',16/9,12]]){
 const samples=[];cam.aspect=aspect;cam.updateProjectionMatrix();
 for(let i=0;i<track.n;i+=25){if(inJumpGap(i))continue;const q=routePose(track,i),y=q.y+.76;
 for(const off of [-1.0,0,1.0]){const yaw=q.yaw+Math.PI+off,elev=.655;cam.position.set(q.x+distance*Math.cos(elev)*Math.sin(yaw),y+distance*Math.sin(elev),q.z+distance*Math.cos(elev)*Math.cos(yaw));cam.lookAt(q.x,y,q.z);samples.push(capture());}}
 results[name]={samples:samples.length,triangles:stats(samples,'triangles'),drawCalls:stats(samples,'draws')};
}
cam.position.set(29,112,145);cam.lookAt(0,8,0);cam.aspect=16/9;cam.updateProjectionMatrix();results.overview=capture();
console.log(JSON.stringify({old,worlds,results},null,2));
