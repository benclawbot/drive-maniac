// Cinematic finish: multisampled HDR scene, soft bloom, filmic tone map and a
// per-weather grade. Also used as the final pass of the tilt-shift composer.
import * as T from 'three';
import {createContactAO,CONTACT_AO_COMPOSITE_GLSL} from './contact-ao-v66.js';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

import {assetURL} from './asset-revisions.js';
import {createPhotoMeter,buildPhotographicMaterial,syncPhotoDefines,normalizeVisualStyle} from './photographic-v66.js';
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
  uniform float upscaleStrength,spatialFallback;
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
  // V59: a compact FXAA-style directional resolve fused into the existing
  // HDR-to-display pass. Use perceptual luminance for edge selection, source
  // texel size for reconstruction, and leave flat/low-contrast pixels alone.
  float aaLuma(vec3 c){
   float l=max(0.,dot(c,vec3(.2126,.7152,.0722)));
   return sqrt(l/(.65+l));
  }
  vec3 resolveSpatialAA(vec2 uv,vec3 center,out float edge){
   vec2 t=sceneTexel;
   vec3 nw=texture2D(map,uv+t*vec2(-1.,1.)).rgb;
   vec3 ne=texture2D(map,uv+t*vec2(1.,1.)).rgb;
   vec3 sw=texture2D(map,uv+t*vec2(-1.,-1.)).rgb;
   vec3 se=texture2D(map,uv+t*vec2(1.,-1.)).rgb;
   float m=aaLuma(center),a=aaLuma(nw),b=aaLuma(ne),c=aaLuma(sw),d=aaLuma(se);
   float lo=min(m,min(min(a,b),min(c,d))),hi=max(m,max(max(a,b),max(c,d)));
   float contrast=hi-lo;
   edge=smoothstep(max(.032,hi*.10),max(.10,hi*.25),contrast);
   if(edge<.001)return center;
   vec2 dir=vec2(-(a+b-c-d),a+c-b-d);
   float reduce=max((a+b+c+d)*.03125,.0078125);
   dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),vec2(-6.),vec2(6.))*t;
   vec3 inner=(texture2D(map,uv-dir/6.).rgb+texture2D(map,uv+dir/6.).rgb)*.5;
   vec3 outer=inner*.5+(texture2D(map,uv-dir*.5).rgb+texture2D(map,uv+dir*.5).rgb)*.25;
   float test=aaLuma(outer);
   vec3 resolved=test<lo||test>hi?inner:outer;
   // MSAA already resolves many silhouettes. Use the directional filter on
   // residual edges and do not apply the detail sharpening to those pixels.
   return mix(center,resolved,edge*.66);
  }
  // Bounded bicubic reconstruction. The nine bilinear samples evaluate the
  // 4x4 Catmull-Rom kernel, preserving fine livery edges during dynamic
  // resolution instead of blurring them with an extra AA pass.
  vec3 reconstructVehicle(vec2 uv,vec3 center){
   vec2 pos=uv/sceneTexel,base=floor(pos-.5)+.5,f=pos-base;
   vec2 w0=f*(-.5+f*(1.-.5*f));
   vec2 w1=1.+f*f*(-2.5+1.5*f);
   vec2 w2=f*(.5+f*(2.-1.5*f));
   vec2 w3=f*f*(-.5+.5*f),w12=w1+w2;
   vec2 p0=(base-1.)*sceneTexel,p3=(base+2.)*sceneTexel,p12=(base+w2/w12)*sceneTexel;
   vec3 c00=texture2D(map,p0).rgb,c01=texture2D(map,vec2(p0.x,p12.y)).rgb,c02=texture2D(map,vec2(p0.x,p3.y)).rgb;
   vec3 c10=texture2D(map,vec2(p12.x,p0.y)).rgb,c11=texture2D(map,p12).rgb,c12=texture2D(map,vec2(p12.x,p3.y)).rgb;
   vec3 c20=texture2D(map,vec2(p3.x,p0.y)).rgb,c21=texture2D(map,vec2(p3.x,p12.y)).rgb,c22=texture2D(map,p3).rgb;
   vec3 result=c00*w0.x*w0.y+c01*w0.x*w12.y+c02*w0.x*w3.y+
     c10*w12.x*w0.y+c11*w12.x*w12.y+c12*w12.x*w3.y+
     c20*w3.x*w0.y+c21*w3.x*w12.y+c22*w3.x*w3.y;
   vec3 lo=min(center,min(min(c01,c10),min(c12,c21)));
   vec3 hi=max(center,max(max(c01,c10),max(c12,c21)));
   return clamp(result,lo,hi);
  }

