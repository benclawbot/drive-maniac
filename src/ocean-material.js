// Bloodshot (MIT, Anomaly 2026) ocean FFT / displaced-surface normal bakes.
// Two non-harmonic, time-periodic TMA cascades are sampled directly by WebGL2;
// no live FFT or additional draw pass. See tools/bake_bloodshot_ocean.py.
import * as T from 'three';
import {assetURL} from './asset-revisions.js';
export const OCEAN_LOOKS=Object.freeze({
 sun:{shallows:0x47b9b5,deep:0x073e60,glitter:0xfff0d0,strength:1.25,foam:0xe7f1ec,waves:1,roughness:.19},
 rain:{shallows:0x337c7d,deep:0x112e40,glitter:0xc7dcf2,strength:.34,foam:0xc7d8d9,waves:1.18,roughness:.25},
 snow:{shallows:0x7cbfc8,deep:0x255477,glitter:0xe8f4ff,strength:.9,foam:0xf1f6fa,waves:.92,roughness:.21},
 night:{shallows:0x194951,deep:0x071321,glitter:0xa9c8ff,strength:1.5,foam:0x728c9c,waves:1.02,roughness:.20}
});
export const OCEAN_BAKE=Object.freeze({size:64,frames:64,cascades:2,period:8,slopeRange:1.25,heightRange:1.6,coastSize:256,lengths:[37,7.9]});
let shared;
function bakedTextures(){
 if(shared)return shared;
 const {size,frames,cascades,coastSize}=OCEAN_BAKE;
 const waveBytes=new Uint8Array(size*size*frames*cascades*4),coastBytes=new Uint8Array(coastSize*coastSize*4);
 // Flat, valid placeholders. A failed download activates the shader's
 // animated analytic fallback rather than a permanently flat surface.
 for(let i=0;i<waveBytes.length;i+=4)waveBytes[i]=waveBytes[i+1]=waveBytes[i+2]=128;
 for(let i=0;i<coastBytes.length;i+=4){coastBytes[i]=coastBytes[i+1]=255;coastBytes[i+2]=coastBytes[i+3]=128;}
 const fft=new T.DataArrayTexture(waveBytes,size,size,frames*cascades);
 fft.format=T.RGBAFormat;fft.type=T.UnsignedByteType;fft.wrapS=fft.wrapT=T.RepeatWrapping;fft.magFilter=T.LinearFilter;fft.minFilter=T.LinearMipmapLinearFilter;
 fft.generateMipmaps=true;fft.colorSpace=T.NoColorSpace;fft.needsUpdate=true;
 const coast=new T.DataTexture(coastBytes,coastSize,coastSize,T.RGBAFormat,T.UnsignedByteType);
 coast.magFilter=coast.minFilter=T.LinearFilter;coast.colorSpace=T.NoColorSpace;coast.needsUpdate=true;
 const ready={value:0};
 shared={fft,coast,ready,promise:null};
 return shared;
}
export function preloadOceanData(){
 const data=bakedTextures();
 if(!data.promise){
  const bytes=async(name,length)=>{const r=await fetch(assetURL(new URL('./assets/runtime/'+name,import.meta.url)));if(!r.ok)throw Error('Ocean asset '+r.status);const b=new Uint8Array(await r.arrayBuffer());if(b.length!==length)throw Error('Ocean asset byte count');return b;};
  data.promise=Promise.all([bytes('ocean-fft-v1.bin',data.fft.image.data.length),bytes('ocean-coast-v1.bin',data.coast.image.data.length)]).then(([wave,coast])=>{
   data.fft.image.data.set(wave);data.coast.image.data.set(coast);data.fft.needsUpdate=true;data.coast.needsUpdate=true;data.ready.value=1;return true;
  }).catch(()=>false);
 }
 return data.promise;
}
export const OCEAN_COMMON_GLSL=`
 uniform highp sampler2DArray oceanFFT;
 uniform float natureTime,oceanReady,oceanWaveStrength;
 vec4 oceanAnalytic(vec2 p, float tile){
  float a=dot(p,vec2(.50,.38))*tile-natureTime*1.9*sqrt(tile),b=dot(p,vec2(-.22,.9))*tile-natureTime*2.5*sqrt(tile);
  float h=.22*sin(a)/sqrt(tile)+.09*sin(b)/sqrt(tile);
  vec2 slope=vec2(.50,.38)*(.22*sqrt(tile)*cos(a))+vec2(-.22,.9)*(.09*sqrt(tile)*cos(b));
  return vec4(slope,h,0.);
 }
 vec4 oceanFrame(vec2 p,float tile,float cascade){
  if(oceanReady<.5)return oceanAnalytic(p,cascade<.5?1.:4.);
  float phase=mod(natureTime,8.)*8.;
  float i0=floor(phase),i1=mod(i0+1.,64.);
  // Unwrapped UVs keep derivatives continuous across repeating tile seams.
  vec2 uv=p/tile+vec2(.5/64.);
  vec4 a=texture(oceanFFT,vec3(uv,i0*2.+cascade));
  vec4 b=texture(oceanFFT,vec3(uv,i1*2.+cascade));
  vec4 combined=mix(a,b,fract(phase));
  return vec4((combined.rg*2.-1.)*1.25,(combined.b*2.-1.)*1.6,combined.a);
 }
 float oceanShoreWave(float depth){
  return smoothstep(.015,.9,depth)*(1.+.28*(1.-smoothstep(.65,3.4,depth)));
 }
`;
export const OCEAN_VERTEX_GLSL=`
 vec3 origin=(modelMatrix*vec4(position,1.)).xyz;
 // Only the original 1.25-m grid near the island can support swell
 // displacement. Fade against the enormous low-poly far-ocean apron.
 float dense=(1.-smoothstep(80.,97.,abs(origin.x)))*(1.-smoothstep(65.,82.,abs(origin.z)));
 float wet=oceanShoreWave(color.r*4.);
 vec4 coarse=oceanFrame(origin.xz,37.,0.);
 transformed.y+=coarse.b*wet*dense*.88*oceanWaveStrength;
 coastWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;
export const OCEAN_FRAGMENT_HELPERS=`
 uniform sampler2D oceanCoastMap;
 uniform vec3 oceanShallow,oceanDeep,oceanFoam,oceanGlitter,oceanSun;
 uniform float oceanStrength;
 float oceanHash(vec2 p){vec3 h=fract(vec3(p.xyx)*.1031);h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
 float oceanNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(oceanHash(i),oceanHash(i+vec2(1.,0.)),f.x),mix(oceanHash(i+vec2(0.,1.)),oceanHash(i+1.),f.x),f.y);}
