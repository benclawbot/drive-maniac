// Cinematic finish: multisampled HDR scene, soft bloom, filmic tone map and a
// per-weather grade. Also used as the final pass of the tilt-shift composer.
import * as T from 'three';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

import {assetURL} from './asset-revisions.js';
import {GRADES,GRADE_SIZE,GRADE_MAX,GRADE_SHAPER,GRADE_ASSETS} from './color-grade-v37.js';
export {GRADES} from './color-grade-v37.js';

// All four looks are baked offline, loaded under the existing startup cover.
// A failed/corrupt visual asset uses the matching analytic grade, not a race error.
export async function preloadColorGrades(fetcher=globalThis.fetch){
 try{
  const entries=await Promise.all(Object.entries(GRADE_ASSETS).map(async ([w,path])=>{
   const r=await fetcher(assetURL(path));if(!r.ok)throw new Error('Grade '+r.status);
   const data=new Uint8Array(await r.arrayBuffer());if(data.length!==GRADE_SIZE**3*4)throw new Error('Grade data size');
   const tex=new T.Data3DTexture(data,GRADE_SIZE,GRADE_SIZE,GRADE_SIZE);
   tex.name='Baked filmic grade '+w;tex.format=T.RGBAFormat;tex.type=T.UnsignedByteType;tex.minFilter=tex.magFilter=T.LinearFilter;
   tex.generateMipmaps=false;tex.colorSpace=T.NoColorSpace;tex.needsUpdate=true;
   return [w,tex];
  }));
  return Object.fromEntries(entries);
 }catch(err){console.warn('Using analytic filmic grades',err?.message);return null;}
}
export const VIVID_GRADE_GLSL=`
  vec3 fit(vec3 v){return (v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);}
  float gradeSoftScale(float boost,float limit){
   float k=.78,q=boost/max(limit,1e-5),t=max(0.,q-k);
   return q<=k?boost:limit*(k+(1.-k)*t/(t+1.-k));
  }
  vec3 compressGrade(vec3 c,float l){
   vec3 d=c-vec3(l);float hi=max(d.r,max(d.g,d.b)),lo=-min(d.r,min(d.g,d.b));
   float limit=min((1.-l)/max(hi,1e-4),l/max(lo,1e-4));return clamp(vec3(l)+d*gradeSoftScale(1.,limit),0.,1.);
  }
  vec3 filmic(vec3 c){const mat3 i=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
   vec3 raw=o*fit(i*(max(c,vec3(0.))*exposure/.6));return compressGrade(raw,clamp(dot(raw,vec3(.2126,.7152,.0722)),0.,1.));}
  vec3 toSRGB(vec3 c){return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));}
  // Hue-preserving compression: preserve display luma and limit the chroma
  // by its available headroom instead of clipping individual channels.
  vec3 vivid(vec3 c){
   float l=dot(c,vec3(.2126,.7152,.0722));
   c*=mix(shadows,highlights,smoothstep(.0,.65,l));
   c=toSRGB(compressGrade(c,clamp(dot(c,vec3(.2126,.7152,.0722)),0.,1.)));
   l=dot(c,vec3(.2126,.7152,.0722));
   float edge=4.*l*(1.-l);
   float shaped=l+(contrast-1.)*(l-.5)*edge;
   vec3 d=c-vec3(l);
   float hi=max(d.r,max(d.g,d.b));
   float lo=-min(d.r,min(d.g,d.b));
   float gamut=min((1.-shaped)/max(hi,1e-4),shaped/max(lo,1e-4));
   // Keep the last glints neutral, preserve rich paint rather than neon.
   float boost=mix(saturation,1.,smoothstep(.78,.99,l));
   return clamp(vec3(shaped)+d*gradeSoftScale(boost,gamut*.98),0.,1.);
  }
`;
export const speedEffect=speed=>{const k=Math.max(0,Math.min(1,(speed-14)/12));return k*k;};

