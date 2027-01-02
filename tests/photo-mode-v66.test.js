import test from 'node:test';import assert from 'node:assert/strict';
import {photoCrop,captureScene,photoFileName} from '../src/photo-mode.js';
test('center-crop never upscale and respects 16:9, 1:1, 9:16 for wide and portrait',()=>{
 for(const [w,h] of [[1920,1080],[1080,1920],[2560,1440],[7680,4320]])for(const aspect of ['screen','wide','square','portrait']){
  const c=photoCrop(w,h,aspect);assert(c.sw<=w+1e-8&&c.sh<=h+1e-8);assert(c.sx>=-1e-8&&c.sy>=-1e-8);assert(c.width<=c.sw&&c.height<=c.sh);assert(c.width*c.height<=8294400);
  if(aspect!=='screen'){const ratio={wide:16/9,square:1,portrait:9/16}[aspect];assert(Math.abs(c.sw/c.sh-ratio)<1e-9);}
 }
 assert.equal(photoCrop(0,0),null);assert.equal(photoCrop(NaN,1),null);
});
test('capture from actual render surface copies synchronously before encoding; no extra render, PNG output',async()=>{
 const source={width:1920,height:1080},calls=[];let encoder;
 const c={width:0,height:0,getContext(){return {drawImage(...a){calls.push(a)}}},toBlob(cb,type){encoder=cb;assert.equal(type,'image/png')}};
 const p=captureScene({createElement:()=>c},source,'square');assert.equal(calls.length,1);assert.equal(calls[0][0],source);assert.equal(c.width,1080);assert.equal(c.height,1080);
 encoder(new Blob([new Uint8Array([1])],{type:'image/png'}));const value=await p;assert.equal(value.width,1080);assert.equal(value.height,1080);assert.equal(value.blob.type,'image/png');assert.equal(c.width,1);
 assert.equal(photoFileName('Cascade Cove',new Date('2027-01-02T00:00:00Z')),'drive-maniac-cascade-cove-2027-01-02T00-00-00-000Z.png');
});
test('capture errors are recoverable',async()=>{
 await assert.rejects(captureScene({},null));await assert.rejects(captureScene({createElement:()=>({getContext(){return null}})},{width:2,height:2}));
});