`;
export const OCEAN_COLOR_GLSL=`
 vec2 oceanUV=(coastWorld.xz+vec2(100.,85.))/vec2(200.,170.);
 float inCoast=step(0.,oceanUV.x)*step(oceanUV.x,1.)*step(0.,oceanUV.y)*step(oceanUV.y,1.);
 vec4 bedTex=texture2D(oceanCoastMap,clamp(oceanUV,0.,1.));
 float seaDepth=oceanReady>.5?mix(8.,bedTex.r*8.,inCoast):max(.03,vColor.r*4.);
 float shoreDistance=oceanReady>.5?mix(16.,(bedTex.g-.5)*32.,inCoast):vColor.r*13.;
 vec2 shoreNormal=normalize(bedTex.ba*2.-1.+vec2(.00001));
 vec4 coarseWave=oceanFrame(coastWorld.xz,37.,0.);
 vec4 ripples=oceanFrame(coastWorld.xz,7.9,1.);
 float wavePixel=length(fwidth(coastWorld.xz));
 float coarseFade=1.-smoothstep(1.7,5.,wavePixel),fineFade=1.-smoothstep(.25,.85,wavePixel);
 vec2 seaSlope=(coarseWave.xy*coarseFade+ripples.xy*fineFade)*oceanShoreWave(seaDepth)*oceanWaveStrength;
 vec3 eye=normalize(cameraPosition-coastWorld);
 float grazing=max(.30,eye.y);
 // Beer-Lambert style attenuation in linear RGB; the shallow bottom remains
 // visible through the original transparent water, never a fake reef ellipse.
 vec3 transmission=exp(-seaDepth*vec3(1.08,.72,.51)/grazing);
 vec3 sea=mix(oceanDeep,oceanShallow,transmission);
 // Light is absorbed on troughs while elevated breaking crests show
 // green-blue body scattering. Directional slope shading keeps large,
 // coherent wave faces readable even from the high follow camera.
 float waveFace=clamp(1.+dot(seaSlope,vec2(.74,.67))*.68,.68,1.32);
 float crest=smoothstep(.12,.88,coarseWave.b);
 sea*=waveFace*(.88+.12*smoothstep(-.85,.55,coarseWave.b));
 sea=mix(sea,oceanShallow*.66,crest*.10*coarseFade);
 float breaker=0.;
 float shore=1.-smoothstep(4.8,8.2,shoreDistance);
 float surfDepth=(1.-smoothstep(.8,2.8,seaDepth))*smoothstep(-.12,.35,shoreDistance);
 // Travel towards shore, not fixed airbrushed rings. Actual depth and
 // compressed crests break on flagged wet cells; wind turns the surf.
 float warp=oceanNoise(coastWorld.xz*.48)*2.4+coarseWave.b*.48;
 float surge=sin(shoreDistance*1.78+natureTime*1.82+warp);
 breaker=shore*surfDepth*smoothstep(.43,.92,surge)*(.78+.22*dot(shoreNormal,vec2(-.74,-.67)));
 float wash=smoothstep(-.16,.27,shoreDistance)*(1.-smoothstep(.47,1.1,shoreDistance));
 float lace=clamp(.30+.55*oceanNoise(coastWorld.xz*2.7+vec2(natureTime*.16,-natureTime*.10))+.36*oceanNoise(coastWorld.xz*6.2),0.,1.);
 lace=mix(lace,.68,smoothstep(.3,1.2,wavePixel));
 float windGust=.24+.76*smoothstep(.17,.78,oceanNoise(coastWorld.xz*.065+vec2(natureTime*.035,-natureTime*.018)));
 float cap=max(smoothstep(.06,.64,coarseWave.a)*coarseFade,smoothstep(.20,.85,ripples.a)*fineFade*.25)*smoothstep(.25,1.1,seaDepth);
 cap*=mix(.18,1.,crest)*windGust;
 float seaFoam=clamp(max(cap*.90, max(breaker*.85,wash*.72))*lace,0.,.96);
 diffuseColor.rgb=mix(sea,oceanFoam,seaFoam);
 diffuseColor.a=mix(.37,.985,smoothstep(.025,2.7,seaDepth));diffuseColor.a=max(diffuseColor.a,seaFoam*.95);
