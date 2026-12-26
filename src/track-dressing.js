import * as T from 'three';
import {routePose} from './race-engine.js';
const colors=[0x9c4d14,0xc35c18,0xe4ad36,0xa82b13,0xd68122,0xcfa94a];
export function createTrackDressing(scene,track){
 const rnd=(()=>{let a=70431;return()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296;};})();
 const o=new T.Object3D(),sampleCount=track.n,leafGeo=new T.BufferGeometry();
 leafGeo.setAttribute('position',new T.Float32BufferAttribute([0,0,-.6,-.37,0,-.12,-.27,0,.23,0,.06,.65,.27,0,.23,.37,0,-.12,0,.035,0],3));
 leafGeo.setIndex([0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0,6]);leafGeo.computeVertexNormals();
 const leafCount=1800,leaf=new T.InstancedMesh(leafGeo,new T.MeshStandardMaterial({color:0xffffff,roughness:.91,side:T.DoubleSide}),leafCount);
 leaf.name='Original autumn debris along road shoulders';leaf.receiveShadow=true;leaf.castShadow=false;
 let j=0;
 for(let k=0;k<62;k++){
  const group=Math.floor(rnd()*sampleCount),side=rnd()>.5?1:-1;for(let q=0;q<30&&j<leafCount;q++){
   const i=(group+Math.floor((rnd()-.5)*18)+sampleCount)%sampleCount;
   const d=side*(.65+Math.pow(rnd(),.4)*(track.width*.46-.65)),p=routePose(track,i,d);
   o.position.set(p.x,p.y+.045,p.z);o.rotation.set(0,rnd()*Math.PI*2,0);o.scale.setScalar(.045+rnd()*.105);o.updateMatrix();leaf.setMatrixAt(j,o.matrix);leaf.setColorAt(j,new T.Color(colors[Math.floor(rnd()*colors.length)]));j++;
  }
 }
 leaf.count=j;leaf.computeBoundingSphere();scene.add(leaf);
 // The start gantry is outside the driving envelope; no collision object crosses the road.
 const idx=4,center=routePose(track,idx,0),left=routePose(track,idx,-track.width*.5-.65),right=routePose(track,idx,track.width*.5+.65);
 const a=track.samples[idx],b=track.samples[(idx+1)%sampleCount],theta=Math.atan2(b.x-a.x,b.z-a.z);
 const group=new T.Group();group.position.set(center.x,center.y,center.z);group.rotation.y=theta;group.name='Cascade Cove start gantry';
 const steel=new T.MeshStandardMaterial({color:0x243b42,roughness:.46,metalness:.45}),white=new T.MeshStandardMaterial({color:0xe8e3d4,roughness:.7});
 function box(x,y,z,sx,sy,sz,mat){const m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),mat);m.position.set(x,y,z);m.receiveShadow=true;m.castShadow=true;group.add(m);return m;}
 const span=track.width+1.3;
 for(const sign of [-1,1]){box(sign*span/2,2.25,0,.25,4.5,.35,steel);box(sign*span/2,.14,0,.64,.28,.70,white);}
 box(0,4.65,0,span+.5,.40,.45,steel);
 const c=document.createElement('canvas');c.width=1024;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#183740';ctx.fillRect(0,0,1024,128);ctx.fillStyle='#ffd42d';ctx.fillRect(0,0,1024,10);ctx.fillRect(0,118,1024,10);ctx.fillStyle='white';ctx.font='900 italic 74px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('CASCADE  COVE',512,64);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const signMat=new T.MeshStandardMaterial({map:t,roughness:.6,side:T.DoubleSide});box(0,4.34,.29,span-.18,.67,.028,signMat);
 const lamps=new T.InstancedMesh(new T.CylinderGeometry(.115,.115,.14,16),new T.MeshStandardMaterial({color:0x232326,roughness:.6}),5);
 for(let i=0;i<5;i++){o.position.set((i-2)*.44,3.92,.30);o.rotation.set(Math.PI/2,0,0);o.scale.setScalar(1);o.updateMatrix();lamps.setMatrixAt(i,o.matrix);lamps.setColorAt(i,new T.Color(0xe21b12));}group.add(lamps);scene.add(group);
 const tires=new T.InstancedMesh(new T.TorusGeometry(.31,.125,8,20),new T.MeshStandardMaterial({color:0x282a29,roughness:.88}),36);
 tires.name='Stacked protective tyre bundles at starting area';tires.receiveShadow=true;tires.castShadow=false;
 let k=0;for(const side of [-1,1])for(let row=0;row<6;row++){const p=routePose(track,(idx+row*2+track.n)%track.n,side*(track.width*.5+.72));for(let l=0;l<3;l++){o.position.set(p.x,p.y+.14+l*.25,p.z);o.rotation.set(Math.PI/2,0,0);o.scale.setScalar(1);o.updateMatrix();tires.setMatrixAt(k++,o.matrix);}}tires.computeBoundingSphere();scene.add(tires);
 return {leaf,group,lamps};
}
