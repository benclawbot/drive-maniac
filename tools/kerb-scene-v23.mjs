import fs from 'node:fs';
import * as T from 'three';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose} from '../src/race-engine.js';
import {KERB_FINISH,createRoundedKerbs} from '../src/rounded-kerbs.js';
const track=prepareHeroRoute(JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));track.stuntGap=true;
const station=Number(process.env.KERB_STATION||325),side=Number(process.env.KERB_SIDE||1),close=process.env.KERB_WIDE!=='1';
const car=routePose(track,station-1.0,0);
const target=routePose(track,station,side*(close?4.65:0)),camera=new T.PerspectiveCamera(close?43:47,Number(process.argv[2]||16/9),.10,420);
if(close){
 const e=routePose(track,station-10,side*1.5);camera.position.set(e.x,e.y+2.4,e.z);
 camera.lookAt(target.x,target.y+.12,target.z);
}else{
 camera.position.set(target.x,target.y+.76+22*Math.sin(.655),target.z-22*Math.cos(.655));
 camera.lookAt(target.x,target.y+.76,target.z);
}
camera.updateMatrixWorld(true);
const kerbs=[],scene=new T.Scene(),{group}=createRoundedKerbs(scene,track);scene.updateMatrixWorld(true);
for(const lod of group.children)lod.update(camera);
const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),frustum=new T.Frustum().setFromProjectionMatrix(vp);
const tmp=new T.Vector3(),normal=new T.Vector3(),normalMat=new T.Matrix3();
group.traverseVisible(o=>{
 if(!o.isMesh||!frustum.intersectsObject(o))return;
 const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
 const base=o.material.color.toArray(),packed=[];
 normalMat.getNormalMatrix(o.matrixWorld);
 for(let j=0;j<p.count;j++){tmp.fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld);normal.fromBufferAttribute(n,j).applyNormalMatrix(normalMat);packed.push(tmp.x,tmp.y,tmp.z,normal.x,normal.y,normal.z,c.getX(j)*base[0],c.getY(j)*base[1],c.getZ(j)*base[2]);}
 kerbs.push({packed,indices:Array.from(g.index.array)});
});
console.log(JSON.stringify({view:camera.matrixWorldInverse.elements,projection:camera.projectionMatrix.elements,eye:camera.position.toArray(),car,kerbs,finish:KERB_FINISH,station,target,close}));
