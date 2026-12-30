import * as T from 'three';
const TAU=Math.PI*2;
// One spatially coherent breeze clock: no per-plant CPU work or allocation.
export const windTime={value:0}, windStrength={value:1}, windQuality={value:1};
const clamp01=x=>Math.min(1,Math.max(0,x));
export function windOffset(height,worldX,worldZ,seconds,gain=.042,strength=1,weight=1){
 const h=Math.max(0,height),w=h*h*weight*gain*strength;
 const sweep=Math.sin(seconds*.73-worldX*.055-worldZ*.035);
 const gust=.40+.60*(.5+.5*sweep);
 const q=seconds*2.1+worldX*.31+worldZ*.23+h*2.8;
 return [w*(gust*.82+.18*Math.sin(q)),w*(gust*.49+.12*Math.sin(q*1.37))];
}
export function setWindWeather(w){windStrength.value=w==='rain'?1.65:w==='snow'?.72:w==='night'?.80:1;}
export function setWindQuality(q){windQuality.value=q==='low'?.24:1;}
// Static, normalized vertex flexibility for composite plants/cloth. The callback
// is only called while constructing a source geometry, never while rendering.
export function bakeWindWeights(g,weight){
 const pos=g.attributes.position,a=new Float32Array(pos.count);
 for(let i=0;i<pos.count;i++)a[i]=clamp01(weight(pos.getX(i),pos.getY(i),pos.getZ(i),i));
 g.setAttribute('dmWindWeight',new T.BufferAttribute(a,1));return g;
}
const installed=new WeakSet();
export function installVertexWind(material,{time=windTime,gain=.042,base=0,weighted=false,cloth=false}={}){
 if(!material||installed.has(material))return material;
 installed.add(material);
 const previous=material.onBeforeCompile,prevKey=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  shader.uniforms.natureTime=time;shader.uniforms.dmWindStrength=windStrength;shader.uniforms.dmWindQuality=windQuality;
  shader.vertexShader='uniform float natureTime;\nuniform float dmWindStrength;\nuniform float dmWindQuality;\n'+(weighted?'attribute float dmWindWeight;\n':'')+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec4 dmWindRoot = vec4(0.,0.,0.,1.);
   mat3 dmWindBasis = mat3(modelMatrix);
   #ifdef USE_INSTANCING
     dmWindRoot = instanceMatrix * dmWindRoot;
     dmWindBasis = dmWindBasis * mat3(instanceMatrix);
   #endif
   vec3 dmWindWorld = (modelMatrix * dmWindRoot).xyz;
   float dmWindH = ${cloth?'1.0':`max(0.,position.y + ${Number(base).toFixed(5)})`};
   float dmWeight = ${weighted?'dmWindWeight':'1.0'};
   float dmGust = .40+.60*(.5+.5*sin(natureTime*.73-dmWindWorld.x*.055-dmWindWorld.z*.035));
   float dmWindQ = natureTime*2.1+dmWindWorld.x*.31+dmWindWorld.z*.23+dmWindH*2.8${cloth?'+position.x*6.0':''};
   float dmWindAmp = dmWindH*dmWindH*dmWeight*${gain.toFixed(6)}*dmWindStrength*dmWindQuality;
   vec3 dmWindWorldOffset = vec3(.82,.0,.49)*dmGust;
   if(dmWindQuality>.5)dmWindWorldOffset+=vec3(.18*sin(dmWindQ),0.,.12*sin(dmWindQ*1.37));
   dmWindWorldOffset*=dmWindAmp;
   // Rotate the common wind direction into this instance's local frame.
   // The object's authored scale still controls how far a tip moves.
   transformed.x += dot(dmWindWorldOffset,normalize(dmWindBasis[0]));
   transformed.z += dot(dmWindWorldOffset,normalize(dmWindBasis[2]));
   ${cloth?'transformed.z += dmWindAmp*(.60*sin(natureTime*5.1-dmWindH*4.2-position.x*6.0-position.y*5.0+dmWindWorld.x*.21+dmWindWorld.z*.17));':''}
   `);
 };
 material.customProgramCacheKey=()=>prevKey+'-world-gust-v37-'+gain+'-'+base+'-'+weighted+'-'+cloth;
 material.needsUpdate=true;return material;
}
export function windShadow(mesh,options={}){
 if(!mesh.castShadow)return mesh;
 const m=mesh.material,d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:m.map,alphaMap:m.alphaMap,alphaTest:m.alphaTest,side:m.side});
 installVertexWind(d,options);mesh.customDepthMaterial=d;return mesh;
}
export function makeNatureMotion(){
 const time=windTime,flowing=[];
 function wind(material,gain=.042,base=0){return installVertexWind(material,{time,gain,base});}
 function flow(texture,speed,axis='y'){
  texture.wrapS=texture.wrapT=T.RepeatWrapping;flowing.push({texture,speed,axis});
 }
 function update(seconds){time.value=seconds;for(const o of flowing)o.texture.offset[o.axis]=flowOffset(seconds,o.speed);}
 return {time,wind,flow,update,setWeather:setWindWeather,setQuality:setWindQuality};
}
export function flowOffset(seconds,speed){return ((seconds*speed)%1+1)%1;}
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
