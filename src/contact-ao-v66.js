import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
// Eight depth-only horizon/contact taps at half resolution. One existing
// scene depth texture resolves alongside MSAA, no normals/MRT/second scene
// render. Final pass uses depth-aware bilateral upsampling, not blur.
export const CONTACT_AO_FS=`
varying vec2 vUv;
uniform sampler2D depthTex;
uniform mat4 projectionInverse;
uniform vec2 pixel,projectScale;
uniform float aoRadius;
vec3 viewPoint(vec2 uv,float dep){vec4 q=projectionInverse*vec4(uv*2.-1.,dep*2.-1.,1.);return q.xyz/q.w;}
vec2 depthCenter(vec2 uv){return (floor(clamp(uv,vec2(0.),vec2(.999999))/pixel)+.5)*pixel;}
vec3 point(vec2 uv){vec2 q=depthCenter(uv);return viewPoint(q,texture2D(depthTex,q).r);}
vec2 packDepth(float z){float d=clamp(z/80.,0.,.99999);vec2 e=fract(d*vec2(1.,255.));e.x-=e.y/255.;return e;}
void main(){
 vec2 centerUV=depthCenter(vUv);float d=texture2D(depthTex,centerUV).r;
 if(d>=.999999){gl_FragColor=vec4(0.,1.,1.,1.);return;}
 vec3 p=viewPoint(centerUV,d);float z=-p.z;
 if(z>65.||z<.15){gl_FragColor=vec4(0.,packDepth(z),1.);return;}
 vec3 l=point(centerUV-vec2(pixel.x,0.)),r=point(centerUV+vec2(pixel.x,0.));
 vec3 b=point(centerUV-vec2(0.,pixel.y)),t=point(centerUV+vec2(0.,pixel.y));
 vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p;
 vec3 dy=abs(b.z-p.z)<abs(t.z-p.z)?p-b:t-p;
 vec3 cn=cross(dx,dy);float cl=length(cn);
 if(cl<1e-7){gl_FragColor=vec4(0.,packDepth(z),1.);return;}
 vec3 n=normalize(cn);if(n.z<0.)n=-n;
 vec2 scale=projectScale*aoRadius/max(z,.2)*.5;
 float occ=0.;
 // Fixed symmetric sample set avoids per-frame random grain and flicker.
 for(int i=0;i<8;i++){
  float a=float(i)*.78539816;float radius=mod(float(i),2.)<.5?.54:1.;
  vec2 uv=centerUV+vec2(cos(a),sin(a))*scale*radius;
  if(any(lessThanEqual(uv,vec2(.0)))||any(greaterThanEqual(uv,vec2(1.))))continue;
  uv=depthCenter(uv);float dep=texture2D(depthTex,uv).r;if(dep>=.999999)continue;
  vec3 delta=viewPoint(uv,dep)-p;float len=length(delta);
  if(len<.035||len>aoRadius*1.25)continue;
  float horizon=max(0.,(dot(n,delta)-.035)/len-.10);
  occ+=horizon*(1.-smoothstep(aoRadius*.32,aoRadius*1.25,len));
 }
 float amount=clamp(occ*.34,0.,.58)*(1.-smoothstep(36.,65.,z));
 gl_FragColor=vec4(amount,packDepth(z),1.);
}
`;
export const CONTACT_AO_COMPOSITE_GLSL=`
uniform sampler2D dmContactDepth,dmContactMask;
uniform vec2 dmContactTexel;
uniform vec2 dmContactClip;
uniform float dmContactStrength;
float dmContactLinearDepth(float z){float a=dmContactClip.x,b=dmContactClip.y;return a*b/max(.00001,b-z*(b-a));}
float dmContactOcclusion(vec2 uv){
 float raw=texture2D(dmContactDepth,uv).r;
 if(raw>=.999999)return 0.;
 float z=dmContactLinearDepth(raw);vec2 p=uv/dmContactTexel-.5,base=(floor(p)+.5)*dmContactTexel,f=fract(p);
 float total=0.,weight=0.;
 for(int i=0;i<4;i++){
  vec2 o=vec2(float(i<2?0:1),mod(float(i),2.));
  vec4 tap=texture2D(dmContactMask,base+o*dmContactTexel);
  float zz=dot(tap.gb,vec2(1.,1./255.))*80.;
  float bilateral=exp(-abs(zz-z)*max(3.,16./max(z,1.)));
  float w=mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)*bilateral;
  weight+=w;total+=tap.r*w;
 }
 return weight>.01?total/weight:0.;
}
vec3 dmApplyContactAO(vec3 col,vec2 uv){
 if(dmContactStrength<=0.)return col;
 // Deliberately bounded ambient-like modulation; no AO on bright direct
 // highlights/emissive or the bloom result. This is not deferred indirect AO.
 float ambientShare=1.-smoothstep(.35,1.5,max(col.r,max(col.g,col.b)));
 return col*(1.-dmContactOcclusion(uv)*dmContactStrength*ambientShare);
}
`;
const vs='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function supportedContactAO(renderer,target,mobile=false){
 if(mobile||!renderer?.capabilities||renderer.capabilities.maxTextureSize<2048)return false;
 const gl=renderer.getContext?.();try{
  if(!gl||gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)<16)return false;
  if(!target.samples)return true;
  const depth=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES)||[]);
  return depth.includes(target.samples);
 }catch{return false;}
}
export function createContactAO(renderer,sceneTarget,{mobile=false}={}){
 const u={dmContactDepth:{value:null},dmContactMask:{value:null},dmContactTexel:{value:new T.Vector2(1,1)},dmContactClip:{value:new T.Vector2(.15,420)},dmContactStrength:{value:0}};
 let requested=false,active=false,failed=false,mask=null,depth=null,mat=null,quad=null,weather='sun',draws=0;
 const release=()=>{
  if(depth){sceneTarget.dispose();sceneTarget.depthTexture=null;depth.dispose();depth=null;}
  if(mask){mask.dispose();mask=null;}mat?.dispose();quad?.dispose();mat=quad=null;
  u.dmContactDepth.value=u.dmContactMask.value=null;u.dmContactStrength.value=0;active=false;
 };
 function activate(){
  if(active||failed||!requested||!supportedContactAO(renderer,sceneTarget,mobile))return active;
  try{
   // New offscreen depth attachment is owned only by this optional mode.
   sceneTarget.dispose();
   depth=new T.DepthTexture(sceneTarget.width,sceneTarget.height,T.UnsignedIntType);depth.format=T.DepthFormat;depth.minFilter=depth.magFilter=T.NearestFilter;depth.generateMipmaps=false;
   sceneTarget.depthTexture=depth;sceneTarget.resolveDepthBuffer=true;
   mask=new T.WebGLRenderTarget(2,2,{type:T.UnsignedByteType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false});
   mat=new T.ShaderMaterial({vertexShader:vs,fragmentShader:CONTACT_AO_FS,depthTest:false,depthWrite:false,uniforms:{depthTex:{value:depth},projectionInverse:{value:new T.Matrix4()},pixel:{value:new T.Vector2()},projectScale:{value:new T.Vector2()},aoRadius:{value:1.2}}});
   quad=new FullScreenQuad(mat);
   // Validate the actual target before enabling shader sampling, preserve
   // bound target and viewport as renderer owns them.
   if(renderer.initRenderTarget&&renderer.setRenderTarget){
    const old=renderer.getRenderTarget();try{
     renderer.initRenderTarget(sceneTarget);renderer.setRenderTarget(sceneTarget);
     const gl=renderer.getContext();if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('AO scene depth resolve target incomplete');
     renderer.initRenderTarget(mask);renderer.setRenderTarget(mask);
     if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('AO half target incomplete');
    }finally{renderer.setRenderTarget(old);}
   }
   active=true;return true;
  }catch(err){failed=true;release();console.warn('Optional contact AO disabled:',err.message);return false;}
 }
 function setEnabled(on){requested=!!on;if(!requested){release();return false;}return activate();}
 function prepare(){
  if(active&&!supportedContactAO(renderer,sceneTarget,mobile)){release();return false;}
  return active||activate();
 }
 function render(camera){
  u.dmContactStrength.value=0;if(!active)return;
  try{
   const w=Math.max(1,Math.ceil(sceneTarget.width/2)),h=Math.max(1,Math.ceil(sceneTarget.height/2));if(mask.width!==w||mask.height!==h)mask.setSize(w,h);
   const a=mat.uniforms;a.projectionInverse.value.copy(camera.projectionMatrixInverse);a.pixel.value.set(1/sceneTarget.width,1/sceneTarget.height);a.projectScale.value.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5]);
   const old=renderer.getRenderTarget(),auto=renderer.autoClear;
   try{renderer.setRenderTarget(mask);renderer.autoClear=true;quad.render(renderer);draws++;}
   finally{renderer.setRenderTarget(old);renderer.autoClear=auto;}
   u.dmContactDepth.value=depth;u.dmContactMask.value=mask.texture;u.dmContactTexel.value.set(1/w,1/h);u.dmContactClip.value.set(camera.near,camera.far);
   u.dmContactStrength.value=weather==='night'?.18:weather==='rain'?.28:.32;
  }catch(err){failed=true;release();console.warn('Optional contact AO render disabled:',err.message);}
 }
 return {uniforms:u,setEnabled,prepare,render,bypass(){u.dmContactStrength.value=0;},setWeather(w){weather=w;},dispose:release,get state(){return {active,requested,failed,draws,width:mask?.width??0,height:mask?.height??0};}};
}
