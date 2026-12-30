// Cinematic finish: multisampled HDR scene, soft bloom, filmic tone map and a
// per-weather grade. Also used as the final pass of the tilt-shift composer.
import * as T from 'three';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

export const GRADES=Object.freeze({
 sun:{exposure:1.03,saturation:1.48,contrast:1.16,bloom:.26,threshold:1.22,vignette:.055,shadows:[.965,1.0,1.05],highlights:[1.025,1.008,.985]},
 rain:{exposure:1.00,saturation:1.31,contrast:1.12,bloom:.28,threshold:1.25,vignette:.075,shadows:[.96,1.0,1.06],highlights:[.99,1.008,1.02]},
 snow:{exposure:.94,saturation:1.23,contrast:1.10,bloom:.14,threshold:1.48,vignette:.06,shadows:[.97,1.0,1.05],highlights:[1.005,1.005,1.005]},
 night:{exposure:1.14,saturation:1.32,contrast:1.10,bloom:.57,threshold:.84,vignette:.10,shadows:[.93,.985,1.10],highlights:[1.03,1.005,.97]}
});
export const VIVID_GRADE_GLSL=`
  vec3 fit(vec3 v){return (v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);}
  vec3 filmic(vec3 c){const mat3 i=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
   return clamp(o*fit(i*(c*exposure/.6)),0.,1.);}
  vec3 toSRGB(vec3 c){return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));}
  // Hue-preserving compression: preserve display luma and limit the chroma
  // by its available headroom instead of clipping individual channels.
  vec3 vivid(vec3 c){
   float l=dot(c,vec3(.2126,.7152,.0722));
   c*=mix(shadows,highlights,smoothstep(.0,.65,l));
   c=toSRGB(clamp(c,0.,1.));
   l=dot(c,vec3(.2126,.7152,.0722));
   float edge=4.*l*(1.-l);
   float shaped=l+(contrast-1.)*(l-.5)*edge;
   vec3 d=c-vec3(l);
   float hi=max(d.r,max(d.g,d.b));
   float lo=-min(d.r,min(d.g,d.b));
   float gamut=min((1.-shaped)/max(hi,1e-4),shaped/max(lo,1e-4));
   // Keep the last glints neutral, preserve rich paint rather than neon.
   float boost=mix(saturation,1.,smoothstep(.78,.99,l));
   return clamp(vec3(shaped)+d*min(boost,gamut*.98),0.,1.);
  }
`;
export const speedEffect=speed=>{const k=Math.max(0,Math.min(1,(speed-14)/12));return k*k;};

const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const shader=(fragmentShader,uniforms,extra={})=>new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,...extra});
const target=(w,h,extra={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...extra});

export function createPostFX(renderer,{mobile=false}={}){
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
 const uniforms={map:{value:null},glow:{value:null},exposure:{value:1},saturation:{value:1},contrast:{value:1},bloom:{value:0},vignette:{value:0},speed:{value:0},shadows:{value:new T.Vector3()},highlights:{value:new T.Vector3()},aspect:{value:1}};
 const finish=shader(`varying vec2 vUv;uniform sampler2D map,glow;uniform float exposure,saturation,contrast,bloom,vignette,speed,aspect;uniform vec3 shadows,highlights;
  ${VIVID_GRADE_GLSL}
  void main(){
   vec2 d=vUv-.5;float r=length(d*vec2(aspect,1.))/length(vec2(aspect,1.)*.5);
   vec3 c=texture2D(map,vUv).rgb;
   float s=speed*smoothstep(.50,1.,r);
   if(s>.001){vec3 sum=c;for(int i=1;i<=2;i++){sum+=texture2D(map,vUv-d*s*.004*float(i)).rgb;}c=sum/3.;}
   c+=texture2D(glow,vUv).rgb*bloom;
   c=filmic(c);
   c=vivid(c);
   c*=1.-vignette*smoothstep(.45,1.15,r);
   gl_FragColor=vec4(c,1.);
  }`,uniforms);
 let grade=GRADES.sun,bloomOn=true,speed=0,width=0,height=0;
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
  draw(finish,output);
 }
 class FinishPass extends Pass{
  render(r,writeBuffer,readBuffer){composite(readBuffer,this.renderToScreen?null:writeBuffer);}
 }
 const prepareSceneTarget=()=>{renderer.getDrawingBufferSize(size);if(sceneTarget.width!==size.x||sceneTarget.height!==size.y)sceneTarget.setSize(size.x,size.y);return sceneTarget;};
 return{
  prepareSceneTarget,
  render(scene,camera){
   prepareSceneTarget();
   renderer.setRenderTarget(sceneTarget);renderer.render(scene,camera);composite(sceneTarget,null);
  },
  createPass(){return new FinishPass();},
  setWeather(w){grade=GRADES[w]||GRADES.sun;},
  setBloom(on){bloomOn=on;},
  setSpeed(v){speed=speedEffect(v);},
  get state(){return {bloom:bloomOn,speed};}
 };
}