export const VEHICLE_FOCUS_LIMIT=10;
const focusCorner=new T.Vector3();
export function projectVehicleFocus(camera,cars,visible=()=>true,output=[]){
 let n=0;
 for(const car of cars){
  if(n>=VEHICLE_FOCUS_LIMIT||!visible(car))continue;
  // Include vehicle suspension, body, wing and all wheels, irrespective of
  // heading or the camera's look-ahead offset. Conservative bounds avoid
  // dragging part of a bright livery into surrounding motion blur.
  let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity,behind=false;
  for(const dx of [-2.45,2.45])for(const dy of [-.3,1.65])for(const dz of [-2.45,2.45]){
   focusCorner.set(car.x+dx,car.y+dy,car.z+dz).applyMatrix4(camera.matrixWorldInverse);
   if(focusCorner.z>=-camera.near){behind=true;continue;}
   focusCorner.applyMatrix4(camera.projectionMatrix);
   l=Math.min(l,focusCorner.x*.5+.5);r=Math.max(r,focusCorner.x*.5+.5);
   b=Math.min(b,focusCorner.y*.5+.5);t=Math.max(t,focusCorner.y*.5+.5);
  }
  if(behind){if(l===Infinity)continue;l=0;r=1;b=0;t=1;}
  if(r<0||l>1||t<0||b>1)continue;
  const rect=output[n]||new T.Vector4();rect.set(Math.max(0,l-.014),Math.max(0,b-.014),Math.min(1,r+.014),Math.min(1,t+.014));output[n++]=rect;
 }
 output.length=n;return output;
}
export const VEHICLE_CLARITY_GLSL=`
  uniform vec4 vehicleFocus[10];
  uniform int vehicleFocusCount;
  uniform vec2 sceneTexel;
  uniform float upscaleStrength;
  // Broad screen-space boxes are cheap, conservative and temporally stable;
  // a feather outside each box avoids a visible edge around the car.
  float vehicleClarity(vec2 uv){
   float protect=0.;
   for(int i=0;i<10;i++){
    if(i>=vehicleFocusCount)break;
    vec4 box=vehicleFocus[i];
    vec2 outside=max(max(box.xy-uv,uv-box.zw),vec2(0.));
    protect=max(protect,1.-smoothstep(0.,.018,length(outside)));
   }
   return protect;
  }
  vec3 detailReconstruct(vec2 uv,vec3 center,float amount){
   vec3 left=texture2D(map,uv-vec2(sceneTexel.x,0.)).rgb;
   vec3 right=texture2D(map,uv+vec2(sceneTexel.x,0.)).rgb;
   vec3 bottom=texture2D(map,uv-vec2(0.,sceneTexel.y)).rgb;
   vec3 top=texture2D(map,uv+vec2(0.,sceneTexel.y)).rgb;
   vec3 lower=min(center,min(min(left,right),min(bottom,top)));
   vec3 upper=max(center,max(max(left,right),max(bottom,top)));
   // Limited high frequency recovery; no overshoot, color fringe or ringing.
   vec3 detail=center-(left+right+top+bottom)*.25;
   return clamp(center+detail*amount,lower,upper);
  }
`;
const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const shader=(fragmentShader,uniforms,extra={})=>new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,...extra});
const target=(w,h,extra={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...extra});

