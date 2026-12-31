// Cyan translucent projection of the original GT3 geometry. No new car ID,
// collisions, shadow, headlamps, effects or sound. The ordinary depth buffer
// still occludes it against road/bridge geometry.
import * as T from 'three';
import {composeVehicleFrames} from './vehicle-presentation.js';
import {respawnVisible} from './race-engine.js';
export function createGhostView(scene,parts){
 const group=new T.Group();group.name='Personal-best ghost';group.visible=false;
 const shell=new T.MeshBasicMaterial({color:0x68ecff,transparent:true,opacity:.43,depthTest:true,depthWrite:false,side:T.FrontSide,toneMapped:false});
 const tires=new T.MeshBasicMaterial({color:0x2287b5,transparent:true,opacity:.47,depthTest:true,depthWrite:false,side:T.FrontSide,toneMapped:false});
 const entries=parts.map(p=>{const material=p.name==='body'?shell:tires;const mesh=new T.Mesh(p.batch.geometry,material);mesh.name='Ghost '+p.name;mesh.matrixAutoUpdate=false;mesh.castShadow=mesh.receiveShadow=false;mesh.frustumCulled=false;group.add(mesh);return {...p,mesh};});
 scene.add(group);const road=new T.Matrix4(),body=new T.Matrix4(),offset=new T.Matrix4(),rotation=new T.Matrix4(),scale=new T.Vector3(.84,.84,.84);
 return {group,update(pose,player,time){
  const d=pose&&player?Math.hypot(pose.x-player.x,pose.y-player.y,pose.z-player.z):0;
  group.visible=!!(pose&&d>.45&&d<115&&respawnVisible(pose,time));
  if(!group.visible)return;
  // No obscuring the red player when the two follow nearly identical lines.
  const separation=Math.min(1,Math.max(0,(d-.45)/2.1));shell.opacity=.43*separation;tires.opacity=.47*separation;
  composeVehicleFrames(pose,road,body,scale);
  for(const p of entries){const m=p.mesh.matrix;m.copy(p.name==='body'?body:road).multiply(offset.makeTranslation(p.pivot.x,p.pivot.y,p.pivot.z));
   if(p.name!=='body'){if(p.name.startsWith('front'))m.multiply(rotation.makeRotationY(pose.steer));m.multiply(rotation.makeRotationX(pose.spin));}
   m.multiply(p.local);p.mesh.matrixWorldNeedsUpdate=true;
  }
 }};
}
export function drawGhost2D(g,pose,player,ox,oy,scale,time){
 if(!pose||!respawnVisible(pose,time))return;
 const d=Math.hypot(pose.x-player.x,pose.z-player.z);if(d<.45)return;
 g.save();g.globalAlpha=.65*Math.min(1,(d-.45)/2.1);g.translate(ox+pose.x*scale,oy+pose.z*scale);g.rotate(Math.PI-pose.yaw);
 g.fillStyle='#35d6ef';g.fillRect(-.95*scale,-1.9*scale,1.9*scale,3.8*scale);g.strokeStyle='#c9faff';g.lineWidth=Math.max(1,.15*scale);g.strokeRect(-.95*scale,-1.9*scale,1.9*scale,3.8*scale);g.restore();
}
