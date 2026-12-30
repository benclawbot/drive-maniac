import {exposedCircuitEdge,roadCoversPoint} from './circuit-edge.js';
import * as T from 'three';
import {installVertexWind} from './nature-motion.js';
import {routePose,START_LINE,inJumpGap,rampElevation} from './race-engine.js';
const seeded=(seed)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function geometry(positions,colors,indices){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// Sub-10 cm blades optically merge at racing distance; individual arched blades curl and
// hold a softly coloured midrib when zooming in. All groundcover is non-colliding scenery.
export function tuftSource(seed=3918){
 const random=seeded(seed),pos=[],cv=[],ind=[];
 for(let k=0;k<10;k++){
  const a=k*2.39996+random()*.68,rx=Math.cos(a),rz=Math.sin(a),ox=rx*random()*.15,oz=rz*random()*.15;
  const h=.09+random()*.24,w=.014+random()*.018,reach=.065+random()*.22,twist=(random()-.5)*w*.9;
  const v=pos.length/3;pos.push(ox-rz*w,0,oz+rx*w, ox+rz*w,0,oz-rx*w, ox+rx*reach*.39-rz*(w*.52+twist),h*.77,oz+rz*reach*.39+rx*(w*.52+twist), ox+rx*reach*.39+rz*w*.48,h*.76,oz+rz*reach*.39-rx*w*.48, ox+rx*reach,h,oz+rz*reach);
  // Root to lit tips, baked once; coloured instances provide small clusters, not confetti.
  cv.push(.41,.44,.36, .51,.53,.45,.82,.85,.70, .77,.84,.70,1,.98,.85);
  ind.push(v,v+2,v+1,v+1,v+2,v+3,v+2,v+4,v+3);
 }
 return geometry(pos,cv,ind);
}
export function bloomSource(){
 const p=[],c=[],idx=[];const push=(x,y,z,r,g,b)=>{p.push(x,y,z);c.push(r,g,b)};
 // Two slim stalks anchor three visible wildflowers into original grounded meadow positions.
 for(let m=0;m<3;m++){
  const x=[.012,-.077,.079][m],z=[.072,-.047,-.03][m],h=[.26,.17,.22][m];
  let b=p.length/3;push(x-.006,0,z,.25,.42,.12);push(x+.006,0,z,.25,.42,.12);push(x+.004,h,z,.35,.51,.18);idx.push(b,b+1,b+2);
  for(let k=0;k<5;k++){const a=k*2*Math.PI/5+m*.63,r=.061+Math.sin(k+2)*.008;b=p.length/3;const dx=Math.cos(a),dz=Math.sin(a);
   push(x+dx*.007,h-.008,z+dz*.007,.68,.57,.29);push(x+dx*r*.80-dz*.027,h+.004,z+dz*r*.8+dx*.027,.93,.95,.99);push(x+dx*r+dz*.020,h+.009,z+dz*r-dx*.020,1,1,1);idx.push(b,b+1,b+2);}
 }
 return geometry(p,c,idx);
}
function authoredAnchors(scene){
 const grasses=[],flowers=[],remove=[],seen=new Set(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{
  if(!o.isMesh||!o.visible||!o.geometry?.attributes?.position||Array.isArray(o.material))return;
  const m=o.material.name,grass=/^Grass tuft \d/.test(m),fl=/^(Ivory daisy|Golden meadow flower|Blue wildflower|Magenta bloom)$/.test(m);
  if(!grass&&!fl)return;
  remove.push(o);const g=o.geometry,idx=g.index,ps=g.attributes.position,N=idx?.count??ps.count;
  for(let i=0;i+2<N;i+=3){
   a.fromBufferAttribute(ps,idx?idx.getX(i):i).applyMatrix4(o.matrixWorld);
   b.fromBufferAttribute(ps,idx?idx.getX(i+1):i+1).applyMatrix4(o.matrixWorld);
   c.fromBufferAttribute(ps,idx?idx.getX(i+2):i+2).applyMatrix4(o.matrixWorld);
   let x,y,z;
   if(grass){
    // Blade base is the two lowest vertices, even on banked terrain. The original export
    // already ray-seated these positions. Never project them onto a stacked race deck.
    const hi=a.y>b.y?(a.y>c.y?a:c):(b.y>c.y?b:c);
    x=(a.x+b.x+c.x-hi.x)*.5;z=(a.z+b.z+c.z-hi.z)*.5;y=(a.y+b.y+c.y-hi.y)*.5;
   }else{
    const hi=a.y>b.y?(a.y>c.y?a:c):(b.y>c.y?b:c);x=hi.x;y=hi.y-.15;z=hi.z;
   }
   const key=(fl?'f':'g')+Math.round(x*4)+','+Math.round(z*4);
   if(seen.has(key))continue;seen.add(key);
   const score=((Math.imul(Math.round(x*50),73856093)^Math.imul(Math.round(z*50),19349663))>>>0)/4294967296;
   // Give groups breathing room. Blue asters stay in swathes rather than a flat tiled field.
   const meadow=.5+.5*Math.sin(x*.17+Math.sin(z*.35)*1.9)*Math.sin(z*.255-x*.08);
   (grass?grasses:flowers).push({x,y,z,score:score*Math.max(.36,1.26-meadow),meadow,m});
  }
 });return {grasses,flowers,remove};
}
function replaceUnderstorey(scene){
 const authored=authoredAnchors(scene);if(!authored.grasses.length)return null;
 const random=seeded(0xc0febabe),dummy=new T.Object3D(),tint=new T.Color(),colorB=new T.Color();
 const tuft=tuftSource(),bloom=bloomSource();
 const grassMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.93,side:T.DoubleSide});
 grassMat.name='Grounded meadow grass and seed heads';installVertexWind(grassMat,{gain:.53});
 const flowerMat=new T.MeshStandardMaterial({color:0xffffff,roughness:.88,vertexColors:true,side:T.DoubleSide});flowerMat.name='Meadow wildflower petals';installVertexWind(flowerMat,{gain:.40});
 // Deterministic score selection limits overdraw, avoids the "uniform sprinkler" pattern.
 const make=(all,geo,mat,limit,isGrass)=>{
  const src=all.sort((a,b)=>a.score-b.score).slice(0,limit),cells=[[],[],[],[]];
  for(const f of src)cells[(f.x>0?1:0)+(f.z>0?2:0)].push(f);
  const meshes=[];
  for(const cell of cells){if(!cell.length)continue;const mesh=new T.InstancedMesh(geo,mat,cell.length);
   mesh.name=isGrass?'Grounded meadow grass and seed heads':'Alpine and coastal wildflower drifts';
   mesh.receiveShadow=true;mesh.castShadow=false;mesh.userData.groundedVegetation=true;
   cell.forEach(({x,y,z,meadow,m},i)=>{
    const s=(.76+random()*.69)*(isGrass?.76+.43*meadow:1);
    dummy.position.set(x,y-.018,z);dummy.rotation.set(0,random()*Math.PI*2,0);dummy.scale.set(s,s*(.68+random()*.53),s);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    if(isGrass){
     tint.setHex(0x698142).lerp(colorB.setHex(0xa5aa52),meadow*.62+random()*.30);
    }else{
     const hex=/Blue/.test(m)?0x87a7e2:/Magenta/.test(m)?0xd79db7:/Golden/.test(m)?0xeece72:0xf3edda;
     tint.setHex(hex).multiplyScalar(.79+.20*random());
    }
    mesh.setColorAt(i,tint);
   });mesh.computeBoundingSphere();scene.add(mesh);meshes.push(mesh);
  }return meshes;
 };
 const grass=make(authored.grasses,tuft,grassMat,1640,true),flowers=make(authored.flowers,bloom,flowerMat,1250,false);
 for(const o of authored.remove)o.visible=false;
 return {grass,flowers};
}
function sampledEdgePhase(track){
 const G=9,cells=new Map(),dist=[0];
 for(let i=0;i<track.n;i++){const a=track.samples[i],b=track.samples[(i+1)%track.n];
  dist.push(dist[i]+Math.hypot(b.x-a.x,b.z-a.z,b.y-a.y));const key=Math.floor(a.x/G)+','+Math.floor(a.z/G);
  if(!cells.has(key))cells.set(key,[]);cells.get(key).push(i);
 }
 const repeats=Math.round(dist[track.n]/2.72),period=dist[track.n]/repeats;
 return (x,y,z)=>{
  const cx=Math.floor(x/G),cz=Math.floor(z/G);let d=1e6,s=0;
  for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const i of cells.get((cx+u)+','+(cz+v))||[]){
   const a=track.samples[i],b=track.samples[(i+1)%track.n],dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
   const t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
   const l=(x-a.x-t*dx)**2+(z-a.z-t*dz)**2+1.9*(y-a.y-t*dy)**2;
   if(l<d){d=l;s=(dist[i]+(dist[i+1]-dist[i])*t)/period*2*Math.PI;}
  }return [Math.cos(s),Math.sin(s)];
 };
}
function seamTrackEdges(scene,track){
 const phase=sampledEdgePhase(track),point=new T.Vector3(),mats=new Set();
 scene.traverse(o=>{
  if(!o.isMesh||!o.visible||Array.isArray(o.material)||!o.geometry?.attributes?.position||!/^Curb red$|^Curb ivory$|Rounded graphite impact/.test(o.material?.name))return;
  if(o.material.userData?.mouldedKerb)return; // V23 blocks have true moulded expansion joints
  const g=o.geometry;if(!g.hasAttribute('coveEdgePhase')){
   const p=g.attributes.position,ph=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);const v=phase(point.x,point.y,point.z);ph[i*2]=v[0];ph[i*2+1]=v[1];}g.setAttribute('coveEdgePhase',new T.BufferAttribute(ph,2));
  }
  const m=o.material;if(mats.has(m))return;mats.add(m);const rubber=m.name.includes('graphite');
  const before=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.onBeforeCompile=function(s,r){before.call(this,s,r);
   s.vertexShader='attribute vec2 coveEdgePhase; varying vec2 edgePhaseV; varying vec3 edgePosV;\n'+s.vertexShader;
   s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    edgePhaseV=coveEdgePhase;edgePosV=(modelMatrix*vec4(position,1.)).xyz;`);
   s.fragmentShader='varying vec2 edgePhaseV; varying vec3 edgePosV;\n'+s.fragmentShader;
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float ang=abs(atan(edgePhaseV.y,edgePhaseV.x));
   float rimAA=max(fwidth(ang),.001);
   float joint=1.-smoothstep(.028-rimAA*.4,.034+rimAA*.8,ang);
   float lip=(1.-smoothstep(.028+rimAA,.10+rimAA,ang))*(1.-joint);
   float softPatch=.5+.5*sin(edgePosV.x*.82+edgePosV.z*.63+sin(edgePosV.z*2.08))*sin(edgePosV.x*.29-edgePosV.z*.67);
   ${rubber?'diffuseColor.rgb*=.82+.23*softPatch;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.011,.013,.013),joint*.68)+lip*.012;':'diffuseColor.rgb*=.87+.14*softPatch;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.146,.115),joint*.33)+lip*.018;'}`);
  };m.customProgramCacheKey=()=>key+'-physical-kerb-seams-v10';m.needsUpdate=true;
 });
}
export function mouldedTyreSource(){
 // One contiguous skin per tyre. Both bead shoulders, the central hole and the sidewall bead
 // are geometric, so a row reads as real tyres from above, not as black torus candy.
 const contour=[[.19,-.087],[.213,-.112],[.30,-.126],[.362,-.091],[.372,-.029],[.365,-.019],[.373,-.005],[.367,.071],[.329,.116],[.279,.128],[.222,.116],[.19,.078],[.19,-.087]];
 const g=new T.LatheGeometry(contour.map(([r,h])=>new T.Vector2(r,h)),16);g.computeBoundingSphere();return g;
}