`;
const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const shader=(fragmentShader,uniforms,extra={})=>new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,...extra});
const target=(w,h,extra={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...extra});

// Different integrated/mobile GPUs can support fewer HDR renderbuffer
// samples than the generic MAX_SAMPLES limit. Pin to a common supported
// color/depth format count so 4x never creates an incomplete framebuffer.
export function supportedSceneSamples(renderer,requested){
 const cap=Math.max(0,Math.min(requested,renderer.capabilities.maxSamples??4));
 const gl=renderer.getContext?.();
 if(!gl?.getInternalformatParameter)return cap;
 try{
  const colors=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)||[]);
  const depths=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES)||[]);
  return Math.max(0,...colors.filter(n=>n<=cap&&depths.includes(n)));
 }catch{return 0;}
}

export function createPostFX(renderer,{mobile=false,gradeLuts=null}={}){
 let gpuProfiler=null;const profileScope=(label,work)=>gpuProfiler?gpuProfiler(label,work):work();
 const levels=mobile?4:5,quad=new FullScreenQuad(),size=new T.Vector2(),mips=[];
 const sceneTarget=target(2,2,{depthBuffer:true,samples:supportedSceneSamples(renderer,4)});
 const contactAO=createContactAO(renderer,sceneTarget,{mobile});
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
 const uniforms={map:{value:null},glow:{value:null},gradeLut:{value:gradeLuts?.sun||null},exposure:{value:1},saturation:{value:1},contrast:{value:1},bloom:{value:0},vignette:{value:0},speed:{value:0},shadows:{value:new T.Vector3()},highlights:{value:new T.Vector3()},aspect:{value:1},vehicleFocus:{value:Array.from({length:VEHICLE_FOCUS_LIMIT},()=>new T.Vector4())},vehicleFocusCount:{value:0},sceneTexel:{value:new T.Vector2(1,1)},upscaleStrength:{value:0},spatialFallback:{value:0},...contactAO.uniforms};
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
  #ifdef DM_CONTACT_AO
  ${CONTACT_AO_COMPOSITE_GLSL}
  #endif
  void main(){
   vec2 d=vUv-.5;float r=length(d*vec2(aspect,1.))/length(vec2(aspect,1.)*.5);
   vec3 raw=texture2D(map,vUv).rgb;float aaEdge=0.;
   vec3 c=spatialFallback>.5?resolveSpatialAA(vUv,raw,aaEdge):raw;
   float clarity=(upscaleStrength>.001||speed>.001)?vehicleClarity(vUv):0.;
   if(clarity>.001&&upscaleStrength>.001){
    vec3 sharp=reconstructVehicle(vUv,raw);
    c=mix(c,sharp,clarity*(1.-aaEdge)*min(1.,upscaleStrength*3.));
   }
   float s=speed*smoothstep(.50,1.,r)*(1.-clarity);
   if(s>.001){vec3 sum=c;for(int i=1;i<=2;i++){sum+=texture2D(map,vUv-d*s*.004*float(i)).rgb;}c=sum/3.;}
   #ifdef DM_CONTACT_AO
   c=dmApplyContactAO(c,vUv);
   #endif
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
 function setAOShader(on){const d=finish.defines??(finish.defines={});if(!!d.DM_CONTACT_AO===!!on)return;if(on)d.DM_CONTACT_AO=1;else delete d.DM_CONTACT_AO;finish.needsUpdate=true;}
 let style='miniature',photoFinish=null,photoMeter=null,photoFailed=false,photoWeather='sun';
 const outputSize=new T.Vector2();
 function resize(w,h){
  if(w===width&&h===height)return;width=w;height=h;let a=w,b=h;
  for(const m of mips){a=Math.max(1,a>>1);b=Math.max(1,b>>1);m.setSize(a,b);}
 }
 function draw(material,output,clear=true){quad.material=material;renderer.setRenderTarget(output);const auto=renderer.autoClear;renderer.autoClear=clear;quad.render(renderer);renderer.autoClear=auto;}
 function composite(input,output){
  resize(input.width,input.height);
  if(bloomOn)profileScope("bloom",()=>{
   let source=input;
   mips.forEach((m,i)=>{down.uniforms.map.value=source.texture;down.uniforms.texel.value.set(1/source.width,1/source.height);down.uniforms.threshold.value=i===0?grade.threshold:0;draw(down,m);source=m;});
   for(let i=levels-1;i>0;i--){up.uniforms.map.value=mips[i].texture;up.uniforms.texel.value.set(1/mips[i].width,1/mips[i].height);draw(up,mips[i-1],false);}
  });
  const u=uniforms;u.map.value=input.texture;u.glow.value=mips[0].texture;u.bloom.value=bloomOn?grade.bloom/levels*1.6:0;
  for(const key of ['exposure','saturation','contrast','vignette'])u[key].value=grade[key];
  u.shadows.value.fromArray(grade.shadows);u.highlights.value.fromArray(grade.highlights);u.speed.value=speed;u.aspect.value=input.width/input.height;
  renderer.getDrawingBufferSize(outputSize);u.sceneTexel.value.set(1/input.width,1/input.height);
  // Detail recovery only when the final output actually exceeds scene density.
  const density=Math.min(input.width/outputSize.x,input.height/outputSize.y);
  u.spatialFallback.value=(input.samples??sceneTarget.samples)<2?1:0;
  u.upscaleStrength.value=output?0:Math.min(.48,Math.max(0,(1-density)*1.2));
  profileScope("finish",()=>{
  if(style==='photo'){
   photoFinish??=buildPhotographicMaterial(finish,uniforms);syncPhotoDefines(photoFinish,finish,uniforms);
   if(!photoFailed){
    try{photoMeter??=createPhotoMeter();photoMeter.setWeather(photoWeather);
     photoFinish.uniforms.dmPhotoExposure.value=photoMeter.capture(input,draw);
     photoFinish.uniforms.dmPhotoMeter.value=1;
    }catch(err){photoFailed=true;photoMeter?.dispose();photoMeter=null;photoFinish.uniforms.dmPhotoMeter.value=0;console.warn('Photographic auto-exposure unavailable',err);}
   }
   draw(photoFinish,output);
  }else draw(finish,output);
  });
 }
 class FinishPass extends Pass{
  render(r,writeBuffer,readBuffer){contactAO.bypass();setAOShader(false);composite(readBuffer,this.renderToScreen?null:writeBuffer);}
 }
 const prepareSceneTarget=()=>{if(sceneRatio===null)renderer.getDrawingBufferSize(size);else{renderer.getSize(size);size.set(Math.max(1,Math.floor(size.x*sceneRatio)),Math.max(1,Math.floor(size.y*sceneRatio)));}if(sceneTarget.width!==size.x||sceneTarget.height!==size.y)sceneTarget.setSize(size.x,size.y);return sceneTarget;};
 return{
  prepareSceneTarget,
  releaseSceneTarget(){sceneTarget.dispose();},
  dispose(){contactAO.dispose();sceneTarget.dispose();for(const target of mips)target.dispose();down.dispose();up.dispose();finish.dispose();photoFinish?.dispose();photoMeter?.dispose();quad.dispose();},
  render(scene,camera){
   prepareSceneTarget();
   setAOShader(contactAO.prepare());renderer.setRenderTarget(sceneTarget);profileScope("scene",()=>renderer.render(scene,camera));if(contactAO.state.active)profileScope("contactAO",()=>contactAO.render(camera));else contactAO.bypass();setAOShader(contactAO.state.active);composite(sceneTarget,null);
  },
  createPass(){return new FinishPass();},
  setSamples(samples){samples=supportedSceneSamples(renderer,samples);if(sceneTarget.samples===samples)return false;sceneTarget.dispose();sceneTarget.samples=samples;return true;},
  setStyle(value){const next=normalizeVisualStyle(value);if(next!==style){style=next;photoMeter?.reset();}return style;},
  setContactAO(on){setAOShader(contactAO.setEnabled(on));},
  setWeather(w){contactAO.setWeather(w);photoWeather=w;grade=GRADES[w]||GRADES.sun;uniforms.gradeLut.value=gradeLuts?.[w]||gradeLuts?.sun||null;},
  setSceneRatio(ratio){sceneRatio=Number.isFinite(ratio)&&ratio>0?ratio:null;},
  setVehicles(rects){uniforms.vehicleFocusCount.value=Math.min(VEHICLE_FOCUS_LIMIT,rects.length);for(let i=0;i<uniforms.vehicleFocusCount.value;i++)uniforms.vehicleFocus.value[i].copy(rects[i]);},
  setGpuProfiler(fn){gpuProfiler=typeof fn==='function'?fn:null;},
  setBloom(on){bloomOn=on;},
  setSpeed(v){speed=speedEffect(v);},
  get state(){return {style,autoExposure:style==='photo'&&!photoFailed,metreTargets:photoMeter?2:0,bloom:bloomOn,speed,bakedGrade:!!gradeLuts,sceneWidth:sceneTarget.width,sceneHeight:sceneTarget.height,vehicleFocus:uniforms.vehicleFocusCount.value,msaaSamples:sceneTarget.samples,spatialFallback:sceneTarget.samples<2,contactAO:contactAO.state};}
 };
}
