// True model-mounted direct headlights + a low-angle paired optical fan on
// the actual road material. A single narrow, very intense round spotlight
// made two white islands ahead of the car; a low beam should start at the
// lens projection, spread gently and retain the asphalt's microtexture.
import * as T from 'three';
import {roadQuaternion,sprungQuaternion,sprungOrigin} from './vehicle-presentation.js';

// The original lenses were surveyed from all four shipped GLB LODs:
// area-weighted centroid x ±.680 model units, y .637, front ray z 1.857.
// After the car's .84 scale, the optical surface is x ±.571, y .535,
// z 1.560 m. Mount 15 mm in front of the surface (no model moving/scaling).
export const HEADLIGHT_CONFIG=Object.freeze({
 color:0xfff2d9,intensity:32,range:25,angle:.56,penumbra:.78,decay:2,
 mountX:.571,mountY:.538,mountZ:1.575,aimDrop:.21,aimSpread:.045,aimDistance:12,maxLights:12
});
export const HEADLIGHT_FAN_MAX=10;
const roadQ=new T.Quaternion(),q=new T.Quaternion(),mount=new T.Vector3(),aim=new T.Vector3();
export function headlightPose(car,position=new T.Vector3(),target=new T.Vector3(),cfg=HEADLIGHT_CONFIG,side=0){
 // Exact GT3 sprung body orientation, not camera or velocity direction.
 roadQuaternion(car,roadQ);sprungQuaternion(car,roadQ,q);
 const pair=car.headlightMount;const found=pair?.length===2?(side===0?pair[0].map((v,i)=>(v+pair[1][i])*.5):pair.find(p=>Math.sign(p[0])===Math.sign(side))):null;
 if(found)mount.set(found[0],found[1],found[2]+.015);else mount.set(side*cfg.mountX,cfg.mountY,cfg.mountZ);mount.applyQuaternion(q);
 sprungOrigin(car,roadQ,q,position);position.add(mount);
 aim.set(side*cfg.aimSpread,-cfg.aimDrop,1).normalize().applyQuaternion(q);
 target.copy(position).addScaledVector(aim,cfg.aimDistance);
 return {position,target};
}
function smooth(a,b,v){const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);}
export function headlightFanFrame(car,out={}) {
 out.origin??=new T.Vector3();out.forward??=new T.Vector3();out.right??=new T.Vector3();
 roadQuaternion(car,roadQ);sprungQuaternion(car,roadQ,q);
 const pair=car.headlightMount;if(pair?.length===2)mount.set((pair[0][0]+pair[1][0])*.5,(pair[0][1]+pair[1][1])*.5,(pair[0][2]+pair[1][2])*.5+.015);else mount.set(0,HEADLIGHT_CONFIG.mountY,HEADLIGHT_CONFIG.mountZ);mount.applyQuaternion(q);
 sprungOrigin(car,roadQ,q,out.origin);out.origin.add(mount);
 out.forward.set(0,0,1).applyQuaternion(q);
 out.right.set(1,0,0).applyQuaternion(q);
 return out;
}
// CPU mirror of the surface-light shader, in metres and relative to the
// measured lens pair. Tests check continuity, heading, slope and cutoff.
export function headlightFanStrength(x,y,z){
 if(z<-.14||z>25||x*x+y*y+z*z>650)return 0;
 const f=Math.max(0,z),width=.24+.31*f,spread=HEADLIGHT_CONFIG.mountX+.045*f;
 const left=1-smooth(.20,1,Math.abs(x+spread)/width),right=1-smooth(.20,1,Math.abs(x-spread)/width);
 const pair=Math.max(left,right)+.40*Math.min(left,right);
 const bottom=-.87-.16*f,top=.17+.075*f;
 const vertical=smooth(bottom-.40,bottom+.12,y)*(1-smooth(top-.07,top+.27,y));
 const start=smooth(-.14,.30,z),tail=1-smooth(13,25,f),fall=1/(1+.095*f+.012*f*f);
 return pair*vertical*start*tail*fall;
}
export function headlightSurfaceStrength(world,frame){
 const delta=new T.Vector3().subVectors(world,frame.origin),up=new T.Vector3().crossVectors(frame.forward,frame.right);
 return headlightFanStrength(delta.dot(frame.right),delta.dot(up),delta.dot(frame.forward));
}

