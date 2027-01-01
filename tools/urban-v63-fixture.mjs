// Matched native diagnostic of actual city scene geometry; not a full game render.
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld as current} from '../src/circuit-world.js';
const old=(await import(process.argv[2])).createCircuitWorld;
const spec=CIRCUITS.find(s=>s.id==='neon'),track=makeCircuitRoute(spec);
const texture=new T.Texture(),keys=['rock','grass','sand','plaster','roof','pavers','brick','brickAlt','metal','stone','wood'],tex=Object.fromEntries(keys.flatMap(k=>[[k,texture],[k+'Normal',texture],[k+'Arm',texture]]));
function scene(make){const s=new T.Scene(),w=make(s,track,spec,{landTextures:tex,scan:{map:texture},skipLightingBake:true});s.updateMatrixWorld(true);return {s,w};}
const a=scene(old),b=scene(current),m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3(),buildings=[];
b.w.group.traverse(o=>{if(!o.isInstancedMesh||!/^Circuit details urbanBlock\|tower/.test(o.name))return;for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.decompose(p,q,scale);if(scale.y>5&&scale.x>4){let near=track.samples.reduce((a,s)=>Math.hypot(p.x-s.x,p.z-s.z)<Math.hypot(p.x-a.x,p.z-a.z)?s:a,track.samples[0]);buildings.push({p:p.clone(),scale:scale.clone(),near,d:Math.hypot(p.x-near.x,p.z-near.z)});}}});
const target=buildings.filter(x=>x.d<24&&x.d>11).sort((a,b)=>Math.abs(a.d-15)+Math.abs(a.scale.y-8)*.2-Math.abs(b.d-15)-Math.abs(b.scale.y-8)*.2)[0]||buildings[0];
const dir=new T.Vector3(target.p.x-target.near.x,0,target.p.z-target.near.z).normalize(),right=new T.Vector3(-dir.z,0,dir.x);
const center=new T.Vector3(target.p.x,target.p.y*.85,target.p.z).addScaledVector(dir,2.8);
const eye=new T.Vector3(target.near.x,target.p.y+10,target.near.z).addScaledVector(dir,-7).addScaledVector(right,9);
const normalMatrix=new T.Matrix3(),mat=new T.Matrix4(),lp=new T.Vector3(),n=new T.Vector3(),color=new T.Color(),origin=new T.Vector3(),vcolor=new T.Color();
function exportScene(world,upgrade){
 const batches=[];
 world.w.group.traverse(o=>{
 if(!o.isInstancedMesh||!o.geometry.attributes.position||!/^Circuit details /.test(o.name))return;
 const role=o.material.userData.architectureFinish||o.name.split('|').at(-1);
 if(!/^(tower|urban|officeWindow|lobbyGlass|neonLight|warehouse)/.test(role))return;
 const geo=o.geometry,verts=geo.attributes.position,normals=geo.attributes.normal,uv=geo.attributes.uv,index=geo.index,arr=[];
 for(let i=0;i<o.count;i++){
  o.getMatrixAt(i,mat);mat.premultiply(o.matrixWorld);origin.setFromMatrixPosition(mat);
  if(Math.hypot(origin.x-target.p.x,origin.z-target.p.z)>27)continue;
  normalMatrix.getNormalMatrix(mat);o.getColorAt(i,color);color.multiply(o.material.color||vcolor.setRGB(1,1,1));
  for(let k=0;k<(index?.count||verts.count);k++){const j=index?index.getX(k):k;lp.fromBufferAttribute(verts,j);p.copy(lp).applyMatrix4(mat);n.fromBufferAttribute(normals,j).applyMatrix3(normalMatrix).normalize();arr.push(p.x,p.y,p.z,n.x,n.y,n.z,uv?uv.getX(j):0,uv?uv.getY(j):0,color.r,color.g,color.b,lp.x,lp.y,lp.z,origin.x,origin.z);}
 }
 if(arr.length)batches.push({role,scan:o.material.userData.pbrScan||null,repeat:o.material.userData.pbrRepeatMetres||null,normal:o.material.normalScale?.x||.3,rough:o.material.roughness,metal:o.material.metalness,data:arr});
 });
 return batches;
}
console.log(JSON.stringify({eye:eye.toArray(),target:center.toArray(),ground:Math.min(target.p.y-target.scale.y*.5,target.near.y)-.07,focus:target.p.toArray(),before:exportScene(a,false),after:exportScene(b,true)}));
