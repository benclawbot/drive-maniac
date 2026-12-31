import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {tuneCarFinish} from '../src/car-finish.js';
import {LIVERY_PRESETS,DEFAULT_GARAGE_CONFIG,GARAGE_CONFIG_KEY,normalizeGarageConfig,garagePresetConfig,loadGarageConfig,saveGarageConfig,liveryPattern,liveryColorAt,drawLiverySwatch,createGarageLiveryController} from '../src/garage-livery.js';
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};
test('10 original colourful presets use visually distinct 3-colour patterns, not simple recolours',()=>{
 assert.equal(LIVERY_PRESETS.length,10);assert.equal(new Set(LIVERY_PRESETS.map(p=>p.name)).size,10);
 const signatures=new Set();
 for(const p of LIVERY_PRESETS){
  const c=garagePresetConfig(p.id),hist=[0,0,0],sign=[];
  for(let x=0;x<45;x++)for(let z=0;z<45;z++){
   const [a,b]=liveryPattern(c,{x:(x+.5)/45,y:.85,z:(z+.5)/45});assert.ok(a>=0&&a<=1&&b>=0&&b<=1);
   hist[0]+=(1-a)*(1-b);hist[1]+=a*(1-b);hist[2]+=b;
   sign.push(Math.round(a*4),Math.round(b*4));
  }
  assert.ok(hist.every(n=>n>45*45*.045),p.id+': each colour must be recognizable '+hist);
  signatures.add(sign.join(','));
 }
 assert.equal(signatures.size,10);
});
test('garage settings persist and validate invalid, disabled, and original configurations',()=>{
 const storage=memory();assert.deepEqual(loadGarageConfig(storage),DEFAULT_GARAGE_CONFIG);
 const c={...garagePresetConfig('memphis'),model:'subaru',base:'#12ABEF',raceNumber:83};
 assert.deepEqual(saveGarageConfig(storage,c),c);assert.deepEqual(loadGarageConfig(storage),c);
 assert.equal(JSON.parse(storage.getItem(GARAGE_CONFIG_KEY)).preset,'memphis');
 assert.equal(garagePresetConfig('ocean',c).raceNumber,83);assert.equal(garagePresetConfig('ocean',c).model,'subaru');assert.equal(normalizeGarageConfig({model:'injected'}).model,'gt3');
 assert.equal(garagePresetConfig('ocean',{raceNumber:null}).raceNumber,null);
 assert.equal(normalizeGarageConfig({preset:'wrong',base:'<script>',raceNumber:500}).preset,'original');
 assert.equal(normalizeGarageConfig({preset:'wrong',base:'<script>',raceNumber:500}).base,DEFAULT_GARAGE_CONFIG.base);
 assert.equal(normalizeGarageConfig({raceNumber:-10}).raceNumber,0);
 assert.equal(normalizeGarageConfig({raceNumber:500}).raceNumber,99);
 const blocked={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.deepEqual(loadGarageConfig(blocked),DEFAULT_GARAGE_CONFIG);assert.deepEqual(saveGarageConfig(blocked,c),c);
});
test('CPU preview paints real same-pattern pixels and validates user-editable palette',()=>{
 const c={...garagePresetConfig('pop-art'),base:'#102030',accent:'#DDEEFF',secondary:'#772211',raceNumber:null};
 const ctx={canvas:{width:80,height:40},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(img){this.image=img}};
 drawLiverySwatch(ctx,c);
 const pixel=(x,y)=>[...ctx.image.data.slice((y*80+x)*4,(y*80+x)*4+4)];
 for(const [x,y] of [[0,0],[12,7],[33,18],[67,36],[79,39]]){
  const [p,q]=liveryPattern(c,{x:(y+.5)/40,y:.9,z:(x+.5)/80});
  assert.deepEqual(pixel(x,y),[...liveryColorAt(c,{x:(y+.5)/40,y:.9,z:(x+.5)/80}),255]);
  assert.ok(p>=0&&q>=0);
 }
 assert.ok(new Set(Array.from({length:80*40},(_,i)=>[...ctx.image.data.slice(i*4,i*4+3)].join(','))).size>6);
});
test('shader patch preserves diecast PBR weather/wear, uses whole-body normalized coordinates, is original-by-default',()=>{
 const geometry=new T.BoxGeometry(1,1,1),material=new T.MeshPhysicalMaterial({name:'clearcoated race livery'});
 assert.equal(tuneCarFinish(material),true);
 const c=createGarageLiveryController();
 const localToCar=new T.Matrix4().makeTranslation(1,2,3),bounds=new T.Box3(new T.Vector3(-2,0,-4),new T.Vector3(2,3,4));
 const binding=c.bindMaterial(material,{geometry,localToCar,bounds,capacity:10});
 assert.ok(geometry.getAttribute('dmGaragePlayer').isInstancedBufferAttribute);
 binding.setPlayerIndex(5);
 assert.deepEqual([...binding.attribute.array],[0,0,0,0,0,1,0,0,0,0]);const version=binding.attribute.version;
 binding.setPlayerIndex(5);assert.equal(binding.attribute.version,version);
 binding.setPlayerIndex(-1);assert.ok(binding.attribute.array.every(n=>n===0));
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <lights_physical_fragment>'};
 material.onBeforeCompile(shader,null);
 assert.equal(shader.uniforms.dmGaragePreset.value,0);
 assert.deepEqual(shader.uniforms.dmGarageMin.value.toArray(),[-2,0,-4]);
 assert.deepEqual(shader.uniforms.dmGarageExtent.value.toArray(),[4,3,8]);
 assert.deepEqual(shader.uniforms.dmGarageLocalToCar.value.elements,localToCar.elements);
 assert.ok(shader.fragmentShader.indexOf('if(dmGarageActive>.5')>shader.fragmentShader.indexOf('stripeColor,stripes'));
 assert.ok(shader.fragmentShader.indexOf('if(dmGarageActive>.5')<shader.fragmentShader.indexOf('// Small, irregular spray clusters'));
 assert.match(shader.fragmentShader,/bloodLacquer/);assert.match(shader.fragmentShader,/dmDirt/);assert.match(shader.fragmentShader,/roughnessFactor/);assert.match(shader.fragmentShader,/material.clearcoatRoughness/);
 assert.match(material.customProgramCacheKey(),/dm-diecast-livery-bloodshot-v1[-\w]*-garage-patterns-v51/);
 const old=material.version;
 c.setConfig(garagePresetConfig('rally',{raceNumber:57}));
 assert.equal(shader.uniforms.dmGaragePreset.value,9);assert.equal(shader.uniforms.dmGarageNumber.value,57);
 assert.equal(material.version,old,'Changing livery must not trigger shader recompilation');
 assert.equal(c.bindMaterial(material),binding,'Do not duplicate shader patches');
});
test('generic paint material supports original GLTF mesh without deactivating non-instanced garage preview',()=>{
 const material=new T.MeshStandardMaterial(),c=createGarageLiveryController(garagePresetConfig('space'));
 c.bindMaterial(material);
 const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
 material.onBeforeCompile(s,null);assert.match(s.vertexShader,/dmGarageActive=1\.;/);assert.match(s.vertexShader,/#ifdef USE_INSTANCING/);assert.equal(s.uniforms.dmGaragePreset.value,10);
 assert.match(s.fragmentShader,/dmGNumber/);assert.match(s.fragmentShader,/diffuseColor.rgb=dmGNumber/);
});
test('Subaru source UV tile mask preserves original optical/trim and atlas pixels outside proven blue region',()=>{
 const geometry=new T.BoxGeometry(),material=new T.MeshStandardMaterial();
 const c=createGarageLiveryController(garagePresetConfig('pop-art'));
 const box=[.00390625,.00390625,.25390625,.25390625];
 c.bindMaterial(material,{geometry,capacity:1,paintUVBounds:box});
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
 material.onBeforeCompile(shader);
 assert.deepEqual(shader.uniforms.dmGaragePaintUVBounds.value.toArray(),box);
 assert.match(shader.vertexShader,/dmGaragePaintUV=uv/);
 assert.match(shader.fragmentShader,/inPaint\?smoothstep\(.07,.18,tint.b-tint.r\)\*smoothstep\(.035,.13,tint.b-tint.g\):0\./);
 assert.match(shader.fragmentShader,/diffuseColor.rgb=mix\(diffuseColor.rgb,dmGNumber/);
 assert.match(material.customProgramCacheKey(),/protected-blue-atlas/);
});
test('atlas base coat texture mask is sampled from raw source UV and leaves untouched atlas texels intact',()=>{
 const geometry=new T.BoxGeometry(),material=new T.MeshStandardMaterial();
 const mask=new T.DataTexture(new Uint8Array([0,0,0,255,255,255,255,255]),2,1);
 const c=createGarageLiveryController(garagePresetConfig('space'));
 c.bindMaterial(material,{geometry,capacity:1,paintMask:mask});
 const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
 material.onBeforeCompile(shader);
 assert.equal(shader.uniforms.dmGaragePaintMask.value,mask);
 assert.match(shader.vertexShader,/dmGaragePaintUV=uv/);
 assert.match(shader.fragmentShader,/texture2D\(dmGaragePaintMask,uv\).r/);
 assert.match(shader.fragmentShader,/diffuseColor.rgb=mix\(diffuseColor.rgb,dmGNumber/);
 assert.match(material.customProgramCacheKey(),/mask-texture/);
});
test('protected mask loader keeps native atlas orientation, caps resolution and uploads R8 rather than RGBA',async()=>{
 const {loadGaragePaintMask}=await import('../src/garage-livery.js');
 let disposed=false,drawn=null;
 const source={image:{width:4096,height:1024},dispose(){disposed=true;}};
 const doc={createElement(){return {width:0,height:0,getContext(){return {drawImage(...args){drawn=args},getImageData(ox,oy,w,h){const data=new Uint8ClampedArray(w*h*4);data[4]=213;return {data}}}}}}};
 const mask=await loadGaragePaintMask('local-mask.png',{maxSize:128,loader:{loadAsync:async()=>source},doc});
 assert.equal(disposed,true);assert.equal(drawn.at(-2),128);assert.equal(drawn.at(-1),32);
 assert.equal(mask.image.width,128);assert.equal(mask.image.height,32);assert.equal(mask.image.data.length,128*32);assert.equal(mask.image.data[1],213);
 assert.equal(mask.format,T.RedFormat);assert.equal(mask.flipY,false);assert.equal(mask.wrapS,T.RepeatWrapping);assert.equal(mask.colorSpace,T.NoColorSpace);assert.equal(mask.generateMipmaps,true);
 mask.dispose();
});

test('all ten supplied source art files are byte-identical, with lightweight gallery thumbnails',async()=>{
 const {readFileSync}=await import('node:fs'),{createHash}=await import('node:crypto'),{liveryArtworkURL}=await import('../src/garage-livery.js');
 const manifest=JSON.parse(readFileSync('assets/runtime/garage/patterns/provenance.json'));
 assert.equal(Object.keys(manifest.originals).length,10);
 for(const p of LIVERY_PRESETS){
  const data=readFileSync(liveryArtworkURL(p.id)),thumb=readFileSync(liveryArtworkURL(p.id,true));
  assert.equal(createHash('sha256').update(data).digest('hex'),manifest.originals[p.file]);
  assert.equal(data.toString('ascii',8,12),'WEBP');assert.ok(thumb.length<data.length/3);
 }
 assert.equal(liveryArtworkURL('original'),null);
});
test('selected supplied artwork loads lazily, reuses decoded image, and uses one mipmapped sRGB sampler',async()=>{
 const {loadGarageArtwork}=await import('../src/garage-livery.js');let calls=0;
 const loader={loadAsync:async()=>{calls++;return {width:1600,height:1600}}};
 const c=garagePresetConfig('retro');assert.equal(await loadGarageArtwork(DEFAULT_GARAGE_CONFIG,{loader}),null);
 const a=await loadGarageArtwork(c,{loader}),b=await loadGarageArtwork(c,{loader});
 assert.equal(calls,1);assert.equal(a.image,b.image);assert.notEqual(a,b);assert.equal(a.colorSpace,T.SRGBColorSpace);assert.equal(a.minFilter,T.LinearMipmapLinearFilter);assert.equal(a.generateMipmaps,true);
 const ctrl=createGarageLiveryController(c),m=new T.MeshPhysicalMaterial();ctrl.bindMaterial(m);ctrl.setArtwork(a);
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>',uniforms:{}};m.onBeforeCompile(shader,null);
 assert.equal(shader.uniforms.dmGarageArtwork.value,a);assert.equal(shader.uniforms.dmGarageArtworkEnabled.value,1);assert.equal(shader.uniforms.dmGarageTintEnabled.value,0);
 assert.match(shader.fragmentShader,/if\(dmGarageArtworkEnabled>\.5\)dmGaragePaint=dmGArtPaint/);
 ctrl.setConfig({...c,base:'#112233'});assert.equal(shader.uniforms.dmGarageTintEnabled.value,1);ctrl.setArtwork(null);assert.equal(shader.uniforms.dmGarageArtworkEnabled.value,0);
 a.dispose();b.dispose();
});
test('previous saved car and race number migrate to the exact source artwork palette',()=>{
 const storage=memory();storage.setItem('drive-maniac-garage-v51',JSON.stringify({model:'bmw',preset:'space',base:'#291B70',raceNumber:83}));
 assert.deepEqual(loadGarageConfig(storage),garagePresetConfig('space',{model:'bmw',raceNumber:83}));
});