export const HEADLIGHT_GLSL=`
 uniform int dmHeadlightCount;
 uniform vec3 dmHeadlightOrigin[${HEADLIGHT_FAN_MAX}],dmHeadlightForward[${HEADLIGHT_FAN_MAX}],dmHeadlightRight[${HEADLIGHT_FAN_MAX}];
 varying vec3 dmHeadlightWorld;
 // World-space paired beam. No camera-facing billboards, new meshes,
 // shadow maps, light cookie textures or extra render passes.
 float dmLowBeamFan(vec3 p){
  if(dmHeadlightCount==0)return 0.;
  float total=0.;
  for(int i=0;i<${HEADLIGHT_FAN_MAX};++i){
   if(i>=dmHeadlightCount)break;
   vec3 d=p-dmHeadlightOrigin[i];
   if(dot(d,d)>650.)continue;
   vec3 forward=dmHeadlightForward[i],right=dmHeadlightRight[i];
   float z=dot(d,forward);
   if(z<-.14||z>25.)continue;
   float x=dot(d,right),y=dot(d,cross(forward,right));
   float f=max(0.,z),width=.24+.31*f,spread=.571+.045*f;
   float l=1.-smoothstep(.20,1.,abs(x+spread)/width);
   float r=1.-smoothstep(.20,1.,abs(x-spread)/width);
   float pair=max(l,r)+.40*min(l,r);
   float bottom=-.87-.16*f,top=.17+.075*f;
   float vertical=smoothstep(bottom-.40,bottom+.12,y)*(1.-smoothstep(top-.07,top+.27,y));
   float envelope=smoothstep(-.14,.30,z)*(1.-smoothstep(13.,25.,f))/(1.+.095*f+.012*f*f);
   total+=pair*vertical*envelope;
  }
  return min(1.65,total);
 }
`;

