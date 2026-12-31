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
export function tuneCarFinish(material,{paint=false,preserveOriginal=false}={}){
 const name=material.name.toLowerCase(),isPaint=paint||name.includes('clearcoated race livery');
 if(isPaint){
  if(!preserveOriginal)material.color.set(0xffffff);material.metalness=.12;material.roughness=.25;
  material.clearcoat=.94;material.clearcoatRoughness=.08;material.envMapIntensity=1.20;
  paintMaterials.add(material);
  material.onBeforeCompile=s=>{
   s.uniforms.vehicleWeather=vehicleWeather;s.uniforms.bloodLacquer=lacquer();
   s.vertexShader='varying vec3 dmCarLocal;\n'+s.vertexShader;
   s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n dmCarLocal=position;');
   s.fragmentShader='varying vec3 dmCarLocal; uniform float vehicleWeather; uniform sampler2D bloodLacquer;\n'+s.fragmentShader;
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float a=abs(dmCarLocal.x);float stripes=smoothstep(.065,.075,a)*(1.0-smoothstep(.18,.19,a));
      float light=dot(diffuseColor.rgb,vec3(.299,.587,.114));vec3 stripeColor=light>.34?vec3(.014,.017,.025):vec3(.95,.95,.88);
      diffuseColor.rgb=mix(diffuseColor.rgb,stripeColor,stripes*${preserveOriginal?'0.0':'1.0'});
      // Small, irregular spray clusters behind the wheels, concentrated low.
      // Attenuate fine variation with projected footprint to prevent shimmer.
      float wb=(abs(dmCarLocal.z)-1.45)*2.3;float wheelBand=exp(-wb*wb);
      float lower=(1.0-smoothstep(.26,.60,dmCarLocal.y))*(.48+.52*wheelBand);
      float side=smoothstep(.45,.86,abs(dmCarLocal.x));
      float freqFade=1.0-smoothstep(.018,.085,max(length(dFdx(dmCarLocal)),length(dFdy(dmCarLocal))));
      float flecks=.5+.5*sin(dmCarLocal.x*91.7+sin(dmCarLocal.z*53.2))*sin(dmCarLocal.z*72.4+dmCarLocal.y*119.0);
      float coarse=.5+.5*sin(dmCarLocal.z*19.1+dmCarLocal.y*31.7)*sin(dmCarLocal.x*36.8-dmCarLocal.z*13.6);
      float dirt=lower*side*(.30+.45*coarse+.25*flecks*freqFade);
      float wet=step(.5,vehicleWeather)*(1.0-step(1.5,vehicleWeather));
      float snow=step(1.5,vehicleWeather)*(1.0-step(2.5,vehicleWeather));
      vec3 wear=mix(vec3(.115,.073,.036),vec3(.075,.062,.048),wet);
      wear=mix(wear,vec3(.72,.79,.83),snow);
      // Physical lacquer sample: 0.25 m period in car space. No livery tint.
      vec3 dmLacquer=texture2D(bloodLacquer,(dmCarLocal.xz+dmCarLocal.y*vec2(.37,.73))*4.).rgb;
      float dmDirt=dirt*(.12+.16*wet+.25*snow);
      diffuseColor.rgb=mix(diffuseColor.rgb,wear,dmDirt);
    `);
   s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(clamp(roughnessFactor+(dmLacquer.r-.5)*.12,.10,.8),.72,dmDirt);');
   s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
    #ifdef USE_CLEARCOAT
    material.clearcoatRoughness=clamp(material.clearcoatRoughness+(dmLacquer.b-.5)*.08,.04,1.);
    #endif`);
  };
  material.customProgramCacheKey=()=> 'dm-diecast-livery-bloodshot-v1-'+Number(preserveOriginal);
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
