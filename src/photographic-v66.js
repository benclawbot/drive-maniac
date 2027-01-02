// Optical option. This module owns only a post effect, never the weather or
// race simulation. Miniature retains original LUT/film curve and no metering.
import * as T from 'three';
export const VISUAL_STYLE_KEY='drive-maniac-visual-style-v66';
export const normalizeVisualStyle=value=>value==='photo'?'photo':'miniature';
export function readVisualStyle(storage,search=''){
 const forced=new URLSearchParams(search).get('visualStyle');
 if(forced==='photo'||forced==='miniature')return forced;
 try{return normalizeVisualStyle(storage?.getItem(VISUAL_STYLE_KEY));}catch{return 'miniature';}
}
export function saveVisualStyle(storage,style){
 try{storage?.setItem(VISUAL_STYLE_KEY,normalizeVisualStyle(style));}catch{}
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const PHOTO_EXPOSURE=Object.freeze({
 sun:[.24,-.55,.40],rain:[.18,-.50,.36],snow:[.31,-.42,.30],night:[.065,-.22,.12]
});
export function exposureTarget(logAverage,weather){
 const [target,lo,hi]=PHOTO_EXPOSURE[weather]||PHOTO_EXPOSURE.sun;
 return clamp(Math.log2(target)-logAverage,lo,hi);
}
export function exposureStep(previous,target,dt){
 return previous+(target-previous)*(1-Math.exp(-clamp(dt,0,.06)*(target<previous?2.6:.9)));
}
export const PHOTO_METER_FRAGMENT=`
 varying vec2 vUv;
 uniform sampler2D dmScene,dmPrevious;
 uniform vec3 dmExposureRange;
 uniform float dmDelta,dmReset;
 void main(){
  float sum=0.,weight=0.;
  // Fixed stratified central metering, log luma rejects isolated headlamps,
  // sun glints and high HDR flashes. Both clamp directions are weather-relative.
  for(int i=0;i<8;i++)for(int j=0;j<8;j++){
   vec2 uv=(vec2(float(i),float(j))+.5)/8.;
   float w=1.-.62*smoothstep(.12,.70,length(uv-vec2(.5)));
   vec3 rgb=texture2D(dmScene,uv).rgb;
   float l=clamp(dot(max(rgb,vec3(0.)),vec3(.2126,.7152,.0722)),.008,5.);
   sum+=log2(l)*w;weight+=w;
  }
  float desired=clamp(log2(dmExposureRange.x)-sum/weight,dmExposureRange.y,dmExposureRange.z);
  float prior=0.;if(dmReset<.5)prior=texture2D(dmPrevious,vec2(.5)).r;
  float rate=desired<prior?2.6:.9;
  float ev=mix(prior,desired,1.-exp(-clamp(dmDelta,0.,.06)*rate));
  gl_FragColor=vec4(ev,0.,0.,1.);
 }`;
export const PHOTO_VERTEX='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// Khronos PBR Neutral algorithm as implemented by the project's existing
// Three.js MIT dependency. Separate explicit exposure, not Three automatic
// toneMappingExposure, because this is the final display-referred pass.
export const PHOTO_GRADE_GLSL=`
 uniform sampler2D dmPhotoExposure;
 uniform float dmPhotoMeter;
 vec3 dmNeutral(vec3 color){
  color=max(color,vec3(0.));
  const float startCompression=.76,desaturation=.15;
  float x=min(color.r,min(color.g,color.b));
  float offset=x<.08?x-6.25*x*x:.04;color-=offset;
  float peak=max(color.r,max(color.g,color.b));
  if(peak<startCompression)return color;
  float d=1.-startCompression;
  float newPeak=1.-d*d/(peak+d-startCompression);
  color*=newPeak/max(peak,1e-5);
  float g=1.-1./(desaturation*(peak-newPeak)+1.);
  return mix(color,vec3(newPeak),g);
 }
 vec3 dmPhotoGrade(vec3 c){
  float ev=dmPhotoMeter>.5?texture2D(dmPhotoExposure,vec2(.5)).r:0.;
  c=dmNeutral(c*exposure*exp2(ev));
  c*=mix(shadows,highlights,smoothstep(0.,.65,dot(c,vec3(.2126,.7152,.0722))));
  c=toSRGB(compressGrade(c,clamp(dot(c,vec3(.2126,.7152,.0722)),0.,1.)));
  float l=dot(c,vec3(.2126,.7152,.0722));
  vec3 chroma=c-l;float hi=max(chroma.r,max(chroma.g,chroma.b)),lo=-min(chroma.r,min(chroma.g,chroma.b));
  float gamut=min((1.-l)/max(hi,1e-4),l/max(lo,1e-4));
  float boost=mix(1.12,1.,smoothstep(.72,.99,l));
  // Bright, natural paint, without the 1.48 miniature saturation lift.
  float dither=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  return clamp(vec3(l)+chroma*gradeSoftScale(boost,gamut*.99)+dither,0.,1.);
 }`;
export function createPhotoMeter(){
 const target=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,stencilBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
 const targets=[target(),target()],uniforms={dmScene:{value:null},dmPrevious:{value:null},dmExposureRange:{value:new T.Vector3(...PHOTO_EXPOSURE.sun)},dmDelta:{value:0},dmReset:{value:1}};
 const material=new T.ShaderMaterial({vertexShader:PHOTO_VERTEX,fragmentShader:PHOTO_METER_FRAGMENT,uniforms,depthTest:false,depthWrite:false,toneMapped:false});
 let index=0,stamp=null,reset=true,weather='sun';
 return {
  setWeather(value){if(value!==weather){weather=value;reset=true;stamp=null;}},
  capture(input,draw,now=performance.now()){
   const dt=stamp===null?1/60:clamp((now-stamp)*.001,0,.06);stamp=now;
   uniforms.dmScene.value=input.texture;uniforms.dmPrevious.value=targets[index].texture;
   uniforms.dmExposureRange.value.fromArray(PHOTO_EXPOSURE[weather]||PHOTO_EXPOSURE.sun);
   uniforms.dmDelta.value=dt;uniforms.dmReset.value=reset?1:0;
   draw(material,targets[1-index]);index=1-index;reset=false;return targets[index].texture;
  },
  reset(){stamp=null;reset=true;},dispose(){material.dispose();for(const t of targets)t.dispose();}
 };
}
export function buildPhotographicMaterial(finish,uniforms){
 const anchor='  void main(){\n   vec2 d=vUv-.5;';
 if(!finish.fragmentShader.includes(anchor))throw new Error('Photo finish shader anchor');
 const start=finish.fragmentShader.indexOf('   #ifdef DM_GRADE_LUT\n    c=bakedGrade(c);');
 const end=finish.fragmentShader.indexOf('   c*=1.-vignette',start);
 if(start<0||end<0)throw new Error('Photo grading branch anchor');
 let frag=finish.fragmentShader.slice(0,start)+'   c=dmPhotoGrade(c);\n'+finish.fragmentShader.slice(end);
 frag=frag.replace(anchor,PHOTO_GRADE_GLSL+'\n'+anchor);
 return new T.ShaderMaterial({vertexShader:finish.vertexShader,fragmentShader:frag,defines:{...finish.defines},uniforms:{...uniforms,dmPhotoExposure:{value:null},dmPhotoMeter:{value:0}},depthTest:false,depthWrite:false});
}

// Contact-AO and other optional finish defines belong to the shared pipeline.
export function syncPhotoDefines(photo,finish,uniforms){
 const keys=Object.keys(finish.defines||{}),changed=keys.length!==Object.keys(photo.defines||{}).length||keys.some(k=>photo.defines[k]!==finish.defines[k]);
 if(changed){photo.defines={...finish.defines};Object.assign(photo.uniforms,uniforms);photo.needsUpdate=true;}
}