export function installHeadlightReceiver(material,uniforms) {
 if(!material?.isMeshStandardMaterial||material.userData.dmHeadlightReceiver)return false;
 const old=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.userData.dmHeadlightReceiver=true;
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  if(!shader.vertexShader.includes('#include <project_vertex>')||!shader.fragmentShader.includes('#include <opaque_fragment>'))return;
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='varying vec3 dmHeadlightWorld;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   vec4 dmHLWorld=vec4(transformed,1.);
   #ifdef USE_INSTANCING
    dmHLWorld=instanceMatrix*dmHLWorld;
   #endif
   dmHeadlightWorld=(modelMatrix*dmHLWorld).xyz;`);
  shader.fragmentShader=HEADLIGHT_GLSL+shader.fragmentShader;
  // Diffuse reflection from the actual scanned material, not pure additive
  // white pixels. Softly lit aggregate and paint remain visible at the centre.
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float dmHLUp=smoothstep(.18,.65,transformNormalByInverseViewMatrix(nonPerturbedNormal,viewMatrix).y);
   outgoingLight+=diffuseColor.rgb*vec3(1.03,.965,.84)*dmLowBeamFan(dmHeadlightWorld)*1.18*dmHLUp;
   #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>key+'-gt3-paired-headlight-fan-v30';material.needsUpdate=true;return true;
}

export function createHeadlights(scene,maxCars=10){
 const beams=[],frames=Array.from({length:HEADLIGHT_FAN_MAX},()=>headlightFanFrame({x:0,y:0,z:0,yaw:0}));
 const uniforms={dmHeadlightCount:{value:0},dmHeadlightOrigin:{value:frames.map(f=>f.origin)},dmHeadlightForward:{value:frames.map(f=>f.forward)},dmHeadlightRight:{value:frames.map(f=>f.right)}};
 let enabled=false,economy=false,receiverCount=0,reserved=0,roster=-1;
 const budget=Math.min(maxCars*2,HEADLIGHT_CONFIG.maxLights);
 for(let i=0;i<budget;i++){
  const c=HEADLIGHT_CONFIG,light=new T.SpotLight(c.color,c.intensity,c.range,c.angle,c.penumbra,c.decay);
  light.name='GT3 low-beam '+(i+1);light.castShadow=false;light.visible=false;
  light.target.name='GT3 low-beam aim '+(i+1);scene.add(light,light.target);beams.push(light);
 }
 function installReceivers(root=scene){
  root.traverse(o=>{
   if(!o.isMesh||!o.material||/underside|fascia|girder|pier|retaining|embankment closure/i.test(o.name))return;
   // Road and shoulders also receive the beam on banked ramps and crests.
   // Their actual vertices provide the receiving surface, never a floating decal.
   const materials=Array.isArray(o.material)?o.material:[o.material];
   for(const m of materials)if(m.userData?.trackSpaceRoad||/scanned (asphalt|loose gravel)|curb (red|ivory)|road deck/i.test(m.name)||/continuous graded road shoulder|elevated crossing shoulder|complete drivable closed course|road deck/i.test(o.name)){
    if(installHeadlightReceiver(m,uniforms))receiverCount++;
   }
  });
  return receiverCount;
 }
 // Changing SpotLight.visible changes Three's NUM_SPOT_LIGHTS program
 // specialization for every PBR material. A briefly hidden respawn car
 // must not make the entire night track compile again during a race.
 function plannedSlots(count){return count+Math.min(count,budget-count,economy?1:count);}
 function update(cars,rosterCount=null){
  const count=Math.min(cars.length,maxCars,HEADLIGHT_FAN_MAX),pairs=Math.min(count,budget-count,economy?1:count);let used=0;
  if(Number.isFinite(rosterCount)){
   const next=Math.max(count,Math.min(maxCars,HEADLIGHT_FAN_MAX,Math.max(0,Math.round(rosterCount))));
   // An intentional grid-size change is allowed to reserve fewer slots.
   // Temporary invisibility is NOT a roster change.
   if(next!==roster){roster=next;reserved=enabled?plannedSlots(next):0;}
  }
  uniforms.dmHeadlightCount.value=enabled?count:0;
  // Every racer retains a real direct light; the continuous paired ground
  // pattern is still two lenses even when an opponent uses a single fill.
  if(enabled)for(let i=0;i<count;i++){
   const car=cars[i],paired=i<pairs;headlightFanFrame(car,frames[i]);
   for(const side of (paired?[-1,1]:[0])){
    const light=beams[used++];light.visible=true;
    light.intensity=HEADLIGHT_CONFIG.intensity*(paired?1:1.35);light.angle=HEADLIGHT_CONFIG.angle+(paired?0:.045);
    headlightPose(car,light.position,light.target.position,HEADLIGHT_CONFIG,side);
    light.updateMatrixWorld();light.target.updateMatrixWorld();
   }
  }
  reserved=enabled?Math.max(reserved,used):0;
  for(let i=used;i<beams.length;i++){
   const light=beams[i];
   if(i>=reserved){light.visible=false;continue;}
   // Inactive slots emit exactly zero. Park outside the playable coordinate
   // range with a finite direction, so even a fragment at a previous light
   // position cannot encounter normalize(0). No shadow map is ever allocated.
   if(!light.visible||light.intensity!==0){
    light.intensity=0;light.position.set(20000,-20000,20000);light.target.position.set(20000,-20001,20000);
    light.updateMatrixWorld();light.target.updateMatrixWorld();light.visible=true;
   }
  }
 }
 function setNight(on,cars=[]){enabled=Boolean(on);reserved=0;roster=-1;update(cars,cars.length);}
 return {setNight,update,beams,installReceivers,frames,uniforms,setEconomy(on){economy=Boolean(on);},get enabled(){return enabled},get economy(){return economy},get activeCount(){return beams.filter(l=>l.visible&&l.intensity>0).length},get shaderSlotCount(){return beams.filter(l=>l.visible).length},get receiverCount(){return receiverCount}};
}
