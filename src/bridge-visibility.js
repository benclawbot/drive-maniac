// Camera cutaway for vertically stacked roads. Rendering only: no car, physics,
// collision, LOD, or course geometry is moved. A point is removed only if it
// lies on a sight line BETWEEN the camera and the player's actual branch.
import * as T from 'three';
const sat=x=>Math.max(0,Math.min(1,x)),mod=(x,n)=>((x%n)+n)%n;
const sm=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
export function fadeStep(x,target,dt){return target+(x-target)*Math.exp(-Math.max(0,dt)/(target>x?.105:.19));}
// Retain the simple public diagnostics used by earlier replay/fixture tools.
export function bridgeMask(p,c,y,r=6.2){return (1-sm(r*.65,r,Math.hypot(p.x-c.x,p.z-c.z)))*sm(y+1.1,y+1.8,p.y);}
export function bridgeCandidate(track,eye,target,y){
 const dy=target.y-eye.y;if(Math.abs(dy)<.05)return false;
 for(let i=0;i<track.samples.length;i+=2){const a=track.samples[i];if(a.y<y+1.15)continue;const t=(a.y-eye.y)/dy;if(t<0||t>1.03)continue;
 if((a.x-eye.x-(target.x-eye.x)*t)**2+(a.z-eye.z-(target.z-eye.z)*t)**2<(track.width*.5+2.3)**2)return true;}return false;
}
const stops=[-8,0,8.5,17.5],offsets=[0,-.38,.38],roadMesh=/scanned asphalt|cast grey slab|curb red|curb ivory|rounded graphite impact|warning ochre|worn arrow|burnished tyre/i;
function nearestIndex(track,p){
 if(Number.isFinite(p.progress))return mod(p.progress,track.n);
 let best=Infinity,at=0;for(let i=0;i<track.n;i++){const a=track.samples[i],d=(a.x-p.x)**2+(a.y-p.y)**2*2+(a.z-p.z)**2;if(d<best){best=d;at=i;}}return at;
}
// Exact plan-view elevated road strip, not a proximity circle or a camera
// ray alone. Each authored cross-section has the true width and banking.
// The cutaway may be used only when the player's position is physically
// below a non-adjacent road quad. Indexed cells keep this cheap each frame.
export function createBridgeFootprint(track){
 const half=track.width*.5,cell=5,grid=new Map(),n=track.n,separation=n*28/track.length;
 const key=(x,z)=>x+','+z;
 const point=(s,offset)=>({x:s.x+s.nx*offset,z:s.z+s.nz*offset,y:s.y+(s.bank||0)*offset});
 function heightInTriangle(x,z,a,b,c){
  const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z,px=x-a.x,pz=z-a.z;
  const det=ux*vz-uz*vx;if(Math.abs(det)<1e-8)return null;
  const u=(px*vz-pz*vx)/det,v=(ux*pz-uz*px)/det;
  if(u< -1e-6||v< -1e-6||u+v>1+1e-6)return null;
  return a.y+u*(b.y-a.y)+v*(c.y-a.y);
 }
 for(let i=0;i<n;i++){
  const a=track.samples[i],b=track.samples[(i+1)%n],q=[point(a,-half),point(a,half),point(b,half),point(b,-half)];
  const xmin=Math.min(...q.map(p=>p.x)),xmax=Math.max(...q.map(p=>p.x)),zmin=Math.min(...q.map(p=>p.z)),zmax=Math.max(...q.map(p=>p.z));
  const seg={i,a,b,q,xmin,xmax,zmin,zmax};
  for(let x=Math.floor(xmin/cell);x<=Math.floor(xmax/cell);x++)for(let z=Math.floor(zmin/cell);z<=Math.floor(zmax/cell);z++){
   const k=key(x,z),list=grid.get(k);if(list)list.push(seg);else grid.set(k,[seg]);
  }
 }
 function above(player,progress=nearestIndex(track,player)){
  let best=null;const x=player.x,z=player.z,y=player.y;
  for(const seg of grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))||[]){
   const {i,a,b,q,xmin,xmax,zmin,zmax}=seg;
   if(x<xmin-1e-6||x>xmax+1e-6||z<zmin-1e-6||z>zmax+1e-6)continue;
   const dx=b.x-a.x,dz=b.z-a.z,den=dx*dx+dz*dz;
   const t=sat(((x-a.x)*dx+(z-a.z)*dz)/Math.max(1e-8,den)),distance=Math.abs(mod(i+t,n)-mod(progress,n));
   if(Math.min(distance,n-distance)<separation)continue;
   const deckY=heightInTriangle(x,z,q[0],q[1],q[2])??heightInTriangle(x,z,q[0],q[2],q[3]);
   if(deckY===null||deckY-y<3.15)continue;
   let nx=a.nx+(b.nx-a.nx)*t,nz=a.nz+(b.nz-a.nz)*t,nl=Math.hypot(nx,nz)||1;nx/=nl;nz/=nl;
   const lateral=(x-a.x-dx*t)*nx+(z-a.z-dz*t)*nz;
   // The only fade rim exists INSIDE the physical bridge edge. No hysteresis
   // or proximity can keep a cliff transparent outside the deck footprint.
   const clearance=Math.max(0,half-Math.abs(lateral));
   if(!best||deckY<best.height)best={index:i,height:deckY,clearance};
  }
  return best;
 }
 return {above};
}
function poseAt(track,i,out){
 const k=Math.floor(i),t=i-k,a=track.samples[mod(k,track.n)],b=track.samples[mod(k+1,track.n)];
 return out.set(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t+.58,a.z+(b.z-a.z)*t);
}
// Broad phase: a conservative, static height survey of the exported terrain,
// road and roadside props. It is queried at 14 Hz, not thousands of triangles
// per animation frame. The mask itself uses the actual camera every frame.
function survey(root,track){
 const gran=1.55;let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
 for(const a of track.samples){xmin=Math.min(xmin,a.x);xmax=Math.max(xmax,a.x);zmin=Math.min(zmin,a.z);zmax=Math.max(zmax,a.z);}
 xmin-=40;zmin-=40;const w=Math.ceil((xmax+40-xmin)/gran),h=Math.ceil((zmax+40-zmin)/gran),terrain=new Float32Array(w*h).fill(-1e3),deck=new Float32Array(w*h).fill(-1e3),idx=new Int16Array(w*h).fill(-1);
 function stamp(dst,x0,z0,x1,z1,top,id=-1){const ax=Math.max(0,Math.floor((x0-xmin)/gran)),bx=Math.min(w-1,Math.floor((x1-xmin)/gran)),az=Math.max(0,Math.floor((z0-zmin)/gran)),bz=Math.min(h-1,Math.floor((z1-zmin)/gran));
 for(let z=az;z<=bz;z++)for(let x=ax;x<=bx;x++){const k=z*w+x;if(top>dst[k]){dst[k]=top;if(id!==-1)idx[k]=id;}}}
 const samples=track.samples;
 for(let i=0;i<track.n;i+=2){const a=samples[i];for(let off=-track.width*.55;off<=track.width*.55+1;off+=gran*.73){
 const x=a.x+(a.nx||0)*off,z=a.z+(a.nz||0)*off;stamp(deck,x-.47,z-.47,x+.47,z+.47,a.y+1.18+(a.bank||0)*off,i);}}
 const v=new T.Vector3(),bb=new T.Box3(),mx=new T.Matrix4(),mm=new T.Matrix4();
 root.updateMatrixWorld(true);root.traverseVisible(o=>{
 if(!o.isMesh||!o.geometry?.attributes?.position)return;
 const g=o.geometry;
 if(/sculpted.*(terrace|coast)|terrain vertex/i.test(o.name+' '+o.material?.name)&&!o.isInstancedMesh){
 const p=g.attributes.position,ib=g.index,ar=new Float32Array(p.count*3);
 for(let j=0;j<p.count;j++){v.fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld);ar[j*3]=v.x;ar[j*3+1]=v.y;ar[j*3+2]=v.z;}
 const n=ib?.count??p.count;for(let j=0;j<n;j+=3){const a=(ib?ib.getX(j):j)*3,b=(ib?ib.getX(j+1):j+1)*3,c=(ib?ib.getX(j+2):j+2)*3;
 stamp(terrain,Math.min(ar[a],ar[b],ar[c]),Math.min(ar[a+2],ar[b+2],ar[c+2]),Math.max(ar[a],ar[b],ar[c]),Math.max(ar[a+2],ar[b+2],ar[c+2]),Math.max(ar[a+1],ar[b+1],ar[c+1]));}
 }else if(/pier|gantry|cliff|stone|rock|truss|fence|protective.tyre/i.test(o.name+' '+o.parent?.name)){
 if(!g.boundingBox)g.computeBoundingBox();const num=o.isInstancedMesh?o.count:1;
 for(let j=0;j<num;j++){if(o.isInstancedMesh){o.getMatrixAt(j,mm);mx.multiplyMatrices(o.matrixWorld,mm);}else mx.copy(o.matrixWorld);
 bb.copy(g.boundingBox).applyMatrix4(mx);if(bb.max.x-bb.min.x<24&&bb.max.z-bb.min.z<24)stamp(terrain,bb.min.x,bb.min.z,bb.max.x,bb.max.z,bb.max.y);}
 }});
 const n=track.n,delta=n*28/track.length;
 function ray(e,tx,ty,tz,localP,nearCross){
 const dx=tx-e.x,dy=ty-e.y,dz=tz-e.z,len=Math.hypot(dx,dy,dz),steps=Math.max(2,Math.min(85,Math.ceil(len/1.22)));
 for(let s=0;s<steps;s++){const t=(s+.18)/steps,x=Math.floor((e.x+dx*t-xmin)/gran),z=Math.floor((e.z+dz*t-zmin)/gran);
 if(x<0||x>=w||z<0||z>=h)continue;const k=z*w+x,y=e.y+dy*t;const dif=Math.abs(idx[k]-localP);
 if(idx[k]>=0&&Math.min(dif,n-dif)>delta&&deck[k]>ty+1.55&&deck[k]>=y-.55)return 1;
 if(nearCross&&terrain[k]>ty+.42&&terrain[k]>=y-.65)return 2;
 }return 0;}
 return {ray};
}
// Project only six endpoints on the CPU. Reciprocal depth & height/depth
// interpolate linearly in screen space. No raycasts, sqrt or long march per
// shaded pixel, and no duplicate mesh passes or index-buffer uploads.
const fn=`
varying vec4 dmBridgePos;
uniform vec4 dmBridgeSeg[3],dmBridgeDelta[3]; // slope.xy, inverse z, world height/z
uniform vec3 dmBridgeInv;
uniform float dmBridgeOpen,dmBridgeWidth,dmBridgeLower;
uniform vec4 dmBridgeLimits;
uniform vec2 dmBridgeProgress; uniform vec3 dmBridgePhase;
float dmSpan(vec2 q,vec4 a,vec4 delta,float invL,float inner,float outer,float power){
 if(invL<0.0)return 1.0;
 vec2 w=q-a.xy;float t=clamp(dot(w,delta.xy)*invL,0.0,1.0);
 vec2 v=w-t*delta.xy;float d2=dot(v,v),iz=a.z+t*delta.z,outerSlope=outer*iz;
 if(d2>=outerSlope*outerSlope || -dmBridgePos.z*iz>1.008)return 1.0;
 float riseZ=dmBridgePos.w*iz-(a.w+t*delta.w);
 if(riseZ<=DM_FLOOR*iz)return 1.0;
 float innerSlope=inner*iz;
 return 1.0-power*(1.0-smoothstep(innerSlope*innerSlope,outerSlope*outerSlope,d2))*smoothstep(DM_FLOOR*iz,(DM_FLOOR+.48)*iz,riseZ);
}
float dmBridgeCoverage(){
 if(dmBridgeOpen<=.001)return 1.0;
 vec2 q=dmBridgePos.xy/max(.001,-dmBridgePos.z);
 if(any(lessThan(q,dmBridgeLimits.xy))||any(greaterThan(q,dmBridgeLimits.zw)))return 1.0;
 #ifdef DM_BRANCH_PHASE
 if(dot(roadFrame.yz,dmBridgePhase.xy)>dmBridgePhase.z && abs(dmBridgePos.w-dmBridgeLower)<6.5)return 1.0;
 #endif
 #ifdef DM_BRANCH_ROAD
 float arc=abs(roadSurface.y-dmBridgeProgress.x);
 if(min(arc,dmBridgeProgress.y-arc)<23.0 && abs(dmBridgePos.w-dmBridgeLower)<6.5)return 1.0;
 #endif
 float outer=dmBridgeWidth*(.12+.88*dmBridgeOpen),inner=max(0.0,outer-(1.10+.36*dmBridgeOpen)),power=smoothstep(0.,.42,dmBridgeOpen);
 float pass=dmSpan(q,dmBridgeSeg[0],dmBridgeDelta[0],dmBridgeInv.x,inner,outer,power);if(pass<.003)return 0.0;
 pass=min(pass,dmSpan(q,dmBridgeSeg[1],dmBridgeDelta[1],dmBridgeInv.y,inner,outer,power));if(pass<.003)return 0.0;
 return min(pass,dmSpan(q,dmBridgeSeg[2],dmBridgeDelta[2],dmBridgeInv.z,inner,outer,power));
}
`;
function install(material,car,uniforms){
 if(!material||material.userData?.dmBridgeInstalled||!material.isMaterial||material.isShaderMaterial||material.isSpriteMaterial||material.isPointsMaterial||material.isLineBasicMaterial)return false;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();material.userData.dmBridgeInstalled=true;
 const floor=car?'2.12':roadMesh.test(material.name)?'1.16':'.08';
 material.onBeforeCompile=function(s,r){
 previous.call(this,s,r);if(!s.vertexShader.includes('#include <project_vertex>')||!s.fragmentShader.includes('#include <opaque_fragment>'))return;
 const hasArc=/varying\s+vec3\s+roadSurface\b/.test(s.fragmentShader),hasPhase=/varying\s+vec3\s+roadFrame\b/.test(s.fragmentShader);
 Object.assign(s.uniforms,uniforms);
 s.vertexShader='varying vec4 dmBridgePos;\n'+s.vertexShader;
 s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
 dmBridgePos=vec4(mvPosition.xyz, cameraPosition.y+dot(mvPosition.xyz,viewMatrix[1].xyz));`);
 // Insert after declarations from the original material hooks, before main.
 s.fragmentShader=s.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/,m=>
 `#define DM_FLOOR ${floor}\n${hasPhase?'#define DM_BRANCH_PHASE\n':hasArc?'#define DM_BRANCH_ROAD\n':''}${fn}\n${m}\nfloat dmPass=dmBridgeCoverage();if(dmPass<.008) discard;`);
 s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`#include <opaque_fragment>
 gl_FragColor.a*=dmPass;`);
 };
 // PBR opaque objects remain on the opaque pass with depth writes on. We
 // discard fully revealed samples, rather than painting translucent objects
 // on top of one another. Only the 1.5m moving rim needs true alpha blending.
 if(!material.transparent){
 material.blendEquation=T.AddEquation;material.blendSrc=T.SrcAlphaFactor;material.blendDst=T.OneMinusSrcAlphaFactor;
 material.blendSrcAlpha=T.OneFactor;material.blendDstAlpha=T.OneMinusSrcAlphaFactor;
 }
 material.customProgramCacheKey=()=>key+'-camera-road-window-v10-'+floor;material.needsUpdate=true;return true;
}
export function createBridgeVisibility(root,track){
 const pts=stops.map(()=>new T.Vector3()),anchors=stops.map(()=>new T.Vector4()),segs=stops.slice(1).map(()=>new T.Vector4()),deltas=stops.slice(1).map(()=>new T.Vector4()),atk=new T.Vector4(),btk=new T.Vector4(),at=new T.Vector3(),lastEye=new T.Vector3(Infinity,0,0);
 const uniforms={dmBridgeSeg:{value:segs},dmBridgeDelta:{value:deltas},dmBridgeInv:{value:new T.Vector3()},dmBridgeLower:{value:0},dmBridgeOpen:{value:0},dmBridgeWidth:{value:track.width*.56+1.02},dmBridgeLimits:{value:new T.Vector4()},dmBridgeProgress:{value:new T.Vector2(0,track.length)},dmBridgePhase:{value:new T.Vector3(1,0,Math.cos(23/track.length*2*Math.PI))}};
 const grid=survey(root,track),footprint=createBridgeFootprint(track),s={fade:0,blocked:false,tests:0,hit:null,reason:'none',protectedMetres:25.5,underBridge:false,deckIndex:null,deckClearance:0};
 let count=0,elapsed=.20,hold=0,previous=-1,blending=false;const blended=[];
 root.traverseVisible(o=>{if(!o.isMesh||!o.geometry?.attributes?.position)return;
 // Water particles/lens effects and skies are never bridge occluders.
 if(/ocean|waterfall|shoreline.froth|river.flow|plunge.pool|mist|spray|smoke|rain.ribbon|snowflake|sky.dome/i.test(o.name))return;
 const car=/^(high|far|medium|distant) (body|front-|rear-)/.test(o.name);
 for(const m of Array.isArray(o.material)?o.material:[o.material]){if(install(m,car,uniforms)){count++;if(!m.transparent && m.blending===T.NormalBlending)blended.push(m);}}
 });
 function update(camera,player,dt,enabled=true){
 const progress=nearestIndex(track,player),a=track.samples[Math.floor(progress)],b=track.samples[(Math.floor(progress)+1)%track.n],heading=(Number.isFinite(player.yaw)&&(b.x-a.x)*Math.sin(player.yaw)+(b.z-a.z)*Math.cos(player.yaw)<-.05)?-1:1;
 const pPerMetre=track.n/track.length;
 for(let i=0;i<4;i++)poseAt(track,progress+stops[i]*pPerMetre*heading,pts[i]);
 // Cover a player on the outside edge too, without transplanting the lower
 // road onto a straight line or losing its elevation through a banked turn.
 pts[1].x=player.x;pts[1].z=player.z;pts[1].y=Math.max(pts[1].y,player.y+.58);
 const eye=camera.position;
 elapsed+=dt;hold=Math.max(0,hold-dt);
 const deck=enabled?footprint.above(player,progress):null;
 s.underBridge=Boolean(deck);s.deckIndex=deck?.index??null;s.deckClearance=deck?.clearance??0;
 const inspected=Boolean(deck)&&(elapsed>=.07||lastEye.distanceToSquared(eye)>2.4||previous<0||Math.min(Math.abs(progress-previous),track.n-Math.abs(progress-previous))>6);
 if(inspected){s.tests++;previous=progress;lastEye.copy(eye);elapsed=0;let found=0;
 // Foreground terrain is eligible ONLY while the actual car is underneath a deck.
 const nearCross=true;
 for(let i=0;i<4&&!found;i++){const q=pts[i],local=mod(Math.floor(progress+stops[i]*pPerMetre*heading),track.n),r=track.samples[local];
 for(const factor of offsets){const off=factor*track.width,x=q.x+(r.nx||0)*off,z=q.z+(r.nz||0)*off;
 const code=grid.ray(eye,x,q.y,z,progress,nearCross);if(code){found=code;s.hit=[x,q.y,z];break;}}}
 if(found){hold=.17;s.reason=found===1?'upper road':'foreground terrain/structure';}
 }
 if(!deck){hold=0;previous=-1;s.hit=null;s.reason='none';}
 s.blocked=Boolean(deck)&&hold>0;
 // Smooth the opening as usual, but taper the rim within the last metre
 // of the real deck. Once outside the footprint it is strictly opaque.
 const edge=deck?sm(0,1.0,deck.clearance):0;
 s.fade=deck?Math.min(edge,fadeStep(s.fade,s.blocked?1:0,dt)):0;
 if(!s.blocked&&s.fade<.003){s.fade=0;s.reason='none';}
 uniforms.dmBridgeOpen.value=s.fade;const active=s.fade>0;if(active!==blending){blending=active;for(const m of blended)m.blending=active?T.CustomBlending:T.NormalBlending;}if(!active)return;
 uniforms.dmBridgeProgress.value.x=progress/pPerMetre;const ph=progress/track.n*(Math.PI*2);uniforms.dmBridgePhase.value.x=Math.cos(ph);uniforms.dmBridgePhase.value.y=Math.sin(ph);
 uniforms.dmBridgeLower.value=player.y;
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;const half=uniforms.dmBridgeWidth.value;
 for(let i=0;i<4;i++){const w=pts[i];at.copy(w).applyMatrix4(camera.matrixWorldInverse);anchors[i].set(at.x,at.y,-at.z,w.y-.58);}
 for(let j=0;j<3;j++){
  const aa=atk.copy(anchors[j]),bb=btk.copy(anchors[j+1]),inv=uniforms.dmBridgeInv.value,near=.25;
  if(aa.z<near && bb.z<near){inv.setComponent(j,-1);continue;}
  if(aa.z<near)aa.lerp(bb,(near-aa.z)/(bb.z-aa.z));
  if(bb.z<near)bb.lerp(aa,(near-bb.z)/(aa.z-bb.z));
  for(let k=0;k<2;k++){const a=k===0?aa:bb;
   const z=1/a.z;a.set(a.x*z,a.y*z,z,a.w*z);
   minX=Math.min(minX,a.x-half*z);maxX=Math.max(maxX,a.x+half*z);minY=Math.min(minY,a.y-half*z);maxY=Math.max(maxY,a.y+half*z);
  }
  segs[j].copy(aa);const d=deltas[j].copy(bb).sub(aa);
  inv.setComponent(j,1/Math.max(1e-9,d.x*d.x+d.y*d.y));
 }
 uniforms.dmBridgeLimits.value.set(minX,minY,maxX,maxY);
 }
 return {update,state:s,get opacity(){return s.fade},overlayCount:0,get materialCount(){return count}};
}