`;
export const OCEAN_NORMAL_GLSL=`
 vec3 physicalNormal=normalize(vec3(-seaSlope.x,1.,-seaSlope.y));
 // Normal detail uses the very same evaluated frame as displacement.
 normal=normalize((viewMatrix*vec4(physicalNormal,0.)).xyz);
 float spec=max(0.,dot(reflect(-oceanSun,physicalNormal),eye));
 float glitter=pow(spec,92.)*(.25+.55*(1.-seaFoam))+pow(spec,13.)*.015;
 totalEmissiveRadiance+=oceanGlitter*oceanStrength*glitter*(1.-seaFoam)*(.72+.28*coarseFade);
`;
export function createOceanMaterial(time){
 const data=bakedTextures();void preloadOceanData();
 const uniforms={natureTime:time,oceanFFT:{value:data.fft},oceanCoastMap:{value:data.coast},oceanReady:data.ready,
  oceanShallow:{value:new T.Color()},oceanDeep:{value:new T.Color()},oceanFoam:{value:new T.Color()},oceanGlitter:{value:new T.Color()},
  oceanStrength:{value:1},oceanWaveStrength:{value:1},oceanSun:{value:new T.Vector3(-80,46,39).normalize()}};
 const m=new T.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.19,metalness:0,ior:1.333,clearcoat:0,envMapIntensity:1.10,specularIntensity:1,transparent:true,depthWrite:false,side:T.FrontSide});
 m.name='Bloodshot spectral coastal ocean';
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,uniforms);
  s.vertexShader='varying vec3 coastWorld;\n'+OCEAN_COMMON_GLSL+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+OCEAN_VERTEX_GLSL);
  s.fragmentShader='varying vec3 coastWorld;\n'+OCEAN_COMMON_GLSL+OCEAN_FRAGMENT_HELPERS+s.fragmentShader
   .replace('#include <color_fragment>',OCEAN_COLOR_GLSL)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.62,seaFoam);')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+OCEAN_NORMAL_GLSL);
 };
 m.customProgramCacheKey=()=>'bloodshot-coastal-fft-v1';
 m.userData.setWeather=w=>{const look=OCEAN_LOOKS[w]||OCEAN_LOOKS.sun;uniforms.oceanShallow.value.setHex(look.shallows);uniforms.oceanDeep.value.setHex(look.deep);uniforms.oceanFoam.value.setHex(look.foam);uniforms.oceanGlitter.value.setHex(look.glitter);uniforms.oceanStrength.value=look.strength;uniforms.oceanWaveStrength.value=look.waves;m.roughness=look.roughness;};
 m.userData.setWeather('sun');
 return m;
}

// Generated courses share the existing spectral wave atlas, but every route
// has its own terrain-derived bathymetry and signed shoreline distance. This
// is a small one-time CPU bake (no per-frame field update).
export function bakeCircuitBathymetry(heightAt,waterY,bounds,{size=192}={}){
 const {cx,cz,rx,rz}=bounds,min=new T.Vector2(cx-rx-45,cz-rz-45),extent=new T.Vector2(rx*2+90,rz*2+90);
 const dx=extent.x/(size-1),dz=extent.y/(size-1),diagonal=Math.hypot(dx,dz),n=size*size;
 const depth=new Float32Array(n),distance=new Float32Array(n);distance.fill(16);
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){const i=z*size+x;depth[i]=waterY-heightAt(min.x+x*dx,min.y+z*dz);}
 function seed(i,j,step){if(depth[i]*depth[j]<=0&&depth[i]!==depth[j])distance[i]=Math.min(distance[i],step*Math.abs(depth[i])/Math.abs(depth[i]-depth[j]));}
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){const i=z*size+x;if(x>0)seed(i,i-1,dx);if(x<size-1)seed(i,i+1,dx);if(z>0)seed(i,i-size,dz);if(z<size-1)seed(i,i+size,dz);}
 const relax=(i,j,d)=>{distance[i]=Math.min(distance[i],distance[j]+d);};
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){const i=z*size+x;if(x>0)relax(i,i-1,dx);if(z>0){relax(i,i-size,dz);if(x>0)relax(i,i-size-1,diagonal);if(x<size-1)relax(i,i-size+1,diagonal);}}
 for(let z=size-1;z>=0;z--)for(let x=size-1;x>=0;x--){const i=z*size+x;if(x<size-1)relax(i,i+1,dx);if(z<size-1){relax(i,i+size,dz);if(x>0)relax(i,i+size-1,diagonal);if(x<size-1)relax(i,i+size+1,diagonal);}}
 for(let i=0;i<n;i++)distance[i]*=depth[i]>=0?1:-1;
 const packed=new Uint8Array(n*4),unit=v=>T.MathUtils.clamp(v,0,1);
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const i=z*size+x,gx=(distance[z*size+Math.min(size-1,x+1)]-distance[z*size+Math.max(0,x-1)])/dx,gz=(distance[Math.min(size-1,z+1)*size+x]-distance[Math.max(0,z-1)*size+x])/dz,l=Math.hypot(gx,gz)||1;
  packed[4*i]=Math.round(unit(depth[i]/8)*255);packed[4*i+1]=Math.round(unit(distance[i]/32+.5)*255);
  packed[4*i+2]=Math.round(unit(gx/l*.5+.5)*255);packed[4*i+3]=Math.round(unit(gz/l*.5+.5)*255);
 }
 const texture=new T.DataTexture(packed,size,size,T.RGBAFormat,T.UnsignedByteType);texture.minFilter=texture.magFilter=T.LinearFilter;texture.generateMipmaps=false;texture.colorSpace=T.NoColorSpace;texture.needsUpdate=true;
 return {texture,min,extent,size,depth,distance};
}
const CIRCUIT_WATER=Object.freeze({
 island:{ocean:1,amplitude:.44,shallows:0x39c8ba,deep:0x085078},
 docks:{ocean:1,amplitude:.30,shallows:0x459fa7,deep:0x103c59},
 rainforest:{ocean:0,amplitude:.075,shallows:0x48ad94,deep:0x154f56},
 zen:{ocean:0,amplitude:.043,shallows:0x6cbfb4,deep:0x205b67},
 autumn:{ocean:0,amplitude:.055,shallows:0x58ad9b,deep:0x265762}
});
const CIRCUIT_BED_GLSL=`
 uniform sampler2D dmCircuitBed;
 uniform vec2 dmCircuitBedMin,dmCircuitBedSize,dmWaterCenter,dmWaterHalf;
 uniform float dmCircuitBedResolution,dmWaterMarine,dmWaterAmplitude;
 vec4 dmCircuitWaterBed(vec2 p){
  vec2 uv=(p-dmCircuitBedMin)/dmCircuitBedSize;
  float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  vec2 aligned=clamp(uv,0.,1.)*(1.-1./dmCircuitBedResolution)+.5/dmCircuitBedResolution;
  return mix(vec4(1.,1.,.5,.5),texture2D(dmCircuitBed,aligned),inside);
 }