const colors=[0x9c4d14,0xc35c18,0xe4ad36,0xa82b13,0xd68122,0xcfa94a];
export function createTrackDressing(scene,track){
 const understorey=replaceUnderstorey(scene);seamTrackEdges(scene,track);
 const rnd=(()=>{let a=70431;return()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296;};})();
 const o=new T.Object3D(),sampleCount=track.n,leafGeo=new T.BufferGeometry();
 // A cupped five-lobed maple leaf and sunlight along the ridge, rather than flat six-sided confetti.
 const outline=[[-.012,-.64],[-.045,-.30],[-.36,-.43],[-.30,-.21],[-.61,-.18],[-.43,.015],[-.59,.19],[-.23,.14],[-.29,.44],[-.10,.31],[0,.70],[.10,.31],[.29,.44],[.23,.14],[.59,.19],[.43,.015],[.61,-.18],[.30,-.21],[.36,-.43],[.045,-.30],[.012,-.64]];
 const lp=[0,.032,-.05],ln=[],li=[];ln.push(.63,.68,.62);
 for(const [x,z] of outline){lp.push(x,.065*Math.abs(x)+.018*Math.abs(z),z);const v=.92+.06*z;ln.push(v,v*.96,v*.90);}
 for(let i=0;i<outline.length;i++)li.push(0,i+1,1+(i+1)%outline.length);
 leafGeo.setAttribute('position',new T.Float32BufferAttribute(lp,3));leafGeo.setAttribute('color',new T.Float32BufferAttribute(ln,3));leafGeo.setIndex(li);leafGeo.computeVertexNormals();
 const leafCount=1080,leaf=new T.InstancedMesh(leafGeo,new T.MeshStandardMaterial({color:0xffffff,roughness:.91,vertexColors:true,side:T.DoubleSide}),leafCount);
 const up=new T.Vector3(0,1,0),roadN=new T.Vector3(),roadT=new T.Vector3(),roadAcross=new T.Vector3();
 leaf.name='Original autumn debris along road shoulders';leaf.receiveShadow=true;leaf.castShadow=false;
 let j=0;
 for(let k=0;k<78;k++){
  const group=Math.floor(rnd()*sampleCount),side=rnd()>.5?1:-1;for(let q=0;q<19&&j<leafCount;q++){
   const i=(group+Math.floor((rnd()-.5)*18)+sampleCount)%sampleCount;
   const d=side*(track.width*(.33+.155*Math.sqrt(rnd()))),p=routePose(track,i,d);
   if(inJumpGap(i,track))continue;o.position.set(p.x,p.y+rampElevation(i,track)+.014,p.z);roadT.set(Math.sin(p.yaw),Math.tan(p.grade),Math.cos(p.yaw));roadAcross.set(p.nx,p.bank,p.nz);roadN.crossVectors(roadT,roadAcross).normalize();if(roadN.y<0)roadN.negate();o.quaternion.setFromUnitVectors(up,roadN);o.rotateY(rnd()*Math.PI*2);const ss=.064+rnd()*.11;o.scale.set(ss*(.72+.34*rnd()),ss,ss);o.updateMatrix();leaf.setMatrixAt(j,o.matrix);leaf.setColorAt(j,new T.Color(colors[Math.floor(rnd()*colors.length)]));j++;
  }
 }
 leaf.count=j;leaf.computeBoundingSphere();if(track.stuntGap!==false||track.biome==='autumn'||track.biome==='vineyard')scene.add(leaf);else{leaf.geometry.dispose();leaf.material.dispose();}
 // The start gantry is outside the driving envelope; no collision object crosses the road.
 const idx=START_LINE,center=routePose(track,idx,0),left=routePose(track,idx,-track.width*.5-.65),right=routePose(track,idx,track.width*.5+.65);
 const a=track.samples[idx],b=track.samples[(idx+1)%sampleCount],theta=Math.atan2(b.x-a.x,b.z-a.z);
 const group=new T.Group();group.position.set(center.x,center.y,center.z);group.rotation.y=theta;group.name=(track.name||'Cascade Cove')+' start gantry';
 const steel=new T.MeshStandardMaterial({color:0x243b42,roughness:.46,metalness:.45}),white=new T.MeshStandardMaterial({color:0xe8e3d4,roughness:.7});
 function box(x,y,z,sx,sy,sz,mat){const m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),mat);m.position.set(x,y,z);m.receiveShadow=true;m.castShadow=true;group.add(m);return m;}
 const span=track.width+1.3;
 for(const sign of [-1,1]){box(sign*span/2,2.25,0,.25,4.5,.35,steel);box(sign*span/2,.14,0,.64,.28,.70,white);}
 box(0,4.65,0,span+.5,.40,.45,steel);
 const c=document.createElement('canvas');c.width=1024;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#183740';ctx.fillRect(0,0,1024,128);ctx.fillStyle='#ffd42d';ctx.fillRect(0,0,1024,10);ctx.fillRect(0,118,1024,10);ctx.fillStyle='white';ctx.font='900 italic 74px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText((track.name||'Cascade Cove').toUpperCase(),512,64,980);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const signMat=new T.MeshStandardMaterial({map:t,roughness:.6,side:T.DoubleSide});box(0,4.34,.29,span-.18,.67,.028,signMat);
 // Reposition the finish stripe to the new safe starting straight.
 const dark=new T.MeshStandardMaterial({color:0x202428,roughness:.89}),cream=new T.MeshStandardMaterial({color:0xf2efe5,roughness:.89});
 for(let row=0;row<2;row++)for(let col=0;col<14;col++){const q=routePose(track,idx+(row-.5)*.85,(col-6.5)*track.width/14*.92);const cell=new T.Mesh(new T.PlaneGeometry(track.width/14*.92,.37),((row+col)%2)?dark:cream);cell.position.set(q.x,q.y+.026,q.z);cell.rotation.order='YXZ';cell.rotation.y=q.yaw;cell.rotation.x=-Math.PI/2+q.surfaceGrade;scene.add(cell);}
 const lamps=new T.InstancedMesh(new T.CylinderGeometry(.115,.115,.14,16),new T.MeshStandardMaterial({color:0x232326,roughness:.6}),5);
 for(let i=0;i<5;i++){o.position.set((i-2)*.44,3.92,.30);o.rotation.set(Math.PI/2,0,0);o.scale.setScalar(1);o.updateMatrix();lamps.setMatrixAt(i,o.matrix);lamps.setColorAt(i,new T.Color(0xe21b12));}group.add(lamps);scene.add(group);
 // Keep start-grid scenery independently nameable so the underpass sightline can clear
 // upper-level tyre stacks. The two motorsport catch banks are separate, away from crossings.
 const tyreGeo=mouldedTyreSource(),rubber=new T.MeshStandardMaterial({color:0x454642,roughness:.78,metalness:0});
 rubber.name='Textured tread and bead rubber';
 const startStacks=[],cornerStacks=[];
 for(const side of [-1,1])for(let row=0;row<6;row++)startStacks.push([idx+row*2,side,3]);
 for(const [head,side,cols] of [[274,-1,11],[351,1,10],[705,-1,8]])for(let n=0;n<cols;n++)cornerStacks.push([head+n*1.83,side,n%9===8?1:2]);
 const addTires=(name,data)=>{
   data=data.filter(([i,side])=>{const p=routePose(track,i,side*(track.width*.5+.34));return exposedCircuitEdge(track,i,side)&&!roadCoversPoint(track,p.x,p.y,p.z,i);});
   const tires=new T.InstancedMesh(tyreGeo,rubber,data.reduce((sum,item)=>sum+item[2],0));tires.name=name;tires.receiveShadow=true;tires.castShadow=false;
   let k=0;for(const [index,side,levels] of data){const p=routePose(track,index,side*(track.width*.5+.34));
    for(let l=0;l<levels;l++){const ss=.94+rnd()*.07;o.position.set(p.x+Math.sin(index+l)*.017,p.y+.216+l*.233,p.z+Math.cos(index+l)*.016);o.rotation.set(.025*(rnd()-.5),rnd()*Math.PI*2,.032*(rnd()-.5));o.scale.set(ss,ss,ss);o.updateMatrix();tires.setMatrixAt(k,o.matrix);tires.setColorAt(k++,new T.Color().setScalar(.67+.3*rnd()));}}
   tires.computeBoundingSphere();scene.add(tires);return tires;
 };
 const tires=addTires('Stacked protective tyre bundles at starting area',startStacks),catchBanks=addTires('Lower and coastal hairpin tyre banks',cornerStacks);
 return {leaf,group,lamps,tires,catchBanks,understorey};
}
