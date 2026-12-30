import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GRADE_SIZE,GRADES,bakeGrade,gradeColor,hdrToGradeCoordinate,gradeCoordinateToHDR} from '../src/color-grade-v37.js';
import {preloadColorGrades} from '../src/post-fx.js';
const N=GRADE_SIZE;
function sample(bytes,rgb){
 const p=rgb.map(v=>hdrToGradeCoordinate(v)*(N-1)),lo=p.map(Math.floor),fr=p.map((v,i)=>v-lo[i]),out=[0,0,0];
 for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
  const v=[x,y,z],w=v.reduce((a,b,i)=>a*(b?fr[i]:1-fr[i]),1),idx=v.map((d,i)=>Math.min(N-1,d+lo[i]));
  const n=4*(idx[0]+N*(idx[1]+N*idx[2]));for(let k=0;k<3;k++)out[k]+=w*bytes[n+k]/255;
 }
 return out;
}
test('offline weather grade lookup files reproduce exact baked bytes and recover log HDR',()=>{
 for(const w of Object.keys(GRADES)){
  const bytes=fs.readFileSync(new URL('../assets/pbr/grade-v37/'+w+'.rgba',import.meta.url));
  assert.equal(bytes.length,N**3*4);assert.deepEqual(bytes,Buffer.from(bakeGrade(w)));
  for(const x of [0,.001,.03,.1,.5,1,3,10,32])assert.ok(Math.abs(gradeCoordinateToHDR(hdrToGradeCoordinate(x))-x)<1e-10);
 }
});
test('baked HDR lookups closely match analytic filmic grade, avoid color clipping and maintain neutral snow',()=>{
 let rng=0xdeadbeef;const rnd=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/2**32);
 for(const [w,g] of Object.entries(GRADES)){
  const bytes=fs.readFileSync(new URL('../assets/pbr/grade-v37/'+w+'.rgba',import.meta.url));let avg=0,peak=0;
  for(let i=0;i<2000;i++){
   const rgb=[rnd(),rnd(),rnd()].map(gradeCoordinateToHDR),a=gradeColor(rgb,g),b=sample(bytes,rgb);
   const err=Math.max(...a.map((v,k)=>Math.abs(v-b[k])))*255;avg+=err;peak=Math.max(peak,err);
   assert.ok(b.every(x=>Number.isFinite(x)&&x>=0&&x<=1.00000001));
  }
  console.log(w,'grade LUT mean max channel error',avg/2000,'peak',peak);
  assert.ok(avg/2000<.8);assert.ok(peak<6);
  let prev=-1;
  for(let i=0;i<250;i++){const x=gradeCoordinateToHDR(i/249),v=sample(bytes,[x,x,x]);const l=.2126*v[0]+.7152*v[1]+.0722*v[2];assert.ok(l>=prev-.004);prev=l;}
  if(w==='snow'){const v=sample(bytes,[.8,.8,.8]);assert.ok(Math.max(...v)-Math.min(...v)<.02);}
 }
});
test('all four textures load as linear-filtered 3D RGBA8, missing data falls back',async()=>{
 const good=async url=>({ok:true,arrayBuffer:async()=>Uint8Array.from(fs.readFileSync(new URL('../assets/pbr/grade-v37/'+String(url).split('/').pop().split('?')[0],import.meta.url))).buffer});
 const loaded=await preloadColorGrades(good);assert.deepEqual(Object.keys(loaded),Object.keys(GRADES));
 for(const tex of Object.values(loaded)){assert.ok(tex.isData3DTexture);assert.equal(tex.image.width,N);assert.equal(tex.image.data.byteLength,N**3*4);assert.equal(tex.generateMipmaps,false);}
 assert.equal(await preloadColorGrades(async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)})),null);
});
