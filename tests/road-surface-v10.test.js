import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as T from 'three';
import {prepareHeroRoute} from '../src/hero-route.js';
import {setRoadCoordinates,tuneRoadSurface,surfaceWeather} from '../src/road-surface.js';
const asset=(path)=>fs.readFileSync(new URL('../'+path,import.meta.url));
const track=prepareHeroRoute(JSON.parse(asset('assets/hero/hero-route.json')));
function productionGeometry(){
 const f=asset('assets/runtime/hero-course-ao.glb'),jl=f.readUInt32LE(12),g=JSON.parse(f.toString('utf8',20,20+jl));
 const prim=g.meshes.flatMap(m=>m.primitives).find(m=>g.materials[m.material].name.includes('Scanned asphalt'));
 const ac=g.accessors[prim.attributes.POSITION],bv=g.bufferViews[ac.bufferView],k=28+jl+(bv.byteOffset||0)+(ac.byteOffset||0);
 const arr=new Float32Array(ac.count*3);for(let i=0;i<arr.length;i++)arr[i]=f.readFloatLE(k+i*4);
 return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(arr,3));
}
test('actual 5,000-vertex asphalt preserves independently authored upper and lower route branches, physical widths and cyclic station',()=>{
 const g=productionGeometry(),mesh=new T.Mesh(g,new T.MeshPhysicalMaterial());assert.equal(setRoadCoordinates(mesh,track),true);
 const a=g.attributes.raceSurface;
 for(let i=0;i<track.n;i++){assert.ok(Math.abs(a.getX(i*5+2))<.02);assert.ok(Math.abs(Math.abs(a.getX(i*5))-track.width/2)<.08);assert.ok(Math.abs(Math.abs(a.getX(i*5+4))-track.width/2)<.08);
  assert.ok(Math.abs(a.getY(i*5+2)-Math.cos(i*Math.PI*2/track.n))<1e-5);assert.ok(Math.abs(a.getZ(i*5+2)-Math.sin(i*Math.PI*2/track.n))<1e-5);}
 // First/last cross-sections have adjacent, not half-lap-apart positions.
 assert.ok(Math.hypot(a.getY(2)-a.getY(a.count-3),a.getZ(2)-a.getZ(a.count-3))<.007);
});
test('fallback projection resolves individual points at either height without distance-along-route guesses',()=>{
 const ix=[0,500,250,714],p=ix.flatMap(i=>{const s=track.samples[i];return [s.x,s.y+.037,s.z]});
 const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3));assert.equal(setRoadCoordinates(new T.Mesh(g),track),false);
 for(let i=0;i<ix.length;i++){const uv=g.attributes.raceSurface,t=ix[i]*2*Math.PI/track.n;
  assert.ok(Math.hypot(uv.getY(i)-Math.cos(t),uv.getZ(i)-Math.sin(t))<.025);}
});
test('asphalt shader keeps bridge hook anchors, PBR roughness and snow, uses one static field, and no synthetic sine puddles or screen-space reflections',()=>{
 const m=new T.MeshPhysicalMaterial(),g=productionGeometry(),mesh=new T.Mesh(g,m),probe={field:new T.Texture(),texture:new T.CubeTexture(),position:new T.Vector3()};
 tuneRoadSurface(mesh,track,probe);const s={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
 m.onBeforeCompile(s);assert.equal(s.uniforms.surfaceWeather,surfaceWeather);assert.equal(s.uniforms.roadField.value,probe.field);
 assert.equal(m.clearcoat,0);assert.equal(m.metalness,0);assert.equal(m.userData.authoredRoadCoordinates,true);
 assert.ok(s.vertexShader.includes('#include <begin_vertex>'));assert.ok(s.fragmentShader.includes('#include <opaque_fragment>'));
 assert.match(s.fragmentShader,/textureGrad\(roadField/);assert.match(s.fragmentShader,/rdCompaction/);assert.match(s.fragmentShader,/rdGeometricNormal/);
 assert.doesNotMatch(s.fragmentShader,/wetShape=sin|Math\.random|sampler2D\s+(tDepth|sceneColor)/);
});
test('original topology-locked field has mip-compatible dimensions, full four-channel payload and stays within a one-megabyte delivery budget',()=>{
 const f=asset('assets/pbr/road-field-v10.png');assert.equal(f.readUInt32BE(16),2048);assert.equal(f.readUInt32BE(20),256);assert.equal(f[24],8);assert.equal(f[25],6);assert.ok(f.length<1_048_576);
 const chunks=[];for(let p=8;p<f.length;){const l=f.readUInt32BE(p);if(f.toString('ascii',p+4,p+8)==='IDAT')chunks.push(f.subarray(p+8,p+8+l));p+=12+l;}
 assert.equal(zlib.inflateSync(Buffer.concat(chunks)).length,256*(1+4*2048));
});
test('two-column raised ramp uses its authored road branch and shares the weather shader, without losing worn hazard shoulders',()=>{
 const span={startIndex:52,endIndex:66},vertices=[];for(let i=52;i<=66;i++){const s=track.samples[i];for(const l of [-4.44,4.44])vertices.push(s.x+s.nx*l,s.y+s.bank*l+.8,s.z+s.nz*l);}
 const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3)),m=new T.MeshStandardMaterial(),mesh=new T.Mesh(g,m);
 tuneRoadSurface(mesh,track,null,span);assert.ok(m.userData.authoredRoadCoordinates);
 const a=g.attributes.raceSurface;assert.ok(Math.abs(a.getX(0)+4.44)<.001);assert.ok(Math.abs(a.getY(0)-Math.cos(52*2*Math.PI/1000))<.00001);
 const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};m.onBeforeCompile(s);
 assert.match(s.fragmentShader,/rdHashCoord/);assert.equal(s.uniforms.surfaceWeather,surfaceWeather);assert.doesNotMatch(s.fragmentShader,/uniform samplerCube cornerProbe/);
});
test('shipped atlas drains steep grades and puts statistically more standing water on flatter spans and low banks',()=>{
 const f=asset('assets/pbr/road-field-v10.png'),width=2048,height=256,stride=width*4,chunks=[];
 for(let k=8;k<f.length;){const n=f.readUInt32BE(k);if(f.toString('ascii',k+4,k+8)==='IDAT')chunks.push(f.subarray(k+8,k+8+n));k+=12+n;}
 const raw=zlib.inflateSync(Buffer.concat(chunks)),pixels=Buffer.alloc(stride*height);
 const paeth=(a,b,c)=>{const p=a+b-c,da=Math.abs(p-a),db=Math.abs(p-b),dc=Math.abs(p-c);return da<=db&&da<=dc?a:db<=dc?b:c;};
 for(let y=0;y<height;y++){let row=y*(stride+1),filter=raw[row];for(let u=0;u<stride;u++){
  const i=y*stride+u,byte=raw[row+u+1],a=u>=4?pixels[i-4]:0,b=y?pixels[i-stride]:0,c=y&&u>=4?pixels[i-stride-4]:0;
  pixels[i]=byte+(filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>1:paeth(a,b,c));
 }}
 let flat=0,fn=0,steep=0,sn=0,low=0,high=0,bn=0,seam=0;
 for(let i=0;i<track.n;i++){const x=Math.floor(i*width/track.n),s=track.samples[i],a=track.samples[(i-4+track.n)%track.n],b=track.samples[(i+4)%track.n],grade=Math.abs((b.y-a.y)/Math.hypot(b.z-a.z,b.x-a.x));
  for(let y=4;y<height-4;y+=6){const g=pixels[(y*width+x)*4+1];if(grade<.06){flat+=g;fn++;}if(grade>.15){steep+=g;sn++;}if(Math.abs(s.bank)>.08&&y>=12&&y<50){const opp=pixels[((height-1-y)*width+x)*4+1];
   low+=s.bank>0?g:opp;high+=s.bank>0?opp:g;bn++;}}
 }
 for(let y=0;y<height;y++)seam+=Math.abs(pixels[(y*width)*4+1]-pixels[(y*width+width-1)*4+1]);
 assert.ok(flat/fn-steep/sn>55);assert.ok((low-high)/bn>8);assert.ok(seam/height<5);
});
