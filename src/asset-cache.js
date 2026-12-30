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
export async function verifiedAssetResponse(response,expected,subtle=globalThis.crypto.subtle){
 if(response.status!==200||!response.ok)return null;
 const bytes=await response.arrayBuffer();
 const hash=Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 if(hash!==expected)return null;
 const headers=new Headers(response.headers);
 headers.delete('content-encoding');headers.set('content-length',String(bytes.byteLength));
 return new Response(bytes,{status:200,headers});
}
if(typeof self!=='undefined'&&self.registration&&self.clients){
 self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
 self.addEventListener('activate',event=>event.waitUntil((async()=>{
  try{const cache=await caches.open(CACHE);for(const key of await cache.keys())if(!assetHash(key.url,self.registration.scope))await cache.delete(key);}catch{}
  await self.clients.claim();
 })()));
 self.addEventListener('fetch',event=>{
  const expected=event.request.method==='GET'?assetHash(event.request.url,self.registration.scope):null;
  if(!expected||event.request.headers.has('range'))return;
  event.respondWith((async()=>{
   let cache;try{cache=await caches.open(CACHE);const hit=await cache.match(event.request);if(hit)return hit;}catch{}
   const response=await fetch(event.request);
   if(cache&&response.ok&&response.status===200){
    const copy=response.clone();
    event.waitUntil(verifiedAssetResponse(copy,expected).then(v=>v&&cache.put(event.request,v)).catch(()=>{}));
   }
   return response;
  })());
 });
}
