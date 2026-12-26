import * as T from 'three';
const TAU=Math.PI*2;
export function windOffset(height,worldX,worldZ,seconds,gain=.042){
 const weight=Math.max(0,height)**2,phase=worldX*.137+worldZ*.193;
 const q=seconds*1.65+phase+height*2.8;
 return [Math.sin(q)*weight*gain,Math.sin(q*1.65+phase)*weight*gain*.64];
}
export function flowOffset(seconds,speed){return ((seconds*speed)%1+1)%1;}
export function makeNatureMotion(){
 const time={value:0};const flowing=[];const installed=new WeakSet();
 function wind(material,gain=.042,base=0){
  if(!material||installed.has(material))return;
  installed.add(material);
  const previous=material.onBeforeCompile,prevKey=material.customProgramCacheKey.bind(material);
  material.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer);
   shader.uniforms.natureTime=time;
   shader.vertexShader='uniform float natureTime;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec4 rootLocal = vec4(0.0,0.0,0.0,1.0);
   #ifdef USE_INSTANCING
   rootLocal = instanceMatrix * rootLocal;
   #endif
   vec3 rootWorld = (modelMatrix * rootLocal).xyz;
   float h = max(0.0, position.y + ${Number(base).toFixed(5)});
   float phase = rootWorld.x * .137 + rootWorld.z * .193;
   float q = natureTime * 1.65 + phase + h * 2.8;
   transformed.x += sin(q) * h * h * ${Number(gain).toFixed(6)};
   transformed.z += sin(q*1.65+phase) * h * h * ${Number(gain*.64).toFixed(6)};
   `);
  };
  material.customProgramCacheKey=()=>prevKey()+'-anchored-nature-wind-v1-'+gain+'-'+base;
  material.needsUpdate=true;
 }
 function flow(texture,speed,axis='y'){
  texture.wrapS=texture.wrapT=T.RepeatWrapping;flowing.push({texture,speed,axis});
 }
 function update(seconds){time.value=seconds;for(const o of flowing)o.texture.offset[o.axis]=flowOffset(seconds,o.speed);}
 return {time,wind,flow,update};
}
// Procedural animated waterfall texture. No external image or hand-edited reference.
export function waterfallTexture(){
 const c=document.createElement('canvas');c.width=256;c.height=512;const g=c.getContext('2d');
 let seed=56172;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 g.fillStyle='#457f88';g.fillRect(0,0,256,512);
 for(let i=0;i<460;i++){
  const x=rand()*256,y=rand()*512,w=.45+rand()*4.4,h=18+rand()*145,dx=(rand()-.5)*17;
  const alpha=.12+rand()*.64;
  for(let k=-1;k<=1;k++){let yy=y+k*512;const grad=g.createLinearGradient(x,yy,x+dx,yy+h);const tint=rand()<.79?'247,255,254':'153,220,231';grad.addColorStop(0,'rgba('+tint+',0)');grad.addColorStop(.29,'rgba('+tint+','+alpha+')');grad.addColorStop(.67,'rgba('+tint+','+(alpha*.75)+')');grad.addColorStop(1,'rgba('+tint+',0)');g.strokeStyle=grad;g.lineWidth=w;g.beginPath();g.moveTo(x,yy);g.bezierCurveTo(x+dx*.35,yy+h*.28,x-dx*.28,yy+h*.64,x+dx,yy+h);g.stroke();}
 }
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1,2);return t;
}
