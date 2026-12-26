import * as T from 'three';
import {projectHeroRoute} from './hero-route.js';
export const surfaceWeather={value:0};
export async function loadRoadProbe(){
 try{const p=await fetch('./assets/pbr/corner-probe/probe.json').then(r=>r.json());const t=await new T.CubeTextureLoader().loadAsync(Array.from({length:6},(_,i)=>'./assets/pbr/corner-probe/probe-'+i+'.png'));t.colorSpace=T.LinearSRGBColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;return {texture:t,position:new T.Vector3(...p.position)};}catch(e){console.warn('Corner reflection probe unavailable',e);return null;}
}
export function tuneRoadSurface(mesh,track,probe=null){
 const geometry=mesh.geometry,p=geometry.attributes.position,data=new Float32Array(p.count*3);
 mesh.updateMatrixWorld(true);const world=new T.Vector3();
 for(let i=0;i<p.count;i++){
  world.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
  const r=projectHeroRoute(track,world.x,world.z,{altitude:world.y});
  const a=track.samples[(r.index+track.n-5)%track.n],b=track.samples[(r.index+5)%track.n];
  const turn=(a.nx*b.nz-a.nz*b.nx);
  data.set([r.lateral,r.progress/track.n*track.length,turn],i*3);
 }
 geometry.setAttribute('raceSurface',new T.BufferAttribute(data,3));
 const m=mesh.material;m.color.setScalar(1.38);m.roughness=.77;m.envMapIntensity=.75;
 m.onBeforeCompile=s=>{
  s.uniforms.surfaceWeather=surfaceWeather;if(probe){s.uniforms.cornerProbe={value:probe.texture};s.uniforms.cornerProbeCenter={value:probe.position};}s.vertexShader='attribute vec3 raceSurface; varying vec3 roadSurface; varying vec3 roadWorld;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 roadSurface=raceSurface;roadWorld=(modelMatrix*vec4(position,1.0)).xyz;`);
  s.fragmentShader='uniform float surfaceWeather; varying vec3 roadSurface; varying vec3 roadWorld;\n'+(probe?'uniform samplerCube cornerProbe; uniform vec3 cornerProbeCenter;\n':'')+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float curve=roadSurface.z,lat=roadSurface.x;
 float line=clamp(curve*5.0,-1.8,1.8);float dist=lat-line;
 float rubber=exp(-dist*dist*.42)*(.36+.64*min(1.0,abs(curve)*3.8));
 float subtleTracks=exp(-pow((abs(dist)-.78)*2.0,2.0))*.11;
 float macro=sin(roadWorld.x*.81+cos(roadWorld.z*.71))*sin(roadWorld.z*.59+sin(roadWorld.x*.41));
 float wetShape=sin(roadWorld.x*.43+sin(roadWorld.z*.61)*1.8)+sin(roadWorld.z*.36+cos(roadWorld.x*.71)*1.3)+.32*macro;
 float puddle=smoothstep(1.00,1.19,wetShape)*smoothstep(.15,2.0,abs(lat))*surfaceWeather;
 float wetFilm=surfaceWeather*(.35+.23*macro);
 diffuseColor.rgb*=1.0-(rubber*.22+subtleTracks)*(1.0-.7*step(1.5,surfaceWeather));
 diffuseColor.rgb*=1.0-.28*min(1.0,wetFilm)-.37*min(1.0,puddle);
 diffuseColor.rgb*=1.0+macro*.055;
 `);
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 roughnessFactor=clamp(mix(roughnessFactor,.36,clamp(wetFilm,0.0,1.0)),.10,1.0);
 roughnessFactor=mix(roughnessFactor,.07,clamp(puddle,0.0,1.0));`);
  if(probe)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
 float probeRegion=1.0-smoothstep(12.0,35.0,length(roadWorld-cornerProbeCenter));
 vec3 reflDir=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 vec3 localReflection=textureCube(cornerProbe,reflDir).rgb;localReflection=mix(localReflection,vec3(dot(localReflection,vec3(.2126,.7152,.0722))),.17);
 float fresnel=.15+.35*pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0);
 outgoingLight=mix(outgoingLight,localReflection,clamp(puddle*probeRegion*fresnel,0.0,.5));
 #include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=> 'actual-racing-line-puddles-v2-'+Boolean(probe);m.needsUpdate=true;
}
