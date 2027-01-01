// V31 foreground visibility. Only scenery is eligible: road, ground, vehicles,
// cutaway bridges and their piers/barriers retain their own visibility rules.
// Evaluate the actual visible fragment (view depth and elevation), not a
// screen overlay. Tall city buildings additionally fade as complete families
// when their real box-shaped body intersects the camera -> road sightline.
import * as T from 'three';
import {routePose,rampElevation,inJumpGap} from './race-engine.js';

const STEPS=[-8,0,8,17,28],MAX_FAMILIES=4;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/Math.max(1e-9,b-a));return t*t*(3-2*t);};
export function sceneryEligible(o){
 if(!o?.isMesh||!o.geometry?.attributes?.position||o.userData?.elevatedRoadDeck)return false;
 const n=o.name||'';
 if(/^Circuit details /.test(n))return !/bridge|girder|pier|gantry|barrier|curb|kerb|deck|guardrail|safety|tyre|roadMark|roadArrow|crosswalk/i.test(n);
 if(/^Crafted landmark /.test(n))return true;
 if(/^Circuit botanical |^Circuit groundcover |^Roadside (?:hedge|rock|vine|planter|cactus|wheat|grass|activity)\b/.test(n))return true;
 return /^(?:(?:Deciduous|Pine|Palm|Conifer|Botanical) (?:crown|trunk|foliage|leaf|bark|canopy)|Branch leaf sprays|Curved palm fronds|Layered alpine boughs|Snow on conifer boughs)/i.test(n);
}
function toView(camera,p,out){out.set(p.x,p.y,p.z).applyMatrix4(camera.matrixWorldInverse);return out;}
function anchor(camera,p,out,v){
 toView(camera,p,v);const d=-v.z;
 return d>.25?out.set(v.x/d,v.y/d,1/d,p.y/d):out.set(0,0,0,0);
}
export function makeSceneryProjection(track,camera,player){
 camera.updateMatrixWorld(true);
 const endpoints=STEPS.map(()=>new T.Vector4()),spans=STEPS.slice(1).map(()=>new T.Vector4()),v=new T.Vector3();
 const car={x:player.x,y:player.y+.78,z:player.z},guard=anchor(camera,car,new T.Vector4(),v);
 const progress=Number.isFinite(player.progress)?player.progress:0,pose=routePose(track,progress);
 const direction=(player.vx||0)*Math.sin(pose.yaw)+(player.vz||0)*Math.cos(pose.yaw)<-2?-1:1;
 const points=STEPS.map(m=>{
  if(m===0)return car;
  const p=progress+track.n/track.length*m*direction,q=routePose(track,p);
  if(track.stuntGap&&inJumpGap(p))return null;
  return {x:q.x,y:q.y+(track.stuntGap?rampElevation(p):0)+.25,z:q.z};
 });
 points.forEach((p,i)=>p&&anchor(camera,p,endpoints[i],v));
 let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
 const width=track.width*.56+1.15;
 for(const p of endpoints){if(p.z<=0)continue;const r=width*p.z;xmin=Math.min(xmin,p.x-r);xmax=Math.max(xmax,p.x+r);ymin=Math.min(ymin,p.y-r);ymax=Math.max(ymax,p.y+r);}
 for(let i=0;i<spans.length;i++){const a=endpoints[i],b=endpoints[i+1],s=spans[i];s.copy(b).sub(a);}
 return {points,endpoints,spans,guard,width,playerY:player.y,limits:new T.Vector4(xmin,ymin,xmax,ymax)};
}
// CPU mirror of core shader. A low wall at the road's elevation, an object
// behind the target, or scenery nowhere near the sightline remains opaque.
export function sceneryCoverage(fragment,camera,p){
 const v=toView(camera,fragment,new T.Vector3()),d=-v.z;if(d<=.001)return 1;
 const x=v.x/d,y=v.y/d,g=p.guard;
 let k=1;
 if(g.z>0&&d*g.z<1-.15*g.z&&fragment.y>p.playerY+1.0){
  const r=Math.hypot(x-g.x,y-g.y)/Math.max(.001,g.z);
  k=Math.min(k,1-(1-smooth(2.55,3.85,r))*smooth(1,1.4,fragment.y-p.playerY));
 }
 if(x<p.limits.x||y<p.limits.y||x>p.limits.z||y>p.limits.w)return k;
 for(let i=0;i<p.spans.length;i++){
  const a=p.endpoints[i],b=p.endpoints[i+1],s=p.spans[i];
  if(a.z<=0||b.z<=0)continue;
  const t=clamp(((x-a.x)*s.x+(y-a.y)*s.y)/Math.max(1e-8,s.x*s.x+s.y*s.y)),iz=a.z+t*s.z;
  if(d*iz>=1-.16*iz)continue;
  const rise=fragment.y-(a.w+t*s.w)/iz;
  if(rise<=.82)continue;
  const r=Math.hypot(x-a.x-t*s.x,y-a.y-t*s.y)/iz;
  k=Math.min(k,1-(1-smooth(p.width-1.2,p.width,r))*smooth(.82,1.32,rise));
 }
 return k;
}
// Real box-shaped towers already use instanced geometry. Keep their assets
// and materials unmodified, only record the true transform bounds of each
// body (not a single whole-city batch bounding sphere). Extend the family
// to encompass the separate roof, windows, decorative rails and trim.
export function collectTowerFamilies(root){
 const out=[],byCenter=new Map(),mx=new T.Matrix4(),box=new T.Box3();
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!o.isInstancedMesh||!/^Circuit details (?:box|urbanBlock)\|tower(?:Brick|Concrete|Metal)?$/.test(o.name))return;
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,mx);mx.premultiply(o.matrixWorld);
   box.copy(o.geometry.boundingBox).applyMatrix4(mx);
   if(box.max.y-box.min.y<1.15||box.max.x-box.min.x<2.5||box.max.z-box.min.z<2.5)continue;
   const section=box.clone(),center=section.getCenter(new T.Vector3());
   const key=Math.round(center.x*1000)+','+Math.round(center.z*1000);
   let f=byCenter.get(key);if(!f){f={body:section.clone(),sections:[],family:section.clone(),fade:0,index:out.length};out.push(f);byCenter.set(key,f);}
   else f.body.union(section);f.sections.push(section);
  }
 });
 for(const f of out){f.family.copy(f.body);f.family.min.x-=.84;f.family.min.z-=.84;f.family.max.x+=.84;f.family.max.z+=.84;f.family.max.y+=2.6;}
 return out;
}
export function towerSightHits(families,eye,projection){
 const hits=[],ray=new T.Ray(),to=new T.Vector3(),hit=new T.Vector3();
 for(const f of families){
  let closest=Infinity;
  // Primary and immediately next road endpoints, not distant scenery.
  for(let i=1;i<4;i++){
   const p=projection.points[i];if(!p)continue;
   to.set(p.x,p.y,p.z).sub(eye);const len=to.length();if(len<.2)continue;
   ray.origin.copy(eye);ray.direction.copy(to).multiplyScalar(1/len);
   for(const section of f.sections||[f.body]){
    if(section.containsPoint(eye)){closest=0;break;}
    if(ray.intersectBox(section,hit)){const d=eye.distanceTo(hit);if(d<len-.2)closest=Math.min(closest,d);}
   }
   if(closest===0)break;
  }
  if(closest<Infinity)hits.push({f,d:closest});
 }
 return hits.sort((a,b)=>a.d-b.d).slice(0,MAX_FAMILIES);
}
const shader=`
varying vec4 dmSceneP;
uniform float dmSceneEnabled,dmScenePlayerY,dmSceneWidth;
uniform vec4 dmSceneGuard,dmSceneLimits;
uniform vec4 dmSceneAnchor[5],dmSceneDelta[4];
uniform vec4 dmSceneBoxMin[4],dmSceneBoxMax[4];
float dmSceneThreshold(){
 vec2 p=mod(floor(gl_FragCoord.xy),4.);
 float a=mod(p.x,2.)*2.+mod(p.y,2.),b=floor(p.x*.5)*2.+floor(p.y*.5);
 return (mod(a*3.,4.)*4.+mod(b*3.,4.)+.5)/16.;
}
float dmSceneCover(){
 if(dmSceneEnabled<.5)return 1.;
 float d=-dmSceneP.z; if(d<=.001)return 1.;
 vec2 q=dmSceneP.xy/d;
 float k=1.,rise=dmSceneP.w-dmScenePlayerY;
 if(dmSceneGuard.z>0.&&d*dmSceneGuard.z<1.-.15*dmSceneGuard.z&&rise>1.){
  float r=length(q-dmSceneGuard.xy)/dmSceneGuard.z;
  k=min(k,1.-(1.-smoothstep(2.55,3.85,r))*smoothstep(1.,1.4,rise));
 }
 if(all(greaterThanEqual(q,dmSceneLimits.xy))&&all(lessThanEqual(q,dmSceneLimits.zw))){
  for(int i=0;i<4;i++){
   vec4 a=dmSceneAnchor[i],s=dmSceneDelta[i];
   if(a.z<=0.||a.z+s.z<=0.)continue;
   vec2 v=q-a.xy;float t=clamp(dot(v,s.xy)/max(1.e-8,dot(s.xy,s.xy)),0.,1.);
   float iz=a.z+t*s.z;
   if(d*iz>=1.-.16*iz)continue;
   float r=dmSceneP.w-(a.w+t*s.w)/iz;
   if(r<=.82)continue;
   float dist=length(v-t*s.xy)/iz;
   k=min(k,1.-(1.-smoothstep(dmSceneWidth-1.2,dmSceneWidth,dist))*smoothstep(.82,1.32,r));
  }
 }
 // Nearby tall tower bodies, their attached facade glass and trim all use
 // the same family bounds. A mask on the wall alone leaves floating windows.
 if(rise>.82&&dmSceneGuard.z>0.&&dmSceneBoxMin[0].w>0.){
  vec3 world=cameraPosition+vec3(dot(dmSceneP.xyz,viewMatrix[0].xyz),dot(dmSceneP.xyz,viewMatrix[1].xyz),dot(dmSceneP.xyz,viewMatrix[2].xyz));
  for(int i=0;i<4;i++){
   vec4 a=dmSceneBoxMin[i],b=dmSceneBoxMax[i];
   if(a.w>0.&&all(greaterThanEqual(world,a.xyz))&&all(lessThanEqual(world,b.xyz)))
    k=min(k,1.-a.w*smoothstep(.82,1.32,rise));
  }
 }
 return k;
}`;
function install(material,uniforms){
 if(!material?.isMaterial||material.isShaderMaterial||material.isSpriteMaterial||material.isPointsMaterial||material.isLineBasicMaterial||material.userData?.dmSceneryInstalled)return false;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey(),transparent=material.transparent;
 material.userData.dmSceneryInstalled=true;
 material.onBeforeCompile=function(s,r){
  previous.call(this,s,r);
  if(!s.vertexShader.includes('#include <project_vertex>')||!s.fragmentShader.includes('#include <opaque_fragment>'))return;
  Object.assign(s.uniforms,uniforms);
  s.vertexShader='varying vec4 dmSceneP;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   dmSceneP=vec4(mvPosition.xyz,cameraPosition.y+dot(mvPosition.xyz,viewMatrix[1].xyz));`);
  s.fragmentShader=s.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/,m=>`${shader}\n${m}\nfloat dmSceneVisibility=dmSceneCover();\nif(dmSceneVisibility<.004${transparent?'':' || (dmSceneVisibility<.999 && dmSceneVisibility<dmSceneThreshold())'})discard;`);
  if(transparent)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\n gl_FragColor.a*=dmSceneVisibility;');
 };
 material.customProgramCacheKey=()=>key+'-dm31-scenery-coverage-'+transparent;
 material.needsUpdate=true;return true;
}
export function createSceneryOcclusion(root,track){
 const families=collectTowerFamilies(root),protectedMaterials=new Set(),members=[],cloned=new Map();
 root.traverse(o=>{
  if(!o.isMesh)return;
  const materials=Array.isArray(o.material)?o.material:[o.material];
  if(sceneryEligible(o))members.push(o);else for(const m of materials)protectedMaterials.add(m);
 });
 const uniforms={dmSceneEnabled:{value:0},dmScenePlayerY:{value:0},dmSceneWidth:{value:1},
  dmSceneGuard:{value:new T.Vector4()},dmSceneLimits:{value:new T.Vector4()},
  dmSceneAnchor:{value:STEPS.map(()=>new T.Vector4())},dmSceneDelta:{value:STEPS.slice(1).map(()=>new T.Vector4())},
  dmSceneBoxMin:{value:Array.from({length:MAX_FAMILIES},()=>new T.Vector4())},dmSceneBoxMax:{value:Array.from({length:MAX_FAMILIES},()=>new T.Vector4())}};
 let installed=0;
 for(const o of members){
  function own(m){
   if(protectedMaterials.has(m)){
    if(!cloned.has(m)){const c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey.bind(m);cloned.set(m,c);}
    m=cloned.get(m);
   }
   if(install(m,uniforms))installed++;
   return m;
  }
  o.material=Array.isArray(o.material)?o.material.map(own):own(o.material);
 }
 const eye=new T.Vector3(),state={enabled:false,families:families.length,activeFamilies:0,eligibleMeshes:members.length,materials:installed};
 function update(camera,player,dt,enabled=true){
  uniforms.dmSceneEnabled.value=enabled?1:0;state.enabled=!!enabled;
  if(!enabled){for(const f of families)f.fade=0;for(const a of uniforms.dmSceneBoxMin.value)a.w=0;state.activeFamilies=0;return;}
  const p=makeSceneryProjection(track,camera,player);
  uniforms.dmSceneGuard.value.copy(p.guard);uniforms.dmSceneLimits.value.copy(p.limits);
  uniforms.dmSceneWidth.value=p.width;uniforms.dmScenePlayerY.value=p.playerY;
  p.endpoints.forEach((a,i)=>uniforms.dmSceneAnchor.value[i].copy(a));p.spans.forEach((a,i)=>uniforms.dmSceneDelta.value[i].copy(a));
  camera.getWorldPosition(eye);
  const hits=towerSightHits(families,eye,p),hitSet=new Set(hits.map(h=>h.f));
  for(const f of families){const target=hitSet.has(f)?1:0;f.fade=target+(f.fade-target)*Math.exp(-Math.max(0,dt)/(target?.07:.18));if(f.fade<.004)f.fade=0;}
  // An orbit/replay cut can teleport the eye inside a solid wall in one
  // frame. In that case clipping must be immediate, then normal recovery.
  for(const h of hits)if(h.d===0)h.f.fade=1;
  const active=[...hits.map(h=>h.f),...families.filter(f=>f.fade>0&&!hitSet.has(f)).sort((a,b)=>b.fade-a.fade)].slice(0,MAX_FAMILIES);
  for(let i=0;i<MAX_FAMILIES;i++){
   const f=active[i],a=uniforms.dmSceneBoxMin.value[i],b=uniforms.dmSceneBoxMax.value[i];
   if(f){a.set(f.family.min.x,f.family.min.y,f.family.min.z,f.fade);b.set(f.family.max.x,f.family.max.y,f.family.max.z,0);}else a.w=0;
  }
  state.activeFamilies=active.length;
 }
 return {update,state,uniforms,families};
}
