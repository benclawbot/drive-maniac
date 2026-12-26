import * as T from 'three';
const structural=/Scanned asphalt|Cast grey slab|Curb red|Curb ivory|Rounded graphite impact|Worn arrow paint|Jump warning ochre/i;
const deck=/Scanned asphalt|Cast grey slab|Curb red|Curb ivory|Rounded graphite impact/i;
export function bridgeCandidate(track,camera,target,playerY){
 const dy=target.y-camera.y;if(Math.abs(dy)<.05)return false;
 const radius=track.width*.5+2.3,r2=radius*radius;
 // Cheap broad phase: intersect the view ray with the height of every
 // alternate route sample. A higher branch must actually be near that ray.
 for(let i=0;i<track.samples.length;i+=2){
  const s=track.samples[i];if(s.y<playerY+1.15)continue;
  const t=(s.y-camera.y)/dy;if(t<-.03||t>1.10)continue;
  const u=Math.max(0,Math.min(1,t)),x=camera.x+(target.x-camera.x)*u,z=camera.z+(target.z-camera.z)*u;
  if((s.x-x)**2+(s.z-z)**2<r2)return true;
 }
 return false;
}
export function fadeStep(value,target,dt){return target+(value-target)*Math.exp(-dt/(target>value?.115:.22));}
export function bridgeMask(point,center,playerY,radius=6.2){
 const d=Math.hypot(point.x-center.x,point.z-center.z);const smooth=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 return (1-smooth(radius*.65,radius,d))*smooth(playerY+1.1,playerY+1.8,point.y);
}
// Persistent mesh partitions. Only the triangles within the fade area are
// drawn in the transparent pass, so all other deck/road pieces retain their
// normal opaque depth and sorting. No stipple, no screen noise.
function geometryView(source,indices){
 const g=new T.BufferGeometry();
 for(const [name,a] of Object.entries(source.attributes))g.setAttribute(name,a);
 g.setIndex(indices);g.boundingBox=source.boundingBox;g.boundingSphere=source.boundingSphere;
 return g;
}
function partition(o,ghostMat){
 const original=o.geometry;
 if(!original.index||Array.isArray(o.material))return null;
 original.computeBoundingBox();original.computeBoundingSphere();o.updateMatrixWorld(true);
 const p=original.attributes.position,idx=original.index.array,Type=idx.constructor,groups=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 for(let i=0;i<idx.length;i+=3){
  a.fromBufferAttribute(p,idx[i]).applyMatrix4(o.matrixWorld);b.fromBufferAttribute(p,idx[i+1]).applyMatrix4(o.matrixWorld);c.fromBufferAttribute(p,idx[i+2]).applyMatrix4(o.matrixWorld);
  const midX=(a.x+b.x+c.x)/3,midY=(a.y+b.y+c.y)/3,midZ=(a.z+b.z+c.z)/3;
  const key=[Math.floor(midX/3),Math.floor(midY/2),Math.floor(midZ/3)].join(':');
  let group=groups.get(key);if(!group)groups.set(key,group={key,indices:[],minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,maxY:-Infinity,minY:Infinity});
  group.indices.push(idx[i],idx[i+1],idx[i+2]);for(const v of [a,b,c]){group.minX=Math.min(group.minX,v.x);group.maxX=Math.max(group.maxX,v.x);group.minZ=Math.min(group.minZ,v.z);group.maxZ=Math.max(group.maxZ,v.z);group.maxY=Math.max(group.maxY,v.y);group.minY=Math.min(group.minY,v.y);}
 }
 const chunks=[...groups.values()];for(const g of chunks)g.indices=new Type(g.indices);
 const baseIndex=new T.BufferAttribute(new Type(idx.length),1).setUsage(T.DynamicDrawUsage),fadeIndex=new T.BufferAttribute(new Type(idx.length),1).setUsage(T.DynamicDrawUsage);
 const base=geometryView(original,baseIndex),faded=geometryView(original,fadeIndex);
 const proxy=new T.Mesh(original,o.material);proxy.matrixWorld.copy(o.matrixWorld);proxy.matrixAutoUpdate=false;
 const overlay=new T.Mesh(faded,ghostMat);overlay.name='Underpass translucent '+o.name;overlay.visible=false;overlay.castShadow=false;overlay.receiveShadow=true;overlay.frustumCulled=o.frustumCulled;
 const name=o.material.name;overlay.renderOrder=/graphite/.test(name)?21:/Curb/.test(name)?20:/asphalt/.test(name)?19:18;
 o.add(overlay);let signature='';
 function select(center,playerY,radius,active){
  if(!active){if(signature){o.geometry=original;overlay.visible=false;signature='';}return;}
  const selected=new Set(),rr=(radius+1.0)**2;
  for(const group of chunks){
   // Do not partition the road being driven on. Include all higher
   // triangles capable of shading the continuous spatial fade.
   if(group.maxY<playerY+1.10)continue;
   const x=Math.max(group.minX,Math.min(group.maxX,center.x)),z=Math.max(group.minZ,Math.min(group.maxZ,center.z));
   if((x-center.x)**2+(z-center.z)**2<=rr)selected.add(group.key);
  }
  const key=[...selected].join('|');if(key===signature)return;signature=key;
  if(!selected.size){o.geometry=original;overlay.visible=false;return;}
  let bn=0,fn=0;for(const group of chunks){if(selected.has(group.key)){fadeIndex.array.set(group.indices,fn);fn+=group.indices.length;}else{baseIndex.array.set(group.indices,bn);bn+=group.indices.length;}}
  base.setDrawRange(0,bn);faded.setDrawRange(0,fn);baseIndex.needsUpdate=true;fadeIndex.needsUpdate=true;o.geometry=base;overlay.visible=fn>0;
 }
 return {proxy,overlay,select};
}
export function createBridgeVisibility(course,track){
 const uniforms={bridgeFade:{value:0},bridgeCenter:{value:new T.Vector3()},bridgePlayerY:{value:0},bridgeRadius:{value:6.2}};
 const originals=[],pieces=[],materials=new Map(),ray=new T.Raycaster(),direction=new T.Vector3(),target=new T.Vector3(),hit=new T.Vector3(),centerGoal=new T.Vector3();
 const state={fade:0,blocked:false,tests:0,hit:null};let elapsed=1,hold=0,initialized=false;
 course.updateMatrixWorld(true);
 course.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.visible&&!Array.isArray(o.material)&&structural.test(o.material.name)&&o.geometry.index)originals.push(o);});
 function fadeMaterial(m){
  if(materials.has(m))return materials.get(m);
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey(),ghost=m.clone();ghost.userData={...m.userData};ghost.name=m.name+' translucent bridge';ghost.transparent=true;ghost.depthWrite=false;ghost.opacity=1;
  ghost.onBeforeCompile=shader=>{
   previous.call(ghost,shader);Object.assign(shader.uniforms,uniforms);
   shader.vertexShader='varying vec3 bridgeWorld;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    bridgeWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
   `);
   shader.fragmentShader='varying vec3 bridgeWorld; uniform float bridgeFade; uniform vec3 bridgeCenter; uniform float bridgePlayerY; uniform float bridgeRadius;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float bridgeRegion=bridgeFade*(1.0-smoothstep(bridgeRadius*.65,bridgeRadius,length(bridgeWorld.xz-bridgeCenter.xz)))*smoothstep(bridgePlayerY+1.1,bridgePlayerY+1.8,bridgeWorld.y);
    #include <opaque_fragment>
    gl_FragColor.a*=1.0-.84*bridgeRegion;
   `);
  };
  ghost.customProgramCacheKey=()=>key+'-local-bridge-alpha-v2';ghost.needsUpdate=true;materials.set(m,ghost);return ghost;
 }
 for(const o of originals){const part=partition(o,fadeMaterial(o.material));if(part)pieces.push({...part,isDeck:deck.test(o.material.name)});}
 const candidates=pieces.filter(p=>p.isDeck).map(p=>p.proxy);
 function inspect(camera,player){
  target.set(player.x,player.y+.76,player.z);
  if(!bridgeCandidate(track,camera.position,target,player.y))return false;
  direction.copy(target).sub(camera.position);const d=direction.length();
  if(d<.25)return false;ray.set(camera.position,direction.normalize());ray.near=.10;ray.far=d-.12;
  state.tests++;const obstruction=ray.intersectObjects(candidates,false).find(h=>h.point.y>player.y+1.15);
  if(!obstruction)return false;hit.copy(obstruction.point);return true;
 }
 function update(camera,player,dt){
  uniforms.bridgePlayerY.value=player.y;elapsed+=dt;hold=Math.max(0,hold-dt);
  if(elapsed>.09){elapsed=0;if(inspect(camera,player)){hold=.16;centerGoal.copy(hit);state.hit=hit.toArray();if(!initialized||state.fade<.03){uniforms.bridgeCenter.value.copy(hit);initialized=true;}}}
  state.blocked=hold>0;state.fade=fadeStep(state.fade,state.blocked?1:0,dt);
  if(state.fade<.003&&!state.blocked)state.fade=0;
  uniforms.bridgeFade.value=state.fade;
  uniforms.bridgeCenter.value.lerp(centerGoal,1-Math.exp(-dt*16));
  for(const part of pieces)part.select(uniforms.bridgeCenter.value,player.y,uniforms.bridgeRadius.value,state.fade>.003);
 }
 return {update,state,get opacity(){return state.fade},overlayCount:pieces.length};
}