`;
export const CIRCUIT_WATER_VERTEX_GLSL=`
 vec3 dmOrigin=(modelMatrix*vec4(position,1.)).xyz;
 vec4 dmBedVertex=dmCircuitWaterBed(dmOrigin.xz);
 float dmSeaDepth=dmBedVertex.r*8.;
 vec2 dmEdge=abs(dmOrigin.xz-dmWaterCenter)/dmWaterHalf;
 // Both source mesh and distant annulus have identical edges: geometry
 // displacement is exactly zero before the apron or a dry shore begins.
 float dmDense=(1.-smoothstep(.72,.96,max(dmEdge.x,dmEdge.y)));
 float dmWaveSafe=dmDense*smoothstep(.20,1.18,dmSeaDepth)*color.r;
 if(dmWaveSafe>.001){
  vec4 dmCoarseVertex=oceanFrame(dmOrigin.xz,37.,0.);
  transformed.y+=clamp(dmCoarseVertex.b*dmWaterAmplitude*oceanWaveStrength,-dmSeaDepth*.4,dmSeaDepth*.4)*dmWaveSafe;
 }
 coastWorld=(modelMatrix*vec4(transformed,1.)).xyz;
`;
export const CIRCUIT_WATER_COLOR_GLSL=`
 vec4 dmBed=dmCircuitWaterBed(coastWorld.xz);
 float seaDepth=dmBed.r*8.,shoreDistance=(dmBed.g-.5)*32.;
 vec2 dmShoreNormal=normalize(dmBed.ba*2.-1.+vec2(.0001));
 float wavePixel=length(fwidth(coastWorld.xz));
 float coarseFade=1.-smoothstep(1.7,5.,wavePixel),fineFade=1.-smoothstep(.22,.85,wavePixel);
 vec4 coarseWave=vec4(0.),ripples=vec4(0.);
 if(coarseFade>.001)coarseWave=oceanFrame(coastWorld.xz,37.,0.);
 if(fineFade>.001)ripples=oceanFrame(coastWorld.xz,7.9,1.);
 float dmWavePower=mix(.26,.76,dmWaterMarine)*oceanWaveStrength;
 vec2 seaSlope=(coarseWave.xy*coarseFade*.76+ripples.xy*fineFade*.88)*dmWavePower*oceanShoreWave(seaDepth);
 vec3 eye=normalize(cameraPosition-coastWorld);
 float grazing=max(.30,eye.y);
 vec3 transmission=exp(-seaDepth*vec3(.94,.68,.50)/grazing);
 vec3 sea=mix(oceanDeep,oceanShallow,transmission);
 float waveFace=clamp(1.+dot(seaSlope,vec2(.74,.67))*.56,.72,1.28);
 float crest=smoothstep(.15,.90,coarseWave.b);
 sea*=waveFace*(.94+.06*smoothstep(-.85,.55,coarseWave.b));
 // Approximate refracted shallow-bed caustic highlights using the same
 // animated wave phase. No reflection render or projected-light pass.
 vec2 dmCausticUV=coastWorld.xz*.92+ripples.xy*.72;
 float dmCa=abs(sin(dmCausticUV.x*2.1+dmCausticUV.y*1.46+natureTime*.68)+sin(dmCausticUV.y*2.8-dmCausticUV.x*.80-natureTime*.49));
 float dmCb=abs(sin(dmCausticUV.x*3.2-dmCausticUV.y*1.1-natureTime*.58)+sin(dmCausticUV.y*2.35+dmCausticUV.x*.86+natureTime*.75));
 float dmCaustic=(1.-smoothstep(.06,.40,min(dmCa,dmCb)))*fineFade*(1.-smoothstep(.65,2.7,seaDepth))*smoothstep(.04,.20,seaDepth)*oceanStrength;
 sea+=oceanShallow*dmCaustic*.21;
 float dmShoreWet=smoothstep(-.12,.18,shoreDistance);
 float dmWash=dmShoreWet*(1.-smoothstep(.22,1.04,shoreDistance));
 float dmWarp=oceanNoise(coastWorld.xz*.46)*2.65+coarseWave.b*.46;
 float dmSurge=sin(shoreDistance*1.76+natureTime*mix(.68,1.74,dmWaterMarine)+dmWarp);
 float dmBreaker=(1.-smoothstep(3.8,6.8,shoreDistance))*(1.-smoothstep(.65,2.25,seaDepth))*dmShoreWet*smoothstep(.43,.93,dmSurge);
 dmBreaker*=.80+.20*dot(dmShoreNormal,vec2(-.74,-.67));
 float dmLace=clamp(.18+.68*oceanNoise(coastWorld.xz*2.55+vec2(natureTime*.13,-natureTime*.09))+.28*oceanNoise(coastWorld.xz*6.1),0.,1.);
 dmLace=mix(dmLace,.67,smoothstep(.28,1.15,wavePixel));
 float dmCap=dmWaterMarine*smoothstep(.12,.68,coarseWave.a)*coarseFade*smoothstep(.3,1.3,seaDepth)*mix(.22,1.,crest);
 float seaFoam=clamp(max(dmCap*.80,max(dmBreaker*mix(.17,.85,dmWaterMarine),dmWash*mix(.30,.77,dmWaterMarine)))*dmLace,0.,.95);
 diffuseColor.rgb=mix(sea,oceanFoam,seaFoam);
 diffuseColor.a=max(mix(.38,.99,smoothstep(.015,2.45,seaDepth)),seaFoam*.96);
