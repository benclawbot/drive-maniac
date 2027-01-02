import * as T from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {composeVehicleFrames} from './vehicle-presentation.js';

// Two cached, nested static sun shadow bands plus an independently refreshed
// local dynamic car silhouette map. This is not three full-scene shadow draws.
// Only the first directional source contributes radiance; the other two are
// zero-energy shadow-map producers. All original single-light shaders remain
// exactly on their original compile branch.
export const CAR_SHADOW_LAYER=7;
const SUN_DIRECTION=new T.Vector3(-80,46,39).normalize();
const UNIT_SCALE=new T.Vector3(.84,.84,.84);
const baseChunk=T.ShaderChunk.lights_fragment_begin;
const dirAnchor='#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
const DYNAMIC_SHADOW_BODY=`
#if ( NUM_DIR_LIGHTS == 3 ) && defined( RE_Direct ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS == 3 )
    getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    if( directLight.visible && receiveShadow ){
      vec3 sm = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
      vec3 sf = vDirectionalShadowCoord[1].xyz / vDirectionalShadowCoord[1].w;
      float edgeM = max(abs(sm.x-.5),abs(sm.y-.5))*2.;
      float edgeF = max(abs(sf.x-.5),abs(sf.y-.5))*2.;
      float weightM = 1.-smoothstep(.70,.94,edgeM);
      float weightF = 1.-smoothstep(.83,.97,edgeF);
      float staticVisibility=1.;
      if(weightF>.001 && weightM<.999){
       DirectionalLightShadow dmFar = directionalLightShadows[1];
       staticVisibility=mix(1.,getShadow(directionalShadowMap[1],dmFar.shadowMapSize,dmFar.shadowIntensity,dmFar.shadowBias,dmFar.shadowRadius,vDirectionalShadowCoord[1]),weightF);
      }
      if(weightM>.001){
       DirectionalLightShadow dmMid = directionalLightShadows[0];
       staticVisibility=mix(staticVisibility,getShadow(directionalShadowMap[0],dmMid.shadowMapSize,dmMid.shadowIntensity,dmMid.shadowBias,dmMid.shadowRadius,vDirectionalShadowCoord[0]),weightM);
      }
      #ifndef DM_NO_CAR_PROXY_SHADOW
       vec3 sd = vDirectionalShadowCoord[2].xyz / vDirectionalShadowCoord[2].w;
       float edgeD=max(abs(sd.x-.5),abs(sd.y-.5))*2.;
       float fadeD=1.-smoothstep(.72,.96,edgeD);
       if(fadeD>.001){
        DirectionalLightShadow dmDynamic = directionalLightShadows[2];
        float moving=mix(1.,getShadow(directionalShadowMap[2],dmDynamic.shadowMapSize,dmDynamic.shadowIntensity,dmDynamic.shadowBias,dmDynamic.shadowRadius,vDirectionalShadowCoord[2]),fadeD);
        staticVisibility=min(staticVisibility,moving);
       }
      #endif
      directLight.color*=staticVisibility;
    }
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`;
export function installShadowBandsShader(){
 if(T.ShaderChunk.lights_fragment_begin.includes('float staticVisibility=1.;'))return true;
 if(T.ShaderChunk.lights_fragment_begin!==baseChunk||baseChunk.split(dirAnchor).length!==2)return false;
 T.ShaderChunk.lights_fragment_begin=baseChunk.replace(dirAnchor,DYNAMIC_SHADOW_BODY);
 return true;
}
export function supportedShadowBands(renderer,mobile=false){
 if(mobile||!renderer?.capabilities||renderer.capabilities.maxTextureSize<2048)return false;
 // Existing PBR + painted cars use many maps; keep 2 safe sampler slots.
 const gl=renderer.getContext?.();
 try{return !!gl&&gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)>=24;}catch{return false;}
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const directionList=(n)=>{let a=[];for(let x=-n;x<=n;x++)for(let y=-n;y<=n;y++)for(let z=-n;z<=n;z++)if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))===n)a.push(new T.Vector3(x,y,z).normalize());return a};
const hullDirections=directionList(2),wheelDirections=directionList(1);
const v=new T.Vector3(),transform=new T.Matrix4(),wp=new T.Vector3(),mt=new T.Matrix4();
// Derive actual low-LOD silhouette hulls from mesh vertices, never invent a
// generic box or substitute a player's alternate model. Body and wheel sets
// are separate so the existing sprung/ground frames remain authoritative.
function hull(parts,dirs){
 if(!parts.length)return null;
 const max=dirs.map(()=>-Infinity),supports=dirs.map(()=>new T.Vector3());
 for(const part of parts){
  const g=part.batch.geometry,a=g.getAttribute('position');if(!a)continue;
  mt.makeTranslation(part.pivot.x,part.pivot.y,part.pivot.z).multiply(part.local);
  for(let i=0;i<a.count;i++){
   v.fromBufferAttribute(a,i).applyMatrix4(mt);
   for(let j=0;j<dirs.length;j++){let d=v.dot(dirs[j]);if(d>max[j]){max[j]=d;supports[j].copy(v);}}
  }
 }
 const unique=[...new Map(supports.filter((_,i)=>Number.isFinite(max[i])).map(v=>[v.toArray().map(x=>Math.round(x*1e5)).join(','),v])).values()];
 if(unique.length<4)return null;
 try{return new ConvexGeometry(unique);}catch{return null;}
}
export function buildVehicleShadowHull(parts){
 const body=hull(parts.filter(p=>p.name==='body'),hullDirections);
 const wheels=['front-left','front-right','rear-left','rear-right'].map(n=>hull(parts.filter(p=>p.name===n),wheelDirections)).filter(Boolean);
 const wheelBody=wheels.length?mergeGeometries(wheels,false):null;for(const w of wheels)w.dispose();
 return {body,wheels:wheelBody};
}
const materialList=m=>Array.isArray(m)?m:[m];
export function preventProxySelfShadow(parts){
 for(const p of parts??[])for(const m of materialList(p.batch.material)){m.defines={...(m.defines||{}),DM_NO_CAR_PROXY_SHADOW:1};m.needsUpdate=true;}
}
function createProxyMeshes(scene,parts,capacity){
 const h=buildVehicleShadowHull(parts),mat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide});
 const make=(g,n)=>{
  if(!g)return null;const b=new T.InstancedMesh(g,mat,capacity);b.name='Dynamic sun proxy '+n;b.count=0;b.castShadow=true;b.receiveShadow=false;b.frustumCulled=false;b.layers.set(CAR_SHADOW_LAYER);scene.add(b);return b;
 };
 const body=make(h.body,'body'),wheels=make(h.wheels,'wheels');
 return {body,wheels,parts,mat,triangles:(h.body?.getAttribute('position')?.count??0)/3+(h.wheels?.getAttribute('position')?.count??0)/3,dispose(){for(const p of [body,wheels])if(p){p.removeFromParent();p.geometry.dispose();p.dispose();}mat.dispose();}};
}
const camBasis=new T.Matrix4().lookAt(SUN_DIRECTION,new T.Vector3(0,0,0),new T.Vector3(0,1,0));
const axisX=new T.Vector3().setFromMatrixColumn(camBasis,0),axisY=new T.Vector3().setFromMatrixColumn(camBasis,1);
export function snappedShadowCenter(center,radius,resolution,out=new T.Vector3()){
 const step=2*radius/resolution,x=center.dot(axisX),y=center.dot(axisY);
 return out.copy(center).addScaledVector(axisX,Math.round(x/step)*step-x).addScaledVector(axisY,Math.round(y/step)*step-y);
}
const same=(a,b)=>Math.abs(a-b)<1e-6;
function newLight(name,resolution,layer){
 const l=new T.DirectionalLight(0xffffff,0);l.name=name;l.castShadow=true;
 l.shadow.mapSize.set(resolution,resolution);Object.assign(l.shadow.camera,{near:1,far:220});
 l.shadow.normalBias=layer===CAR_SHADOW_LAYER?.014:.016;l.shadow.bias=-.00008;l.shadow.radius=layer===CAR_SHADOW_LAYER?1.4:2.4;
 l.shadow.autoUpdate=false;l.shadow.camera.layers.set(layer);return l;
}
function mapPose(l,center,radius){
 const p=snappedShadowCenter(center,radius,l.shadow.mapSize.x);
 l.target.position.copy(p);l.position.copy(p).addScaledVector(SUN_DIRECTION,Math.hypot(80,46,39));
 const c=l.shadow.camera;Object.assign(c,{left:-radius,right:radius,top:radius,bottom:-radius});c.updateProjectionMatrix();l.shadow.needsUpdate=true;
}
export function createShadowBands(scene,renderer,{mobile=false}={}){
 const sun=scene.getObjectByName('Sun'),allowed=supportedShadowBands(renderer,mobile)&&!!sun;
 const originalShadowAuto=sun?.shadow.autoUpdate,originalRadius=sun?.shadow.radius;
 let enabled=false,far=null,dynamic=null,gt3=null,custom=null,stale=true,frame=0;
 const midCenter=new T.Vector3(Infinity,Infinity,Infinity),farCenter=midCenter.clone();
 let midR=0,farR=0,framesSinceFar=999,framesSinceMid=999;
 const counts={mid:0,far:0,dynamic:0},road=new T.Matrix4(),body=new T.Matrix4();
 function disposeMap(light){if(!light)return;light.shadow.dispose();light.removeFromParent();light.target.removeFromParent();}
 function disable(){
  if(!enabled)return;enabled=false;disposeMap(far);disposeMap(dynamic);far=dynamic=null;gt3?.dispose();custom?.dispose();gt3=custom=null;
  sun.shadow.autoUpdate=originalShadowAuto;sun.shadow.radius=originalRadius;sun.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true;stale=true;
 }
 function setEnabled(on){
  if(!on){disable();return false;}if(enabled)return true;if(!allowed||!installShadowBandsShader())return false;
  far=newLight('Far static sun shadow band',1024,0);dynamic=newLight('Live vehicle shadow band',1024,CAR_SHADOW_LAYER);
  // Stable scene insertion order: original Sun first, far static second,
  // dynamic proxy third. All cast shadows and the latter two radiance=0.
  scene.add(far,far.target,dynamic,dynamic.target);
  sun.shadow.autoUpdate=false;sun.shadow.radius=1.8;
  enabled=true;stale=true;return true;
 }
 function fit(center,d){
  if(!enabled)return false;
  if(!renderer.shadowMap.enabled){disable();return false;}
  frame++;framesSinceFar++;framesSinceMid++;
  // static mid/far regions are fitted in the fixed sun basis (not arbitrary
  // world rounding). Do not move transforms unless their map will redraw.
  const rMid=Math.round(clamp(d*.48,24,46)/4)*4,rFar=Math.round(clamp(d*.95,72,104)/8)*8,rDyn=Math.round(clamp(d*.36,15,31)/2)*2;
  const dm=midCenter.distanceTo(center),df=farCenter.distanceTo(center);
  if(stale||!same(rMid,midR)||dm>5.5||(framesSinceMid>=60)){
   mapPose(sun,center,rMid);midCenter.copy(center);midR=rMid;framesSinceMid=0;counts.mid++;
  }
  if(stale||!same(rFar,farR)||df>17||framesSinceFar>=180){
   // Stagger ordinary far refresh; correctness overrides on big teleports.
   if(stale||df>22||framesSinceMid>1){
    mapPose(far,center,rFar);farCenter.copy(center);farR=rFar;framesSinceFar=0;counts.far++;
   }
  }
  mapPose(dynamic,center,rDyn);counts.dynamic++;
  renderer.shadowMap.needsUpdate=true;stale=false;return true;
 }
 function syncCars(cars,parts,alternate,playerIndex,visible){
  if(!enabled)return;
  if(!gt3||gt3.parts!==parts){gt3?.dispose();gt3=createProxyMeshes(scene,parts,10);}
  if(custom?.parts!==alternate){custom?.dispose();custom=alternate?createProxyMeshes(scene,alternate,1):null;}
  let a=0,b=0;
  for(const car of cars){
   if(!visible(car))continue;const isAlt=!!custom&&car.id===playerIndex,p=isAlt?custom:gt3,i=isAlt?b++:a++;
   composeVehicleFrames(car,road,body,UNIT_SCALE);
   p.body?.setMatrixAt(i,body);p.wheels?.setMatrixAt(i,road);
  }
  for(const [p,count] of [[gt3,a],[custom,b]])if(p)for(const m of [p.body,p.wheels])if(m){m.count=count;m.instanceMatrix.needsUpdate=true;}
 }
 return {setEnabled,fit,syncCars,disable,invalidate(){stale=true;},get active(){return enabled;},get state(){return {enabled,allowed,mapSizes:enabled?[sun.shadow.mapSize.x,far.shadow.mapSize.x,dynamic.shadow.mapSize.x]:[],staticRadius:[midR,farR],updates:{...counts},proxyTriangles:enabled?(gt3?.triangles??0)+(custom?.triangles??0):0};}};
}
