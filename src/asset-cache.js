import {ASSET_REVISIONS} from './asset-revisions.js';
const CACHE='drive-maniac-public-assets-v1';
export function assetHash(url,scope){
 const u=new URL(url),base=new URL(scope);
 if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname))return null;
 const expected=ASSET_REVISIONS[u.pathname.slice(base.pathname.length)];
 return typeof expected==='string'&&u.searchParams.size===1&&u.searchParams.get('dmasset')===expected?expected:null;
}
// Only exact, publicly served, content-addressed art assets may be cached.
// Failed/partial responses and any mismatched bytes are never stored.
export async function verifiedAssetResponse(response,expected,subtle=globalThis.crypto.subtle,maxBytes=32*1024*1024){
 if(response.status!==200||!response.ok||Number(response.headers.get('content-length'))>maxBytes)return null;
 const bytes=await response.arrayBuffer();if(bytes.byteLength>maxBytes)return null;
 const hash=Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 if(hash!==expected)return null;
 const headers=new Headers(response.headers);
 headers.delete('content-encoding');headers.set('content-length',String(bytes.byteLength));
 return new Response(bytes,{status:200,headers});
}
// A burst of GLB/HDR/scan responses must not create an unbounded set of
// cloned bodies and SHA-256 buffers. Busy responses still reach the game;
// only the optional background cache write is skipped.
export class CacheVerificationLimiter{
 constructor(limit=2,maxBytes=32*1024*1024){this.limit=limit;this.maxBytes=maxBytes;this.active=0;}
 async store(response,expected,cache,key){
  if(this.active>=this.limit||Number(response.headers.get('content-length'))>this.maxBytes)return false;
  this.active++;try{const verified=await verifiedAssetResponse(response.clone(),expected,globalThis.crypto.subtle,this.maxBytes);if(!verified)return false;await cache.put(key,verified);return true;}catch{return false;}finally{this.active--;}
 }
}
if(typeof self!=='undefined'&&self.registration&&self.clients){
 const verification=new CacheVerificationLimiter();
 self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
 self.addEventListener('activate',event=>event.waitUntil((async()=>{
  try{const cache=await caches.open(CACHE),stale=(await cache.keys()).filter(key=>!assetHash(key.url,self.registration.scope));for(let i=0;i<stale.length;i+=12)await Promise.all(stale.slice(i,i+12).map(key=>cache.delete(key)));}catch{}
  await self.clients.claim();
 })()));
 self.addEventListener('fetch',event=>{
  const expected=event.request.method==='GET'?assetHash(event.request.url,self.registration.scope):null;
  if(!expected||event.request.headers.has('range'))return;
  event.respondWith((async()=>{
   let cache;try{cache=await caches.open(CACHE);const hit=await cache.match(event.request);if(hit)return hit;}catch{}
   const response=await fetch(event.request);
   if(cache&&response.ok&&response.status===200){
    event.waitUntil(verification.store(response,expected,cache,event.request));
   }
   return response;
  })());
 });
}