`;
export function createCircuitWaterMaterial(time,bathy,{biome,center,halfExtent}){
 const data=bakedTextures();void preloadOceanData();const p=CIRCUIT_WATER[biome]||CIRCUIT_WATER.island;
 const uniforms={natureTime:time,oceanFFT:{value:data.fft},oceanReady:data.ready,
  dmCircuitBed:{value:bathy.texture},dmCircuitBedMin:{value:bathy.min},dmCircuitBedSize:{value:bathy.extent},dmCircuitBedResolution:{value:bathy.size},
  dmWaterCenter:{value:center},dmWaterHalf:{value:halfExtent},dmWaterMarine:{value:p.ocean},dmWaterAmplitude:{value:p.amplitude},
  oceanShallow:{value:new T.Color()},oceanDeep:{value:new T.Color()},oceanFoam:{value:new T.Color()},oceanGlitter:{value:new T.Color()},
  oceanStrength:{value:1},oceanWaveStrength:{value:1},oceanSun:{value:new T.Vector3(-80,46,39).normalize()}};
 const m=new T.MeshPhysicalMaterial({name:'Circuit spectral water / dynamic shoreline',color:0xffffff,vertexColors:true,roughness:.19,metalness:0,ior:1.333,clearcoat:0,envMapIntensity:1.10,specularIntensity:1,transparent:true,depthWrite:false,side:T.FrontSide});
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,uniforms);
  s.vertexShader='varying vec3 coastWorld;\n'+OCEAN_COMMON_GLSL+CIRCUIT_BED_GLSL+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+CIRCUIT_WATER_VERTEX_GLSL);
  s.fragmentShader='varying vec3 coastWorld;\n'+OCEAN_COMMON_GLSL+CIRCUIT_BED_GLSL+OCEAN_FRAGMENT_HELPERS+s.fragmentShader
   .replace('#include <color_fragment>',CIRCUIT_WATER_COLOR_GLSL)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.62,seaFoam);')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+OCEAN_NORMAL_GLSL);
 };
 m.customProgramCacheKey=()=>'dm-circuit-spectral-water-v37';
 m.userData.setWeather=w=>{const look=OCEAN_LOOKS[w]||OCEAN_LOOKS.sun;
  uniforms.oceanShallow.value.setHex(p.shallows);uniforms.oceanDeep.value.setHex(p.deep);
  if(w!=='sun'){const amount=w==='night'?.88:w==='rain'?.54:.48;uniforms.oceanShallow.value.lerp(new T.Color(look.shallows),amount);uniforms.oceanDeep.value.lerp(new T.Color(look.deep),amount);}
  uniforms.oceanFoam.value.setHex(look.foam);uniforms.oceanGlitter.value.setHex(look.glitter);uniforms.oceanStrength.value=look.strength*(w==='night'?.52:1);uniforms.oceanWaveStrength.value=look.waves;m.roughness=look.roughness+(p.ocean?0:.025);
 };
 m.userData.setWeather('sun');return m;
}

// Release-baked local water atlas and safe mesh displacement coefficients.
// One selected built-in circuit asset is fetched, never all five in the bundle.
const builtInWet=new Set(['rainforest','docks','zen','autumn','island']);
const WATER_BAKE_MAGIC=0x574d4442; // BDMW little-endian
const WATER_BAKE_VERSION=1;
export function circuitWaterBakePath(spec){
 return builtInWet.has(spec?.id)&&spec.id===spec.biome?'./assets/runtime/circuit-water-v37/'+spec.id+'.bin':null;
}
// Two independent 32-bit accumulators across exact binary representations. The
// key includes actual generated terrain positions, not merely the circuit ID;
// a modified built-in route or terrain algorithm cannot reuse a stale field.
function waterFingerprintParts(parts){
 let a=2166136261,b=0x9e3779b9;
 for(const bytes of parts)for(const x of bytes){a=Math.imul(a^x,16777619);b=Math.imul(b^x,2246822519);}
 return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
export function circuitWaterIdentity(track,terrain,bounds,waterY){
 const values=[track.width,track.n,track.length,bounds.cx,bounds.cz,bounds.rx,bounds.rz,waterY];
 for(const p of track.samples)values.push(p.x,p.y,p.z,p.bank,p.nx,p.nz);
 const bytes=new Uint8Array(values.length*8),dv=new DataView(bytes.buffer);values.forEach((x,i)=>dv.setFloat64(i*8,x,true));
 const a=terrain.geometry.attributes.position.array;
 return waterFingerprintParts([bytes,new Uint8Array(a.buffer,a.byteOffset,a.byteLength)]);
}
export function serializeCircuitWaterBake(meta,atlas,masks){
 const m=masks.m,d=masks.d,atlasLength=192*192*4;
 if(atlas.length!==atlasLength||m.values.length!==(m.segments+1)**2||d.values.length!==(d.segments+1)**2)throw Error('Invalid water bake dimensions');
 const payload=new Uint8Array(atlasLength+4*(m.values.length+d.values.length)),view=new DataView(payload.buffer);
 payload.set(atlas);let at=atlasLength;for(const mask of [m,d])for(const value of mask.values){view.setFloat32(at,value,true);at+=4;}
 const header={version:WATER_BAKE_VERSION,id:meta.id,biome:meta.biome,identity:meta.identity,waterY:meta.waterY,bounds:[...meta.bounds],
  size:192,width:meta.width,depth:meta.depth,segments:{m:m.segments,d:d.segments},checksum:waterFingerprintParts([payload])};
 const json=new TextEncoder().encode(JSON.stringify(header)),out=new Uint8Array(8+json.length+payload.length),prefix=new DataView(out.buffer);
 prefix.setUint32(0,WATER_BAKE_MAGIC,true);prefix.setUint32(4,json.length,true);out.set(json,8);out.set(payload,8+json.length);return out;
}
export function decodeCircuitWaterBake(bytes,spec){
 try{
  const raw=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),prefix=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
  if(raw.length<8||raw.length>400000||prefix.getUint32(0,true)!==WATER_BAKE_MAGIC)return null;
  const headerLen=prefix.getUint32(4,true);if(headerLen<72||headerLen>2048||8+headerLen>=raw.length)return null;
  const h=JSON.parse(new TextDecoder().decode(raw.subarray(8,8+headerLen))),m=h.segments?.m,d=h.segments?.d;
  const expected=spec?.biome==='island'||spec?.biome==='docks'?[88,112]:[48,64];
  if(h.version!==WATER_BAKE_VERSION||h.id!==spec?.id||h.biome!==spec?.biome||h.size!==192||m!==expected[0]||d!==expected[1]||!Array.isArray(h.bounds)||h.bounds.length!==4||!h.bounds.every(Number.isFinite)||h.bounds[2]<=0||h.bounds[3]<=0||!Number.isFinite(h.width)||!Number.isFinite(h.depth)||h.width<=0||h.depth<=0||!Number.isFinite(h.waterY)||typeof h.identity!=='string'||!/^[a-f0-9]{16}$/.test(h.identity))return null;
  const payload=raw.subarray(8+headerLen),len=192*192*4,mCount=(m+1)**2,dCount=(d+1)**2;
  if(payload.length!==len+4*(mCount+dCount)||h.checksum!==waterFingerprintParts([payload]))return null;
  const atlas=new Uint8Array(payload.subarray(0,len)),view=new DataView(payload.buffer,payload.byteOffset,payload.byteLength);
  let at=len;const masks={};for(const [k,n] of [['m',mCount],['d',dCount]]){const v=new Float32Array(n);for(let i=0;i<n;i++){v[i]=view.getFloat32(at,true);at+=4;if(!Number.isFinite(v[i])||v[i]<0||v[i]>1)return null;}masks[k]=v;}
  return {header:h,atlas,masks};
 }catch{return null;}
}
export async function preloadCircuitWater(spec,{fetcher=globalThis.fetch,timeoutMs=3000}={}){
 const path=circuitWaterBakePath(spec);if(!path||typeof fetcher!=='function')return null;
 const controller=new AbortController();let timer;
 try{
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null);},timeoutMs);});
  return await Promise.race([(async()=>{const r=await fetcher(assetURL(path),{signal:controller.signal});if(!r.ok)return null;return decodeCircuitWaterBake(await r.arrayBuffer(),spec);})(),timeout]);
 }catch{return null;}finally{clearTimeout(timer);}
}
export function selectCircuitWaterBake(data,track,terrain,bounds,waterY,mobile,width,depth,segments){
 if(!data)return null;const h=data.header,profile=mobile?'m':'d';
 if(!Array.isArray(h?.bounds)||h.bounds.length!==4||data.atlas?.length!==192*192*4||h.id!==track.id||h.waterY!==waterY||h.width!==width||h.depth!==depth||h.segments?.[profile]!==segments||data.masks?.[profile]?.length!==(segments+1)**2||h.bounds.some((v,i)=>v!==[bounds.cx,bounds.cz,bounds.rx,bounds.rz][i])||h.identity!==circuitWaterIdentity(track,terrain,bounds,waterY))return null;
 const atlas=data.atlas,texture=new T.DataTexture(atlas,192,192,T.RGBAFormat,T.UnsignedByteType);texture.minFilter=texture.magFilter=T.LinearFilter;texture.generateMipmaps=false;texture.colorSpace=T.NoColorSpace;texture.needsUpdate=true;
 return {bathy:{texture,min:new T.Vector2(bounds.cx-bounds.rx-45,bounds.cz-bounds.rz-45),extent:new T.Vector2(bounds.rx*2+90,bounds.rz*2+90),size:192},mask:data.masks[profile]};
}
