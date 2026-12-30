// Floodlit night circuit without extra real-time lights: lamp posts, glowing
// heads and light pools baked as additive strips that follow the banked road.
import * as T from 'three';
import {routePose,rampElevation,inJumpGap} from './race-engine.js';
export function createNightLights(scene,track){
 const root=new T.Group();root.name='Night circuit floodlights';root.visible=false;scene.add(root);
 const spacing=34,sites=[];
 for(let i=8,k=0;i<track.n;i+=spacing,k++)if(!inJumpGap(i,track))sites.push([i,k%2?1:-1]);
 const poles=new T.InstancedMesh(new T.CylinderGeometry(.045,.07,2.9,6),new T.MeshStandardMaterial({color:0x56646c,metalness:.6,roughness:.4}),sites.length);
 const heads=new T.InstancedMesh(new T.SphereGeometry(.17,10,8),new T.MeshBasicMaterial({color:new T.Color(7,4.6,2.0)}),sites.length);
 const dummy=new T.Object3D(),half=track.width*.5;
 const positions=[],colors=[],indices=[],along=10,across=8,reach=13;
 sites.forEach(([i,side],k)=>{
  const q=routePose(track,i,side*(half+.62)),y=q.y+rampElevation(i,track);
  dummy.position.set(q.x,y+1.45,q.z);dummy.updateMatrix();poles.setMatrixAt(k,dummy.matrix);
  const inner=routePose(track,i,side*(half+.30));dummy.position.set(inner.x,y+2.92,inner.z);dummy.updateMatrix();heads.setMatrixAt(k,dummy.matrix);
  const base=positions.length/3;
  for(let a=0;a<=along;a++){
   const p=i+(a/along-.5)*reach*2,blocked=inJumpGap(p,track);
   for(let b=0;b<=across;b++){
    const lateral=side*(half-.15-(b/across)*(track.width-.9)),pose=routePose(track,p,lateral);
    positions.push(pose.x,pose.y+rampElevation(((p%track.n)+track.n)%track.n,track)+.07,pose.z);
    const dx=(a/along-.5)*2,dz=Math.max(0,(b/across-.18))*1.15,f=blocked?0:Math.pow(Math.max(0,1-Math.hypot(dx,dz)),1.7)*.25;
    colors.push(f,f*.72,f*.40);
   }
  }
  for(let a=0;a<along;a++)for(let b=0;b<across;b++){const v=base+a*(across+1)+b;indices.push(v,v+across+1,v+1,v+1,v+across+1,v+across+2);}
 });
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);
 const pools=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}));
 pools.renderOrder=4;pools.name='Floodlight road pools';
 root.add(poles,heads,pools);
 return {root,sites:sites.length,setNight(on){root.visible=Boolean(on);}};
}
