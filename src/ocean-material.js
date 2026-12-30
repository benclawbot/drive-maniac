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
