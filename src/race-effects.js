import * as T from 'three';
import {projectHeroRoute} from './hero-route.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
// Shared pools: no object allocation per tire particle, no growing trail buffers.
export function createRaceEffects(scene,track,softTexture,{mobile=false}={}){
 const count=mobile?540:1050,positions=new Float32Array(count*3),colors=new Float32Array(count*3),alpha=new Float32Array(count),sizes=new Float32Array(count),vel=new Float32Array(count*3),age=new Float32Array(count),life=new Float32Array(count);let head=0;
 const g=new T.BufferGeometry();for(const [name,ar,n] of [['position',positions,3],['color',colors,3],['aLife',alpha,1],['aSize',sizes,1]])g.setAttribute(name,new T.BufferAttribute(ar,n).setUsage(T.DynamicDrawUsage));
 const m=new T.PointsMaterial({size:.36,map:softTexture,transparent:true,depthWrite:false,vertexColors:true,sizeAttenuation:true});
 m.onBeforeCompile=s=>{s.vertexShader='attribute float aLife; attribute float aSize; varying float vLife;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLife = aLife;').replace('gl_PointSize = size;','gl_PointSize = size * aSize;');s.fragmentShader='varying float vLife;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.a*=vLife;');};m.customProgramCacheKey=()=> 'race-drift-pool-v1';
 const points=new T.Points(g,m);points.frustumCulled=false;points.renderOrder=6;scene.add(points);
 const mc=4096,mt=new Float32Array(mc*18),mg=new T.BufferGeometry(),ma=new T.BufferAttribute(mt,3).setUsage(T.DynamicDrawUsage);mg.setAttribute('position',ma);mg.setDrawRange(0,0);
 const marks=new T.Mesh(mg,new T.MeshBasicMaterial({color:0x101110,transparent:true,opacity:.44,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));marks.frustumCulled=false;scene.add(marks);
 const leafGeo=new T.BufferGeometry();leafGeo.setAttribute('position',new T.Float32BufferAttribute([0,0,-.6,-.37,0,0,0,.05,.64,.37,0,0],3));leafGeo.setIndex([0,1,2,0,2,3]);leafGeo.computeVertexNormals();
 const flyingLeaves=new T.InstancedMesh(leafGeo,new T.MeshStandardMaterial({color:0xffffff,roughness:.9,side:T.DoubleSide}),72);flyingLeaves.count=0;flyingLeaves.frustumCulled=false;scene.add(flyingLeaves);const fl=Array.from({length:72},()=>({life:0})),leafDummy=new T.Object3D(),leafColors=[0xc65e12,0xf0b72a,0xba3817,0x845223].map(v=>new T.Color(v));let leafHead=0;
 let markHead=0,markCount=0;const prev=Array.from({length:20},()=>[null,null]);let clock=0,rng=8173;const rnd=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
 function particle(x,y,z,vx,vz,weather,slip){const i=head;head=(head+1)%count;let p=i*3;positions[p]=x;positions[p+1]=y;positions[p+2]=z;vel[p]=vx*.16+(rnd()-.5)*.7;vel[p+1]=weather==='rain'?1.4+rnd()*1.3:.40+rnd()*.8;vel[p+2]=vz*.16+(rnd()-.5)*.7;age[i]=0;life[i]=weather==='rain'?.42+rnd()*.31:1.05+rnd()*.65;sizes[i]=.7;let c=weather==='rain'?[.66,.85,.96]:weather==='snow'?[.9,.94,1]:[.90,.88,.83];colors.set(c,p);alpha[i]=clamp(slip*1.35,.12,.66);}
 function segment(a,b){const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);if(l<.08||l>1.8)return;const sx=-dz/l*.095,sz=dx/l*.095,j=markHead*18;mt.set([a.x+sx,a.y,a.z+sz,a.x-sx,a.y,a.z-sz,b.x+sx,b.y,b.z+sz,b.x+sx,b.y,b.z+sz,a.x-sx,a.y,a.z-sz,b.x-sx,b.y,b.z-sz],j);markHead=(markHead+1)%mc;markCount=Math.min(mc,markCount+1);mg.setDrawRange(0,markCount*6);}
 function scatterLeaf(x,y,z,vx,vz){const a=fl[leafHead];leafHead=(leafHead+1)%fl.length;Object.assign(a,{x,y,z,vx:vx*.24+(rnd()-.5)*1.4,vz:vz*.24+(rnd()-.5)*1.4,vy:1.2+rnd()*1.4,life:1.2+rnd()*.8,phase:rnd()*6.28,size:.10+rnd()*.11,color:Math.floor(rnd()*4)});}
 function update(dt,cars,weather,playing){
  clock+=dt;let emit=playing&&clock>=.047;if(emit)clock=0;
  for(const c of cars){const speed=Math.hypot(c.vx,c.vz),drift=playing&&!c.finished&&!c.air&&speed>5&&c.slip>.105;
   for(let k=0;k<2;k++){const side=k===0?-1:1,x=c.x+Math.cos(c.yaw)*side*.70-Math.sin(c.yaw)*1.02,z=c.z-Math.sin(c.yaw)*side*.70-Math.cos(c.yaw)*1.02;
    if(drift){let q=projectHeroRoute(track,x,z,{previousIndex:c.progress,window:12}),p={x,z,y:q.height+.071};if(prev[c.id][k])segment(prev[c.id][k],p);prev[c.id][k]=p;if(emit){particle(x,c.y+.22,z,c.vx,c.vz,weather,c.slip);if(weather!=='snow'&&rnd()<.09)scatterLeaf(x,c.y+.11,z,c.vx,c.vz);}}
    else prev[c.id][k]=null;
   }
  }
  for(let i=0;i<count;i++){if(life[i]<=0){alpha[i]=0;continue;}age[i]+=dt;if(age[i]>=life[i]){life[i]=0;alpha[i]=0;continue;}let j=i*3;positions[j]+=vel[j]*dt;positions[j+1]+=vel[j+1]*dt;positions[j+2]+=vel[j+2]*dt;if(weather==='rain')vel[j+1]-=8*dt;else vel[j+1]+=.08*dt;vel[j]*=Math.max(0,1-dt*1.4);vel[j+2]*=Math.max(0,1-dt*1.4);let t=age[i]/life[i];alpha[i]=(1-t)*.34;sizes[i]=.6+t*(weather==='rain'?.7:4.1);}
  let leafCount=0;for(const a of fl){if(a.life<=0)continue;a.life-=dt;a.x+=a.vx*dt;a.z+=a.vz*dt;a.y+=a.vy*dt;a.vy-=3.1*dt;a.phase+=dt*5;leafDummy.position.set(a.x,a.y,a.z);leafDummy.rotation.set(a.phase*.95,a.phase*.64,a.phase*1.31);leafDummy.scale.setScalar(a.size*Math.min(1,a.life*3));leafDummy.updateMatrix();flyingLeaves.setMatrixAt(leafCount,leafDummy.matrix);flyingLeaves.setColorAt(leafCount,leafColors[a.color]);leafCount++;}flyingLeaves.count=leafCount;flyingLeaves.instanceMatrix.needsUpdate=true;if(flyingLeaves.instanceColor)flyingLeaves.instanceColor.needsUpdate=true;
  for(const a of Object.values(g.attributes))a.needsUpdate=true;ma.needsUpdate=true;
 }
 function reset(){for(const a of fl)a.life=0;flyingLeaves.count=0;life.fill(0);alpha.fill(0);markHead=markCount=0;mg.setDrawRange(0,0);prev.forEach(a=>{a[0]=a[1]=null;});}
 return {update,reset};
}
export function createWeatherParticles(scene,mobile){
 const count=mobile?250:740,ar=new Float32Array(count*3),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(ar,3).setUsage(T.DynamicDrawUsage));let m=new T.PointsMaterial({color:0xcfe8f3,size:.065,transparent:true,opacity:.48,depthWrite:false});let o=new T.Points(g,m);o.frustumCulled=false;o.visible=false;scene.add(o);
 let streak=new T.BufferGeometry(),seg=new Float32Array(count*6);streak.setAttribute('position',new T.BufferAttribute(seg,3).setUsage(T.DynamicDrawUsage));let lines=new T.LineSegments(streak,new T.LineBasicMaterial({color:0xc1e5f0,transparent:true,opacity:.45,depthWrite:false}));lines.frustumCulled=false;lines.visible=false;scene.add(lines);
 const p=Array.from({length:count},(_,i)=>[((i*.618)%1-.5)*38,((i*.753)%1)*35,((i*.437)%1-.5)*38]);return{update(dt,player,weather){o.visible=weather==='snow';lines.visible=weather==='rain';if(!o.visible&&!lines.visible)return;for(let i=0;i<count;i++){let a=p[i];a[1]-=dt*(weather==='rain'?18:2.0);a[0]+=dt*(weather==='rain'?1.1:.40);if(a[1]<0)a[1]+=35;if(a[0]>19)a[0]-=38;let x=player.x+a[0],y=player.y+a[1],z=player.z+a[2];ar.set([x,y,z],i*3);seg.set([x,y,z,x+.045,y+.44,z],i*6);}g.attributes.position.needsUpdate=true;streak.attributes.position.needsUpdate=true;}};
}
