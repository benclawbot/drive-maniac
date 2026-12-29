import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {OCEAN_BAKE,OCEAN_LOOKS,createOceanMaterial,OCEAN_VERTEX_GLSL,OCEAN_COLOR_GLSL,OCEAN_COMMON_GLSL,preloadOceanData} from '../src/ocean-material.js';
const asset=n=>fs.readFileSync(new URL('../assets/runtime/'+n,import.meta.url));
const {size,frames,cascades,heightRange,slopeRange}=OCEAN_BAKE;
const fft=asset('ocean-fft-v1.bin'),coast=asset('ocean-coast-v1.bin');
const frameBytes=size*size*4,cascadeOffset=(f,c)=>((f*cascades+c)*frameBytes);
test('actual offline FFT atlas dimensions, dynamic wave height, and nonclipped physically meaningful normals',()=>{
 assert.equal(fft.length,size*size*frames*cascades*4);
 assert.equal(coast.length,256*256*4);
 for(let c=0;c<2;c++){
  let heightSum=0,heightSq=0,slopeSq=0,n=0,min=99,max=-99,foam=0,clip=0;
  for(let f=0;f<frames;f++){
   const start=cascadeOffset(f,c);
   for(let i=start;i<start+frameBytes;i+=4){
    const sx=(fft[i]/255*2-1)*slopeRange,sz=(fft[i+1]/255*2-1)*slopeRange,h=(fft[i+2]/255*2-1)*heightRange;
    heightSum+=h;heightSq+=h*h;slopeSq+=sx*sx+sz*sz;min=Math.min(min,h);max=Math.max(max,h);n++;
    foam+=fft[i+3]>25;clip+=fft[i+2]===0||fft[i+2]===255;
   }
  }
  const hs=4*Math.sqrt(heightSq/n-(heightSum/n)**2);
  assert.ok(hs>(c===0?1.0:.15)&&hs<(c===0?1.4:.25));
  assert.ok(max-min>(c===0?1.9:.3));assert.ok(slopeSq/n>.012);
  assert.ok(foam/n>.001&&foam/n<.10,'sparse actual compression whitecaps');assert.equal(clip,0);
 }
});
test('the eight-second loop interpolates naturally across the last/first frame',()=>{
 const delta=(x,y,c)=>{let d=0;const a=cascadeOffset(x,c),b=cascadeOffset(y,c);for(let i=0;i<frameBytes;i++)d+=Math.abs(fft[a+i]-fft[b+i]);return d/frameBytes;};
 for(let c=0;c<2;c++){
  const changes=Array.from({length:frames-1},(_,i)=>delta(i,i+1,c));
  const boundary=delta(frames-1,0,c);
  assert.ok(boundary>0&&boundary<=Math.max(...changes)*1.20&&boundary>=Math.min(...changes)*.75);
  assert.ok(fft.subarray(cascadeOffset(0,c),cascadeOffset(0,c)+frameBytes).compare(fft.subarray(cascadeOffset(21,c),cascadeOffset(21,c)+frameBytes))!==0);
 }
});
test('shore map contains real dry island, shallow wet coast, deep water and valid outward SDF gradients',()=>{
 let dry=0,deep=0,shallow=0,gradient=0;
 for(let i=0;i<coast.length;i+=4){
  const d=coast[i]/255*8,s=(coast[i+1]/255-.5)*32;
  if(d===0&&s<-.20)dry++;
  if(d>7&&s>8)deep++;
  if(d>0&&d<2.7&&s>0&&s<6){shallow++;const nx=coast[i+2]/255*2-1,nz=coast[i+3]/255*2-1;gradient+=Math.abs(Math.hypot(nx,nz)-1)<.025;}
 }
 assert.ok(dry>8000&&deep>10000&&shallow>600);assert.ok(gradient/shallow>.99);
});
test('displacement leaves dry vertices and far apron stationary; large waves cannot reach actual road',()=>{
 const raw=asset('hero-ocean-depth.glb'),len=raw.readUInt32LE(12),j=JSON.parse(raw.subarray(20,20+len)),base=28+len;
 function get(name,i){const a=j.accessors[j.meshes[0].primitives[0].attributes[name]],v=j.bufferViews[a.bufferView],off=base+(v.byteOffset||0)+(a.byteOffset||0)+i*12;return [raw.readFloatLE(off),raw.readFloatLE(off+4),raw.readFloatLE(off+8)];}
 const n=j.accessors[j.meshes[0].primitives[0].attributes.POSITION].count;
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 function sample(x,z,f){
  const i=x/37*64,k=z/37*64,ix=Math.floor(i),iz=Math.floor(k),fx=i-ix,fz=k-iz,mod=v=>((v%64)+64)%64;
  const fetch=(a,b)=>fft[cascadeOffset(f,0)+(mod(b)*64+mod(a))*4+2]/255*2-1;
  return ((fetch(ix,iz)*(1-fx)+fetch(ix+1,iz)*fx)*(1-fz)+(fetch(ix,iz+1)*(1-fx)+fetch(ix+1,iz+1)*fx)*fz)*heightRange;
 }
 let dry=0,far=0,lo=99,hi=-99,count=0;
 for(let i=0;i<n;i++){
  const [x,y,z]=get('POSITION',i),[d]=get('COLOR_0',i),dense=(1-smooth(80,97,Math.abs(x)))*(1-smooth(65,82,Math.abs(z))),wet=smooth(.015,.9,d*4)*(1+.28*(1-smooth(.65,3.4,d*4)));
  if(d===0){assert.equal(wet,0);dry++;}
  if(Math.abs(x)>97||Math.abs(z)>82){assert.equal(dense,0);far++;}
  if(dense*wet<.01)continue;
  for(let f=0;f<64;f+=2){const h=sample(x,z,f)*dense*wet*.88*OCEAN_LOOKS.rain.waves;lo=Math.min(lo,y+h);hi=Math.max(hi,y+h);count++;}
 }
 const route=JSON.parse(fs.readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url)));
 assert.ok(dry>1000&&far>1000&&count>100000);
 assert.ok(hi-lo>1.45&&hi<Math.min(...route.road.map(p=>p[2]))-3,'large visible swell stays well below the preserved road');
 console.log('actual mesh moving-water vertical extent',lo.toFixed(3),hi.toFixed(3),'m samples',count);
});
test('Three shader patch shares array and coast data, uses real IOR/fixed draw material and keeps valid fallback',async()=>{
 const a=createOceanMaterial({value:0}),b=createOceanMaterial({value:1});
 function patch(mat){const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};mat.onBeforeCompile(s);return s;}
 const sa=patch(a),sb=patch(b);assert.equal(a.ior,1.333);assert.equal(a.depthWrite,false);assert.equal(a.transparent,true);
 assert.equal(sa.uniforms.oceanFFT.value,sb.uniforms.oceanFFT.value);assert.equal(sa.uniforms.oceanCoastMap.value,sb.uniforms.oceanCoastMap.value);
 assert.deepEqual([sa.uniforms.oceanFFT.value.image.width,sa.uniforms.oceanFFT.value.image.depth],[64,128]);assert.equal(sa.uniforms.oceanFFT.value.generateMipmaps,true);
 assert.match(sa.vertexShader,/transformed.y\+=coarse.b/);assert.match(sa.fragmentShader,/roughnessFactor=mix\(roughnessFactor,.62,seaFoam\)/);
 assert.match(OCEAN_COLOR_GLSL,/shoreDistance/);assert.match(OCEAN_COMMON_GLSL,/if\(oceanReady<.5\)return oceanAnalytic/);assert.match(OCEAN_VERTEX_GLSL,/dense/);
 a.userData.setWeather('rain');assert.equal(sa.uniforms.oceanWaveStrength.value,OCEAN_LOOKS.rain.waves);
 // Node's file URL is intentionally unsupported by fetch. The promise must
 // settle rather than reject, retaining usable analytic shaders.
 assert.equal(await preloadOceanData(),false);
});
