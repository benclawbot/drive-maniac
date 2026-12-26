// Real moving direct lights, not transparent triangles painted onto the road.
// A genuine pair on the player and normal five-car grid; at the largest
// grid, distant rivals use one combined beam to cap the GPU light count.
import * as T from 'three';
import {roadQuaternion,sprungQuaternion,sprungOrigin} from './vehicle-presentation.js';
export const HEADLIGHT_CONFIG=Object.freeze({
 color:0xfff2d9,intensity:620,range:26,angle:.38,penumbra:.84,decay:2,
 mountX:.50,mountY:.56,mountZ:1.72,aimDrop:.13,aimSpread:.045,aimDistance:12,maxLights:12
});
const roadQ=new T.Quaternion(),q=new T.Quaternion(),mount=new T.Vector3(),aim=new T.Vector3();
export function headlightPose(car,position=new T.Vector3(),target=new T.Vector3(),cfg=HEADLIGHT_CONFIG,side=0){
 // Match the actual GT3 sprung frame, including grade, chassis pitch and bank.
 roadQuaternion(car,roadQ);sprungQuaternion(car,roadQ,q);
 mount.set(side*cfg.mountX,cfg.mountY,cfg.mountZ).applyQuaternion(q);
 sprungOrigin(car,roadQ,q,position);position.add(mount);
 aim.set(side*cfg.aimSpread,-cfg.aimDrop,1).normalize().applyQuaternion(q);
 target.copy(position).addScaledVector(aim,cfg.aimDistance);
 return {position,target};
}
export function createHeadlights(scene,maxCars=10){
 const beams=[];let enabled=false,economy=false;
 const budget=Math.min(maxCars*2,HEADLIGHT_CONFIG.maxLights);
 for(let i=0;i<budget;i++){
  const c=HEADLIGHT_CONFIG,light=new T.SpotLight(c.color,c.intensity,c.range,c.angle,c.penumbra,c.decay);
  light.name='GT3 low-beam '+(i+1);light.castShadow=false;light.visible=false;
  light.target.name='GT3 low-beam aim '+(i+1);scene.add(light,light.target);beams.push(light);
 }
 function update(cars){
  // Every racer has a direct light. Reserve the remaining slots for real pairs,
  // player first. Pair membership stays stable by race order to avoid flicker.
  const count=Math.min(cars.length,maxCars),pairs=Math.min(count,budget-count,economy?1:count);let used=0;
  if(enabled)for(let i=0;i<count;i++){
   const car=cars[i],paired=i<pairs;
   for(const side of (paired?[-1,1]:[0])){
    const light=beams[used++];light.visible=true;
    light.intensity=HEADLIGHT_CONFIG.intensity*(paired?1:1.8);light.angle=HEADLIGHT_CONFIG.angle+(paired?0:.045);
    headlightPose(car,light.position,light.target.position,HEADLIGHT_CONFIG,side);light.target.updateMatrixWorld();
   }
  }
  for(let i=used;i<beams.length;i++)beams[i].visible=false;
 }
 function setNight(on,cars=[]){enabled=Boolean(on);update(cars);}
 return {setNight,update,beams,setEconomy(on){economy=Boolean(on);},get enabled(){return enabled},get economy(){return economy},get activeCount(){return beams.filter(l=>l.visible).length}};
}
