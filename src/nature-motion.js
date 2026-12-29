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
// Tileable value noise. Long, asymmetric filaments and turbulent broken
// foam replace perfectly periodic bands; everything is generated locally.
const hash=(x,y)=>{let n=Math.imul(x+319,374761393)^Math.imul(y+791,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
const mix=(a,b,u)=>a+(b-a)*u;
export function tileNoise(u,v,nx,ny){
 const x=((u%1+1)%1)*nx,y=((v%1+1)%1)*ny,ix=Math.floor(x),iy=Math.floor(y);
 const fx=x-ix,fy=y-iy,s=fx*fx*(3-2*fx),t=fy*fy*(3-2*fy);
 const x1=(ix+1)%nx,y1=(iy+1)%ny;
 return mix(mix(hash(ix,iy),hash(x1,iy),s),mix(hash(ix,y1),hash(x1,y1),s),t);
}
export function waterfallTexel(u,v){
 const broad=tileNoise(u,v,9,6),warp=(tileNoise(u,v,15,11)-.5)*.016;
 const strand=tileNoise(u+warp,v,89,9),broken=tileNoise(u,v,39,42);
 const fine=tileNoise(u,v,170,57),flow=.43*broad+.35*strand+.14*broken+.08*fine;
 const foam=Math.min(1,Math.max(0,(flow-.27)*2.0));
 const highlight=Math.pow(foam,1.15);
 return [Math.round(mix(112,247,highlight)),Math.round(mix(152,254,highlight)),Math.round(mix(165,254,highlight)),Math.round(mix(99,244,foam))];
}
export async function waterfallTexture(){
 // Normal fast path: load the pre-baked original texture. Procedural fallback
 // uses the identical periodic noise if a local development asset is missing.
 for(const name of ['bloodshot-waterfall-v1.png','waterfall-v10.png'])try{const t=await new T.TextureLoader().loadAsync('./assets/pbr/'+name);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1,2);return t;}catch{}
 const c=document.createElement('canvas');c.width=512;c.height=1024;const g=c.getContext('2d'),image=g.createImageData(c.width,c.height);
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
  const rgba=waterfallTexel(x/c.width,y/c.height);image.data.set(rgba,(y*c.width+x)*4);
 }
 g.putImageData(image,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1,2);return t;
}

// Several independent, periodic wave directions with different scales and phases.
// Accumulate analytic gradients and normalize: no seams or single diagonal band.
export function waterNormalSample(u,v,phase=0){
 const waves=[[2,3,.16],[5,-2,.12],[8,7,.055],[-11,4,.043],[15,-9,.020],[23,11,.009]];
 let dx=0,dy=0;
 for(let i=0;i<waves.length;i++){const [kx,ky,a]=waves[i],q=TAU*(kx*u+ky*v)+i*2.399963+phase*(1+i*.57),g=a*Math.cos(q)*TAU;dx+=g*kx/8;dy+=g*ky/8;}
 const length=Math.hypot(dx,dy,1);
 return [-dx/length,-dy/length,1/length];
}

export async function waterfallNormalTexture(){try{const t=await new T.TextureLoader().loadAsync('./assets/pbr/bloodshot-waterfall-normal-v1.png');t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1,2);return t;}catch{return null;}}
