import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,webcrypto} from 'node:crypto';
import {createLoadProgress,startAssetJobs} from '../src/startup-assets.js';
import {ASSET_REVISIONS} from '../src/asset-revisions.js';
import {assetHash,verifiedAssetResponse} from '../src/asset-cache.js';
const scope='https://example.test/game/';
test('independent downloads begin concurrently; completion waits for the final textures',async()=>{
 const started=[],resolvers={},events=[];
 const progress=createLoadProgress(v=>events.push(v));for(const [n,w] of [['mesh',30],['road',9],['water',3]])progress.add(n,w);
 const factories=Object.fromEntries(['mesh','road','water'].map(k=>[k,()=>{started.push(k);return new Promise(resolve=>resolvers[k]=resolve)}]));
 let complete=false;const result=startAssetJobs(factories,progress).then(r=>{complete=true;return r;});
 assert.deepEqual(started,['mesh','road','water']);progress.set('mesh',.80);progress.set('mesh',.20);
 resolvers.mesh('mesh');await Promise.resolve();await Promise.resolve();assert.equal(complete,false);
 resolvers.road('road');resolvers.water('water');assert.deepEqual(await result,{mesh:'mesh',road:'road',water:'water'});
 assert.equal(events.at(-1),1);assert.ok(events.every((v,i)=>!i||v>=events[i-1]));
});
test('asset cache admits only same-scope, exact revisioned public assets',()=>{
 const path='assets/runtime/gt3-high.glb',hash=ASSET_REVISIONS[path],valid=scope+path+'?dmasset='+hash;
 assert.equal(assetHash(valid,scope),hash);assert.equal(assetHash(scope+path,scope),null);
 assert.equal(assetHash(valid.replace(hash,'incorrect'),scope),null);
 assert.equal(assetHash(valid+'&extra=1',scope),null);
 assert.equal(assetHash(valid.replace('example.test','other.test'),scope),null);
 assert.equal(assetHash(scope+'index.html?dmasset='+hash,scope),null);
});
test('every manifest hash is identical to authored source; cache rejects changed, partial or failed payloads',async()=>{
 for(const [path,hash] of Object.entries(ASSET_REVISIONS)){
  const data=readFileSync(new URL('../'+path,import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex'),hash,path);
 }
 const path='assets/runtime/ocean-coast-v1.bin',bytes=readFileSync(new URL('../'+path,import.meta.url)),hash=ASSET_REVISIONS[path];
 const good=await verifiedAssetResponse(new Response(bytes,{headers:{'content-type':'application/octet-stream','content-encoding':'gzip'}}),hash,webcrypto.subtle);
 assert.equal(good.headers.get('content-encoding'),null);
 assert.deepEqual(Buffer.from(await good.arrayBuffer()),bytes);
 assert.equal(await verifiedAssetResponse(new Response('wrong'),hash,webcrypto.subtle),null);
 assert.equal(await verifiedAssetResponse(new Response(bytes,{status:206}),hash,webcrypto.subtle),null);
 assert.equal(await verifiedAssetResponse(new Response('missing',{status:404}),hash,webcrypto.subtle),null);
});