export function createPostFX(renderer,{mobile=false,gradeLuts=null}={}){
 const levels=mobile?4:5,quad=new FullScreenQuad(),size=new T.Vector2(),mips=[];
 const sceneTarget=target(2,2,{depthBuffer:true,samples:mobile?2:4});
 for(let i=0;i<levels;i++)mips.push(target(2,2));
 const down=shader(`varying vec2 vUv;uniform sampler2D map;uniform vec2 texel;uniform float threshold;
  void main(){vec3 c=texture2D(map,vUv).rgb*.5;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)<.5?-1.:1.);c+=texture2D(map,vUv+o*texel).rgb*.125;}
  if(threshold>0.){float l=max(c.r,max(c.g,c.b));float soft=clamp(l-threshold+.25,0.,.5);c*=max(soft*soft,l-threshold)/max(l,1e-4);c=min(c,vec3(8.));}
  gl_FragColor=vec4(c,1.);}`,{map:{value:null},texel:{value:new T.Vector2()},threshold:{value:0}});
 const up=shader(`varying vec2 vUv;uniform sampler2D map;uniform vec2 texel;
  void main(){vec3 c=texture2D(map,vUv).rgb*4.;
  c+=(texture2D(map,vUv+vec2(texel.x,0.)).rgb+texture2D(map,vUv-vec2(texel.x,0.)).rgb+texture2D(map,vUv+vec2(0.,texel.y)).rgb+texture2D(map,vUv-vec2(0.,texel.y)).rgb)*2.;
  c+=texture2D(map,vUv+texel).rgb+texture2D(map,vUv-texel).rgb+texture2D(map,vUv+vec2(texel.x,-texel.y)).rgb+texture2D(map,vUv+vec2(-texel.x,texel.y)).rgb;
  gl_FragColor=vec4(c/16.,1.);}`,{map:{value:null},texel:{value:new T.Vector2()}},{blending:T.AdditiveBlending,transparent:true});
 const uniforms={map:{value:null},glow:{value:null},gradeLut:{value:gradeLuts?.sun||null},exposure:{value:1},saturation:{value:1},contrast:{value:1},bloom:{value:0},vignette:{value:0},speed:{value:0},shadows:{value:new T.Vector3()},highlights:{value:new T.Vector3()},aspect:{value:1},vehicleFocus:{value:Array.from({length:VEHICLE_FOCUS_LIMIT},()=>new T.Vector4())},vehicleFocusCount:{value:0},sceneTexel:{value:new T.Vector2(1,1)},upscaleStrength:{value:0}};
 const finish=shader(`varying vec2 vUv;uniform sampler2D map,glow;uniform float exposure,saturation,contrast,bloom,vignette,speed,aspect;uniform vec3 shadows,highlights;
  #ifdef DM_GRADE_LUT
   precision highp sampler3D;
   uniform sampler3D gradeLut;
   vec3 bakedGrade(vec3 linearHDR){
    vec3 coords=clamp(log2(vec3(1.)+max(linearHDR,vec3(0.))*float(GRADE_SHAPER))/log2(1.+float(GRADE_SHAPER)*float(GRADE_MAX)),0.,1.);
    return texture(gradeLut,(coords*(float(GRADE_SIZE)-1.)+.5)/float(GRADE_SIZE)).rgb;
   }
  #endif
  ${VIVID_GRADE_GLSL}
  ${VEHICLE_CLARITY_GLSL}
  void main(){
   vec2 d=vUv-.5;float r=length(d*vec2(aspect,1.))/length(vec2(aspect,1.)*.5);
   vec3 c=texture2D(map,vUv).rgb;
   float clarity=(upscaleStrength>.001||speed>.001)?vehicleClarity(vUv):0.;
   if(clarity>.001&&upscaleStrength>.001)c=detailReconstruct(vUv,c,upscaleStrength*clarity);
   float s=speed*smoothstep(.50,1.,r)*(1.-clarity);
   if(s>.001){vec3 sum=c;for(int i=1;i<=2;i++){sum+=texture2D(map,vUv-d*s*.004*float(i)).rgb;}c=sum/3.;}
   c+=texture2D(glow,vUv).rgb*bloom;
   #ifdef DM_GRADE_LUT
    c=bakedGrade(c);
   #else
    c=filmic(c);
    c=vivid(c);
   #endif
   c*=1.-vignette*smoothstep(.45,1.15,r);
   gl_FragColor=vec4(c,1.);
  }`,uniforms,gradeLuts?{defines:{DM_GRADE_LUT:1,GRADE_SIZE,GRADE_MAX,GRADE_SHAPER}}:{});
 let grade=GRADES.sun,bloomOn=true,speed=0,width=0,height=0,sceneRatio=null;
 const outputSize=new T.Vector2();
 function resize(w,h){
  if(w===width&&h===height)return;width=w;height=h;let a=w,b=h;
  for(const m of mips){a=Math.max(1,a>>1);b=Math.max(1,b>>1);m.setSize(a,b);}
 }
 function draw(material,output,clear=true){quad.material=material;renderer.setRenderTarget(output);const auto=renderer.autoClear;renderer.autoClear=clear;quad.render(renderer);renderer.autoClear=auto;}
 function composite(input,output){
  resize(input.width,input.height);
  if(bloomOn){
   let source=input;
   mips.forEach((m,i)=>{down.uniforms.map.value=source.texture;down.uniforms.texel.value.set(1/source.width,1/source.height);down.uniforms.threshold.value=i===0?grade.threshold:0;draw(down,m);source=m;});
   for(let i=levels-1;i>0;i--){up.uniforms.map.value=mips[i].texture;up.uniforms.texel.value.set(1/mips[i].width,1/mips[i].height);draw(up,mips[i-1],false);}
  }
  const u=uniforms;u.map.value=input.texture;u.glow.value=mips[0].texture;u.bloom.value=bloomOn?grade.bloom/levels*1.6:0;
  for(const key of ['exposure','saturation','contrast','vignette'])u[key].value=grade[key];
  u.shadows.value.fromArray(grade.shadows);u.highlights.value.fromArray(grade.highlights);u.speed.value=speed;u.aspect.value=input.width/input.height;
  renderer.getDrawingBufferSize(outputSize);u.sceneTexel.value.set(1/input.width,1/input.height);
  // Detail recovery only when the final output actually exceeds scene density.
  const density=Math.min(input.width/outputSize.x,input.height/outputSize.y);
  u.upscaleStrength.value=output?0:Math.min(.48,Math.max(0,(1-density)*1.2));
  draw(finish,output);
 }
 class FinishPass extends Pass{
  render(r,writeBuffer,readBuffer){composite(readBuffer,this.renderToScreen?null:writeBuffer);}
 }
 const prepareSceneTarget=()=>{if(sceneRatio===null)renderer.getDrawingBufferSize(size);else{renderer.getSize(size);size.set(Math.max(1,Math.floor(size.x*sceneRatio)),Math.max(1,Math.floor(size.y*sceneRatio)));}if(sceneTarget.width!==size.x||sceneTarget.height!==size.y)sceneTarget.setSize(size.x,size.y);return sceneTarget;};
 return{
  prepareSceneTarget,
  render(scene,camera){
   prepareSceneTarget();
   renderer.setRenderTarget(sceneTarget);renderer.render(scene,camera);composite(sceneTarget,null);
  },
  createPass(){return new FinishPass();},
  setWeather(w){grade=GRADES[w]||GRADES.sun;uniforms.gradeLut.value=gradeLuts?.[w]||gradeLuts?.sun||null;},
  setSceneRatio(ratio){sceneRatio=Number.isFinite(ratio)&&ratio>0?ratio:null;},
  setVehicles(rects){uniforms.vehicleFocusCount.value=Math.min(VEHICLE_FOCUS_LIMIT,rects.length);for(let i=0;i<uniforms.vehicleFocusCount.value;i++)uniforms.vehicleFocus.value[i].copy(rects[i]);},
  setBloom(on){bloomOn=on;},
  setSpeed(v){speed=speedEffect(v);},
  get state(){return {bloom:bloomOn,speed,bakedGrade:!!gradeLuts,sceneWidth:sceneTarget.width,sceneHeight:sceneTarget.height,vehicleFocus:uniforms.vehicleFocusCount.value};}
 };
}
