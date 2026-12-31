import * as T from 'three';
// Die-cast miniature GT finish. Material treatment only: source GT3 geometry,
// proportions, windows, tyres and livery palette remain intact.
export const vehicleWeather={value:0};
const lampMaterials=new Set(),paintMaterials=new Set();
let lacquerUniform,lacquerPromise;
function lacquer(){
 if(lacquerUniform)return lacquerUniform;
 const neutral=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);neutral.needsUpdate=true;neutral.colorSpace=T.NoColorSpace;
 lacquerUniform={value:neutral};
 if(typeof document!=='undefined')lacquerPromise=new T.TextureLoader().loadAsync('./assets/pbr/bloodshot-paint-v1.png').then(t=>{t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;lacquerUniform.value=t;return true;}).catch(()=>false);
 return lacquerUniform;
}
export function preloadCarFinish(){lacquer();return lacquerPromise||Promise.resolve(false);}
export function setVehicleWeather(weather){
 vehicleWeather.value=weather==='rain'?1:weather==='snow'?2:weather==='night'?3:0;
 for(const mat of lampMaterials){
  const front=mat.userData.dmFrontLight;
  mat.emissive.setHex(front?0xffefc7:0xb81810);
  mat.emissiveIntensity=front?(weather==='night'?2.3:weather==='rain'?.32:.075):(weather==='night'?.75:weather==='rain'?.22:.10);
 }
 for(const mat of paintMaterials){
  mat.roughness=weather==='rain'?.21:weather==='snow'?.29:.25;
  mat.clearcoatRoughness=weather==='rain'?.055:.08;
 }
}
export function releaseCarFinish(material){lampMaterials.delete(material);paintMaterials.delete(material);}
// Fixed eight-float state per physical car: wetness, snow, dirt, heat,
// lateral/longitudinal runoff, animated water travel and speed. Retained
// across race frames, pause, culling and LOD swaps. No per-frame allocation.
const clamp01=x=>Math.max(0,Math.min(1,x));
const approach=(x,target,rate,dt)=>target+(x-target)*Math.exp(-rate*dt);
function balance(x,inRate,outRate,dt){const sum=inRate+outRate;return sum?approach(x,inRate/sum,sum,dt):x;}
export function createVehicleWeatherPool(capacity=10){
 const values=new Float32Array(capacity*8);
 function update(cars,weather,dt,dirtAt){
  if(!(dt>0))return;
  dt=Math.min(dt,.15);
  const rain=weather==='rain'?1:0,fall=weather==='snow'?1:0;
  for(const c of cars){
   if(!Number.isInteger(c.id)||c.id<0||c.id>=capacity)continue;
   const i=c.id*8,vx=c.vx||0,vz=c.vz||0,speed=Math.hypot(vx,vz),a=c.yaw||0,sa=Math.sin(a),ca=Math.cos(a);
   const forward=vx*sa+vz*ca,lateral=vx*ca-vz*sa,turn=c.w||0,heatTarget=.12+.88*clamp01(speed/23+Math.abs(turn)*.04);
   values[i+3]=approach(values[i+3],heatTarget,heatTarget>values[i+3]?.18:.055,dt);
   const heat=values[i+3],snow=values[i+1],melt=(fall?.006:.045)*(.3+.7*heat);
   values[i+1]=balance(snow,fall*.105,melt+.00060*speed*speed,dt);
   values[i]=balance(values[i],rain*.9+snow*melt*.40,.018+.00012*speed*speed+.018*heat,dt);
   const dirt=(!c.air&&dirtAt)?clamp01(dirtAt(c)||0):0;
   values[i+2]=balance(values[i+2],dirt*clamp01(speed/12)*(.035+values[i]*.09),rain*.019,dt);
   // Relative air speed produces aft runoff, reversing with reversing cars.
   // Crosswind/slides and yaw redirect the flow sideways; damp its changes.
   values[i+4]=approach(values[i+4],Math.max(-1,Math.min(1,-lateral*.055-turn*.24)),5.5,dt);
   values[i+5]=approach(values[i+5],Math.max(-1,Math.min(1,-forward*.043)),5.5,dt);
   values[i+6]=(values[i+6]+dt*(.62+speed*.16))%(Math.PI*2);
   values[i+7]=clamp01(speed/25);
  }
 }
 return {values,update,reset(){values.fill(0);}};
}
// Shared per LOD, indexed by actual current draw order, not racer ID.
// Two 10 vec4 arrays are a bounded vertex-uniform cost; no new textures,
// per-pixel state reads or draw calls. Each material receives same objects.
export function createCarWeatherBinding(capacity=1){
 const a=new Float32Array(capacity*4),b=new Float32Array(capacity*4);
 const uniforms={dmWeatherA:{value:a},dmWeatherB:{value:b}};
 return {capacity,uniforms,setCars(cars,pool){
  a.fill(0);b.fill(0);
  for(let k=0;k<Math.min(capacity,cars.length);k++)this.setCar(k,cars[k],pool);
 },setCar(k,car,pool){
  const i=(car?.id??-1)*8,v=pool?.values,j=k*4;
  for(let n=0;n<4;n++){a[j+n]=v?.[i+n]||0;b[j+n]=v?.[i+n+4]||0;}
 }};
}
export function tuneCarFinish(material,{paint=false,preserveOriginal=false,weatherOnly=false,maskedWeather=false,weatherBinding=null,localToCar=null,bounds=null}={}){
 const name=material.name.toLowerCase(),isPaint=paint||name.includes('clearcoated race livery');
 if(isPaint||weatherOnly){
  if(isPaint){
   if(!preserveOriginal)material.color.set(0xffffff);material.metalness=.12;material.roughness=.25;
   material.clearcoat=.94;material.clearcoatRoughness=.08;material.envMapIntensity=1.20;
   // Legacy material-only previews keep their weather response. Runtime
   // materials use retained, per-car shader state rather than global rain.
   if(!weatherBinding)paintMaterials.add(material);
  }
  const binding=weatherBinding||createCarWeatherBinding(),matrix=localToCar||new T.Matrix4();
  const min=bounds?.min.clone()||new T.Vector3(-1,0,-2.1),extent=bounds?.getSize(new T.Vector3())||new T.Vector3(2,1.35,4.2);
  extent.set(Math.max(.001,extent.x),Math.max(.001,extent.y),Math.max(.001,extent.z));
  material.onBeforeCompile=s=>{
   Object.assign(s.uniforms,binding.uniforms,{dmWeatherLocalToCar:{value:matrix},dmWeatherNormalToCar:{value:new T.Matrix3().getNormalMatrix(matrix)},dmWeatherMin:{value:min},dmWeatherExtent:{value:extent}});
   if(isPaint)s.uniforms.bloodLacquer=lacquer();
   const common='varying vec3 dmCarLocal,dmWeatherPoint,dmCarNormal; flat varying vec4 dmWeatherPrimary,dmWeatherFlow;\n';
   s.vertexShader=common+`uniform mat4 dmWeatherLocalToCar; uniform mat3 dmWeatherNormalToCar; uniform vec3 dmWeatherMin,dmWeatherExtent; uniform vec4 dmWeatherA[${binding.capacity}],dmWeatherB[${binding.capacity}];\n`+s.vertexShader;
   s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    dmCarLocal=(dmWeatherLocalToCar*vec4(position,1.)).xyz;
    dmWeatherPoint=(dmCarLocal-dmWeatherMin)/dmWeatherExtent;
    dmCarNormal=normalize(dmWeatherNormalToCar*normal);
    int dmWeatherIndex=0;
    #ifdef USE_INSTANCING
    dmWeatherIndex=gl_InstanceID;
    #endif
    dmWeatherPrimary=dmWeatherA[dmWeatherIndex];dmWeatherFlow=dmWeatherB[dmWeatherIndex];`);
   s.fragmentShader=common+(isPaint?'uniform sampler2D bloodLacquer;\n':'')+s.fragmentShader;
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      // Evaluate protected atlas pixels against the ORIGINAL tint, before
      // gallery livery customization can recolor blue source paint.
      float dmSurfaceAllowed=${maskedWeather?'dmGAtlasPaint(dmGaragePaintUV,diffuseColor.rgb)':'1.0'};
      float a=abs(dmCarLocal.x);float stripes=smoothstep(.065,.075,a)*(1.0-smoothstep(.18,.19,a));
      float light=dot(diffuseColor.rgb,vec3(.299,.587,.114));vec3 stripeColor=light>.34?vec3(.014,.017,.025):vec3(.95,.95,.88);
      diffuseColor.rgb=mix(diffuseColor.rgb,stripeColor,stripes*${preserveOriginal||!isPaint?'0.0':'1.0'});
      // Small, irregular spray clusters behind the wheels, concentrated low.
      float wet=dmWeatherPrimary.x,snow=dmWeatherPrimary.y,dirtLoad=dmWeatherPrimary.z,heat=dmWeatherPrimary.w;
      vec3 p=dmWeatherPoint,n=normalize(dmCarNormal);
      float wheelBand=1.-smoothstep(.04,.24,abs(abs(p.z-.5)-.32));
      float lower=(1.-smoothstep(.14,.47,p.y))*(.48+.52*wheelBand);
      float side=smoothstep(.25,.45,abs(p.x-.5));
      float footprint=max(length(dFdx(dmCarLocal)),length(dFdy(dmCarLocal)));
      float fine=1.0-smoothstep(.018,.075,footprint);
      float coarse=.5+.5*sin(dmCarLocal.z*19.1+dmCarLocal.y*31.7)*sin(dmCarLocal.x*36.8-dmCarLocal.z*13.6);
      float dmDirt=lower*side*(.45+.55*coarse)*(${isPaint?'.10':'0.0'}+.62*dirtLoad)*dmSurfaceAllowed;
      // Accumulation follows the upper surface and irregular clusters, not
      // windows, tyre textures or vehicle geometry. Warm bonnet clears first.
      float upward=smoothstep(.18,.80,n.y),warmBonnet=heat*smoothstep(.62,.94,p.z)*.48;
      float clump=.5,snowCover=0.;
      if(snow>.015&&dmSurfaceAllowed>.001){
       clump=.5+.5*sin(dmCarLocal.x*15.1+sin(dmCarLocal.z*12.7))*sin(dmCarLocal.z*17.4+dmCarLocal.y*8.7);
       snowCover=dmSurfaceAllowed*upward*smoothstep(.28,.68,p.y)*smoothstep(.12,.92,snow*(1.-warmBonnet)*1.24+clump*.22)*smoothstep(.015,.12,snow);
      }
      // Project the gravity + relative-air vector onto the actual surface;
      // narrow rivulets travel along it, shifting in slides and reverse.
      float wetFilm=0.;
      if(wet>.001&&dmSurfaceAllowed>.001){
      vec3 flow=vec3(dmWeatherFlow.x,-.62,dmWeatherFlow.y);
      vec3 tangent=flow-n*dot(flow,n);
      vec3 along=tangent/max(.04,length(tangent));
      vec3 crossFlow=cross(n,along);
      float u=dot(dmCarLocal,crossFlow),v=dot(dmCarLocal,along);
      float streams=smoothstep(.84,.985,sin(u*47.+sin(u*13.)*.9+sin(v*5.)*.25));
      float runs=streams*(.40+.60*sin(v*8.-dmWeatherFlow.z)*sin(v*8.-dmWeatherFlow.z));
      wetFilm=wet*dmSurfaceAllowed*(.55+.45*runs*fine)*(1.-snowCover);
      }
      vec3 dmLacquer=${isPaint?'texture2D(bloodLacquer,(dmCarLocal.xz+dmCarLocal.y*vec2(.37,.73))*4.).rgb':'vec3(.5)'};
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.115,.073,.036),vec3(.075,.062,.048),wet),dmDirt);
      diffuseColor.rgb*=1.-wetFilm*.12;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.85,.88)*(.85+.15*clump),snowCover*.94);
    `);
   s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,clamp(roughnessFactor+(dmLacquer.r-.5)*.12,.10,.8),dmSurfaceAllowed*${isPaint?'1.0':'0.0'});
     roughnessFactor=mix(roughnessFactor,.72,dmDirt);
     roughnessFactor=mix(roughnessFactor,.16,wetFilm*.85);
     roughnessFactor=mix(roughnessFactor,.86,snowCover);`);
   s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
    #ifdef USE_CLEARCOAT
    material.clearcoatRoughness=mix(material.clearcoatRoughness,clamp(material.clearcoatRoughness+(dmLacquer.b-.5)*.08,.04,1.),dmSurfaceAllowed*${isPaint?'1.0':'0.0'});
    material.clearcoatRoughness=mix(material.clearcoatRoughness,.048,wetFilm);
    material.clearcoat*=1.-snowCover*.96;
    #endif`);
  };
  material.customProgramCacheKey=()=> 'dm-diecast-livery-bloodshot-v1-retained-weather-v60-'+Number(isPaint)+'-'+Number(preserveOriginal)+'-'+Number(maskedWeather)+'-'+binding.capacity;
 }else if(name.includes('dark window glass')){
  material.roughness=.12;material.clearcoat=.48;material.clearcoatRoughness=.07;material.envMapIntensity=1.25;
 }else if(name.includes('restored clear light lens')||name.includes('headlamp reflective silver')||name.includes('restored red taillight lens')){
  material.roughness=.13;material.envMapIntensity=1.12;
  if(material.emissive){material.userData.dmFrontLight=!name.includes('taillight');lampMaterials.add(material);}
 }else if(name.includes('restored rubber')){
  material.roughness=.83;
  material.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 dmTire;\n'+s.vertexShader;
   s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n dmTire=position;');
   s.fragmentShader='varying vec3 dmTire;\n'+s.fragmentShader;
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     float band=1.0-smoothstep(.10,.15,abs(dmTire.x));
     float angular=atan(dmTire.z,dmTire.y);
     float fade=1.0-smoothstep(.012,.04,max(length(dFdx(dmTire)),length(dFdy(dmTire))));
     float pattern=smoothstep(.25,.75,abs(sin(angular*32.0+abs(dmTire.x)*31.0)));
     diffuseColor.rgb*=1.0-fade*band*pattern*.23;`);
  };
  material.customProgramCacheKey=()=> 'dm-tire-tread-v10';
 }
 return isPaint;
}
