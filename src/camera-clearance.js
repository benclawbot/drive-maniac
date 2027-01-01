// V65: collision-safe chase orbit. Static solid geometry is indexed once.
// Never fade the ground, change race physics, or alter the saved orbit setting.
import * as T from 'three';
import {createBridgeFootprint} from './bridge-visibility.js';
const CELL=8,EPS=1e-8,MAX_ELEV=1.545;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const terrainPattern=/sculpted connected cliff terraces|extended smooth coastal terrain|route.conforming.*terrain|hero terrain vertex color|layered terrain vertex color/i;
const roadPattern=/hero road|scanned asphalt|cast concrete slab sides|wide charcoal bumper wall|complete drivable closed course|elevated crossing road deck|elevated bridge slab|cast grey slab|continuous graded road shoulder|elevated crossing shoulder|stunt ramp|graphite triangular deck supports|steel longitudinal bridge girder/i;
const solidPattern=/linked cliff outcrop|(?:circuit details .*\|)(?:tower(?:Brick|Concrete|Metal)?|rock|cliff|mesa|mountain)|structural bridge pier|rail causeway support|crafted landmark .*building/i;
const materials=o=>Array.isArray(o.material)?o.material:[o.material];
export function cameraSolidKind(o){
 if(!o?.isMesh||!o.geometry?.attributes?.position||!o.visible)return null;
 const n=((o.name||'')+' '+materials(o).map(m=>m?.name||'').join(' ')).replace(/_/g,' ');
 if(/sky.dome|continuous terrain horizon|waterfall|water particles|shoreline froth|plunge pool|ground contact occlusion|tire drift|tyre drift|shadow|arrow|warning paint|chevron/i.test(n))return null;
 if(/coastal ocean|animated water|flowing river/i.test(n))return 'water';
 if(terrainPattern.test(n))return 'ground';
 if(roadPattern.test(n))return 'road';
 if(solidPattern.test(n))return 'solid';
 return null;
}
export function createCameraObstructionIndex(root,track){
 const grid=new Map(),entries=[],stamp=new Set(),ray=new T.Ray(),hit=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),v=new T.Vector3(),matrix=new T.Matrix4(),local=new T.Matrix4(),box=new T.Box3();
 const footprint=createBridgeFootprint(track),kindCounts={ground:0,road:0,solid:0,water:0};
 const key=(x,z)=>x+','+z;
 function add(item,x0,z0,x1,z1){
  const minX=Math.floor(x0/CELL),maxX=Math.floor(x1/CELL),minZ=Math.floor(z0/CELL),maxZ=Math.floor(z1/CELL);
  // Huge water surfaces are handled by their actual plane separately.
  if((maxX-minX+1)*(maxZ-minZ+1)>4096)return;
  const id=entries.length;Object.assign(item,{x0,z0,x1,z1});entries.push(item);kindCounts[item.kind]++;
  for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){const k=key(x,z);let q=grid.get(k);if(!q)grid.set(k,q=[]);q.push(id);}
 }
 const waters=[];
 root.updateMatrixWorld(true);
 root.traverseVisible(o=>{
  const kind=cameraSolidKind(o);if(!kind)return;
  const geo=o.geometry,p=geo.attributes.position;
  if(!geo.boundingBox)geo.computeBoundingBox();
  if(kind==='water'){
   box.copy(geo.boundingBox).applyMatrix4(o.matrixWorld);
   // Water is a surface, not a cutaway object. Protect near plane from the
   // displaced coastal waves without removing water from the scene.
   if(box.max.y-box.min.y<4){waters.push(box.clone());kindCounts.water++;}
   return;
  }
  if(kind==='solid'||o.isInstancedMesh){
   const count=o.isInstancedMesh?o.count:1;
   for(let i=0;i<count;i++){
    if(o.isInstancedMesh){o.getMatrixAt(i,local);matrix.multiplyMatrices(o.matrixWorld,local);}else matrix.copy(o.matrixWorld);
    box.copy(geo.boundingBox).applyMatrix4(matrix);
    if(box.max.y-box.min.y<1.3||box.max.x-box.min.x<.7||box.max.z-box.min.z<.7)continue;
    add({kind:'solid',box:box.clone(),name:o.name},box.min.x,box.min.z,box.max.x,box.max.z);
   }
   return;
  }
  const xyz=new Float32Array(p.count*3);
  for(let j=0;j<p.count;j++){v.fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld);v.toArray(xyz,j*3);}
  const ib=geo.index,n=ib?.count??p.count;
  for(let j=0;j<n;j+=3){
   const ia=(ib?ib.getX(j):j)*3,ib2=(ib?ib.getX(j+1):j+1)*3,ic=(ib?ib.getX(j+2):j+2)*3;
   if(ia+2>=xyz.length||ib2+2>=xyz.length||ic+2>=xyz.length)continue;
   const x0=Math.min(xyz[ia],xyz[ib2],xyz[ic]),x1=Math.max(xyz[ia],xyz[ib2],xyz[ic]),z0=Math.min(xyz[ia+2],xyz[ib2+2],xyz[ic+2]),z1=Math.max(xyz[ia+2],xyz[ib2+2],xyz[ic+2]);
   const y0=Math.min(xyz[ia+1],xyz[ib2+1],xyz[ic+1]),y1=Math.max(xyz[ia+1],xyz[ib2+1],xyz[ic+1]);
   add({kind,xyz,ia,ib:ib2,ic,y0,y1,name:o.name},x0,z0,x1,z1);
  }
 });
 function candidates(from,to){
  stamp.clear();
  const dx=to.x-from.x,dz=to.z-from.z;
  let x=Math.floor(from.x/CELL),z=Math.floor(from.z/CELL);
  const endX=Math.floor(to.x/CELL),endZ=Math.floor(to.z/CELL),sx=Math.sign(dx),sz=Math.sign(dz);
  let tx=sx?((x+(sx>0?1:0))*CELL-from.x)/dx:Infinity,tz=sz?((z+(sz>0?1:0))*CELL-from.z)/dz:Infinity;
  const ax=sx?CELL/Math.abs(dx):Infinity,az=sz?CELL/Math.abs(dz):Infinity;
  for(let i=0;i<256;i++){
   for(const k of grid.get(key(x,z))||[])stamp.add(k);
   if(x===endX&&z===endZ)break;
   if(tx<tz){x+=sx;tx+=ax;}else{z+=sz;tz+=az;}
  }
  return stamp;
 }
 const end=new T.Vector3();
 function obstruction(eye,target,player,{allowBridge=true}={}){
  ray.origin.copy(eye);ray.direction.subVectors(target,eye);const len=ray.direction.length();if(len<.4)return null;
  ray.direction.multiplyScalar(1/len);
  // A water/cliff surface between the near plane and the car is never
  // hidden. Keep the eye above any surrounding water even during a reset.
  for(const w of waters)if(eye.x>=w.min.x&&eye.x<=w.max.x&&eye.z>=w.min.z&&eye.z<=w.max.z&&eye.y<w.max.y+.56)return {kind:'water',name:'water surface',distance:0};
  let best=null,closest=len-.3,bridgeTest=null;
  end.copy(target);
  const minX=Math.min(eye.x,target.x)-.001,maxX=Math.max(eye.x,target.x)+.001,minZ=Math.min(eye.z,target.z)-.001,maxZ=Math.max(eye.z,target.z)+.001;
  for(const id of candidates(eye,end)){
   const q=entries[id];if(q.x0>maxX||q.x1<minX||q.z0>maxZ||q.z1<minZ)continue;
   if(q.box){if(q.box.containsPoint(eye))return {kind:q.kind,name:q.name,distance:0};
    if(!ray.intersectBox(q.box,hit))continue;
   }else{
    if(q.y1<Math.min(eye.y,target.y)-.15||q.y0>Math.max(eye.y,target.y)+.15)continue;
    a.fromArray(q.xyz,q.ia);b.fromArray(q.xyz,q.ib);c.fromArray(q.xyz,q.ic);
    if(!ray.intersectTriangle(a,b,c,false,hit))continue;
   }
   const dist=eye.distanceTo(hit);if(dist>=closest)continue;
   // Preserve the bridge system's real upper-deck cutaway only when the
   // existing branch-aware footprint/sightline actually authorizes it.
   if(allowBridge&&q.kind==='road'&&hit.y>player.y+2.18&&dist>.55){
    if(bridgeTest===null)bridgeTest=!!(footprint.above(player,player.progress)||footprint.trace(eye,target,player,player.progress));
    if(bridgeTest)continue;
   }
   closest=dist;best={kind:q.kind,name:q.name,distance:dist};
  }
  return best;
 }
 return {obstruction,counts:kindCounts,entries:entries.length,cells:grid.size};
}
export function createCameraClearance(root,track){
 const index=createCameraObstructionIndex(root,track),car=new T.Vector3(),target=new T.Vector3(),desired=new T.Vector3(),candidate=new T.Vector3(),safe=new T.Vector3(),probe=new T.Vector3(),lastCenter=new T.Vector3(),look=new T.Vector3();
 let savedLift=0,savedYaw=0,savedScale=1,ready=false;
 const state={blocked:false,adjusted:false,reason:null,requestedElevation:0,actualElevation:0,requestedDistance:0,actualDistance:0,checks:0,...index.counts,indexed:index.entries,cells:index.cells};
 function reset(){savedLift=0;savedYaw=0;savedScale=1;ready=false;state.adjusted=false;state.blocked=false;}
 function check(eye,player){
  state.checks++;
  car.set(player.x,player.y+.82,player.z);
  let hit=index.obstruction(eye,car,player);if(hit)return hit;
  // Four hull offsets rather than only a ray to the centre of the roof.
  // Keep visible edge pixels on tighter zooms as well.
  const sy=Math.sin(player.yaw||0),cy=Math.cos(player.yaw||0);
  for(const [x,z] of [[-.92,0],[.92,0],[0,-1.6],[0,1.6]]){
   probe.set(car.x+x*cy+z*sy,car.y,car.z-x*sy+z*cy);
   hit=index.obstruction(eye,probe,player);if(hit)return hit;
  }
  return null;
 }
 function update(camera,center,player,dt=1/60,enabled=true){
  if(!enabled||!player||!Number.isFinite(player.x+player.y+player.z)){reset();return state;}
  target.copy(center);desired.copy(camera.position);const radius=desired.distanceTo(target);
  if(!Number.isFinite(radius)||radius<2){reset();return state;}
  if(ready&&lastCenter.distanceToSquared(center)>400)reset();lastCenter.copy(center);ready=true;
  const theta=Math.atan2(desired.x-target.x,desired.z-target.z),elev=Math.atan2(desired.y-target.y,Math.hypot(desired.x-target.x,desired.z-target.z));
  state.requestedElevation=elev;state.requestedDistance=radius;state.checks=0;state.adjusted=false;
  const first=check(desired,player);state.blocked=!!first;state.reason=first?.name||null;
  const place=(out,lift,offset=0,scale=1,aim=target)=>{
   const angle=clamp(elev+lift,.18,MAX_ELEV),d=radius*scale,h=d*Math.cos(angle);
   return out.set(aim.x+h*Math.sin(theta+offset),aim.y+d*Math.sin(angle),aim.z+h*Math.cos(theta+offset));
  };
  let lift=0,offset=0,scale=1,aim=target;
  if(first){
   let found=false,lo=0;
   // Revalidate a previous safe orbit before doing the expensive search.
   // Only its small inward change is tested when a cliff remains in the way.
   if(Math.abs(savedLift)+Math.abs(savedYaw)+Math.abs(savedScale-1)>.001){
    const k=Math.exp(-Math.max(0,dt)*4.8);
    for(const f of [k,1]){
     const h=savedLift*f,az=savedYaw*f,q=1+(savedScale-1)*f;
     place(candidate,h,az,q);
     if(!check(candidate,player)){lift=h;offset=az;scale=q;safe.copy(candidate);found=true;break;}
    }
   }
   for(let a=.15;!found&&a<=MAX_ELEV-elev+.15;a+=.15){
    const h=Math.min(a,MAX_ELEV-elev);place(candidate,h);
    if(!check(candidate,player)){let hi=h;for(let j=0;j<4;j++){const m=(lo+hi)/2;place(candidate,m);if(check(candidate,player))lo=m;else hi=m;}lift=Math.min(MAX_ELEV-elev,hi+.025);place(safe,lift);if(check(safe,player)){lift=hi;place(safe,lift);}found=true;break;}lo=h;if(h>=MAX_ELEV-elev)break;
   }
   // An obstacle can sit directly over the car; try other clear orbit
   // azimuths before using the close, near-vertical recovery view.
   if(!found)for(const az of [.35,-.35,.70,-.70,1.12,-1.12,Math.PI]){if(found)break;for(const e of [.55,.95,1.27,MAX_ELEV]){
    const h=e-elev;place(candidate,h,az);if(!check(candidate,player)){lift=h;offset=az;safe.copy(candidate);found=true;break;}
   }}
   if(!found){look.set(player.x,player.y+.82,player.z);aim=look;for(const q of [1,.85,.67,.5]){place(candidate,MAX_ELEV-elev,0,q,aim);if(!check(candidate,player)){lift=MAX_ELEV-elev;scale=q;safe.copy(candidate);found=true;break;}}}
   if(!found){ // Keep the highest requested orbit for the existing bridge mask.
    lift=MAX_ELEV-elev;offset=0;scale=1;aim=look.set(player.x,player.y+.82,player.z);place(safe,lift,offset,scale,aim);
   }
  }else if(Math.abs(savedLift)+Math.abs(savedYaw)+Math.abs(savedScale-1)>.001){
   // Return smoothly, but never interpolate through the detected solid.
   const k=Math.exp(-Math.max(0,dt)*7);lift=savedLift*k;offset=savedYaw*k;scale=1+(savedScale-1)*k;place(safe,lift,offset,scale);
   if(check(safe,player)){lift=0;offset=0;scale=1;safe.copy(desired);}
  }else safe.copy(desired);
  savedLift=lift;savedYaw=offset;savedScale=scale;
  if(first||safe.distanceToSquared(desired)>.00001){camera.position.copy(safe);if(aim!==target)center.copy(aim);camera.lookAt(center);camera.updateMatrixWorld(true);state.adjusted=true;}
  // At very close portrait zoom the car can exceed the horizontal lens
  // even when there is no blocker. Widen only enough to protect the full
  // conservative GT3 footprint; source zoom and preference remain unchanged.
  camera.updateMatrixWorld(true);let tan=Math.tan(camera.fov*Math.PI/360);
  const sy=Math.sin(player.yaw||0),cy=Math.cos(player.yaw||0),aspect=Math.max(.25,camera.aspect);
  for(const x of [-1.16,1.16])for(const z of [-2.3,2.3])for(const y of [.05,1.52]){
   probe.set(player.x+x*cy+z*sy,player.y+y,player.z-x*sy+z*cy).applyMatrix4(camera.matrixWorldInverse);
   if(probe.z<-.25)tan=Math.max(tan,Math.abs(probe.x)/(-probe.z*aspect*.94),Math.abs(probe.y)/(-probe.z*.94));
  }
  const lens=Math.min(78,2*Math.atan(tan)*180/Math.PI);if(lens>camera.fov+.05){camera.fov=lens;camera.updateProjectionMatrix();}
  state.actualFov=camera.fov;
  state.actualDistance=camera.position.distanceTo(center);state.actualElevation=Math.atan2(camera.position.y-center.y,Math.hypot(camera.position.x-center.x,camera.position.z-center.z));
  return state;
 }
 return {update,reset,state,index,check};
}
