// Experimental opt-in only; unchanged authored assets are always the fallback.
// Exact meshopt geometry and one CC0 source stone scan at full resolution.
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBA_BPTC_Format,SRGBColorSpace,LinearMipmapLinearFilter,LinearFilter,RepeatWrapping,LoadingManager} from 'three';
import {assetURL} from './asset-revisions.js';
import {assetDeadline} from './startup-assets.js';
const root='./assets/runtime/gpu-v65/';
export const ALTERNATES=Object.freeze({
 mesh:{path:root+'gt3-high.meshopt-ad8436e94084.glb',bytes:3795556,sha:'ad8436e94084a928b49c96b67988941195953c4b2d9520e206555b04c8541024'},
 stone:{path:root+'stone-uastc-4195a586b6b2.ktx2',bytes:1350788,sha:'4195a586b6b275e237d70925f7866a0520df2e5c89740575c3db574fad828d53'}
});
export const codecStats={mesh:'original',stone:'original'};
export function codecSelection(search='',mobile=false,memory=8){
 // A known low-memory/handheld device never fetches experimental alternates.
 const value=new URLSearchParams(search).get('gpuAssets');
 return {mesh:!mobile&&memory>=4&&(value==='meshopt'||value==='all'),stone:!mobile&&memory>=4&&(value==='ktx2'||value==='all')};
}
const codecKey='drive-maniac-gpu-assets-v65',validMode=m=>['original','meshopt','ktx2','all'].includes(m)?m:'original';
export function codecMode(search='',storage){const params=new URLSearchParams(search);if(params.has('gpuAssets'))return validMode(params.get('gpuAssets'));try{return validMode(storage?.getItem(codecKey));}catch{return 'original';}}
function currentMode(){let storage;try{storage=globalThis.localStorage;}catch{}return codecMode(globalThis.location?.search||'',storage);}
function defaultSelection(mobile){return codecSelection('?gpuAssets='+currentMode(),mobile,globalThis.navigator?.deviceMemory??8);}
export function mountCodecSettings(doc,{mobile=false,memory=globalThis.navigator?.deviceMemory??8,renderer,storage,search=globalThis.location?.search||'',onReload=()=>{}}={}){
 const group=doc.getElementById('gpuAssetSettingsV65'),select=doc.getElementById('gpuAssetsV65'),apply=doc.getElementById('gpuAssetsApplyV65'),status=doc.getElementById('gpuAssetsStatusV65');if(!group||!select||!apply||!status)return;
 const desktop=!mobile&&memory>=4&&!!renderer&&typeof WebAssembly!=='undefined';group.hidden=!desktop;if(!desktop)return;
 const bc7=typeof Worker!=='undefined'&&renderer.extensions.has('EXT_texture_compression_bptc');for(const o of Array.from(select.options))if(o.value==='ktx2'||o.value==='all')o.disabled=!bc7;
 const loaded=codecMode(search,storage);select.value=loaded;apply.disabled=true;
 const label=()=>{const m=codecStats.mesh==='meshopt'?'Meshopt active':codecStats.mesh.startsWith('fallback')?'Original GT3 (fallback)':'Original GT3';const t=codecStats.stone==='UASTC/BC7'?'BC7 active':codecStats.stone.startsWith('fallback')?'Original stone (fallback)':!bc7?'BC7 unsupported':'Original stone / not used';return m+' · '+t;};
 status.textContent=label();select.onchange=()=>{const next=validMode(select.value);apply.disabled=next===loaded;status.textContent=apply.disabled?label():'Reload this circuit to apply; current race restarts.';};
 apply.onclick=()=>{if(apply.disabled)return;const next=validMode(select.value);if((next==='ktx2'||next==='all')&&!bc7)return;try{storage?.setItem(codecKey,next);}catch{}onReload(next);};
}
export async function verifiedCodecBytes(spec,{fetcher=globalThis.fetch,url=assetURL,subtle=globalThis.crypto?.subtle,timeoutMs=5000}={}){
 if(!subtle||!fetcher)throw Error('codec authentication unavailable');
 const ctrl=new AbortController();
 return assetDeadline(async()=>{
  const r=await fetcher(url(spec.path),{signal:ctrl.signal});if(!r.ok)throw Error('codec HTTP '+r.status);
  const n=Number(r.headers.get('content-length'));if(n>spec.bytes)throw Error('codec length overflow');
  const bytes=await r.arrayBuffer();if(bytes.byteLength!==spec.bytes)throw Error('codec length mismatch');
  const sha=Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');if(sha!==spec.sha)throw Error('codec hash mismatch');
  return bytes;
 },{name:'optional authenticated codec',timeoutMs,onTimeout:()=>ctrl.abort()});
}
const defaultDecoder=()=>import(assetURL(root+'meshopt_decoder.module.js')).then(x=>x.MeshoptDecoder);
export async function loadPilotMesh(name,fallback,{mobile=false,selection=defaultSelection(mobile),getBytes=verifiedCodecBytes,getDecoder=defaultDecoder,makeLoader=()=>new GLTFLoader(),timeoutMs=6000}={}){
 if(name!=='gt3-high.glb'||!selection.mesh||typeof WebAssembly==='undefined')return fallback();
 try{
  const decoder=await assetDeadline(getDecoder,{name:'optional mesh decoder',timeoutMs});if(!decoder?.supported)throw Error('meshopt unsupported');await assetDeadline(()=>decoder.ready,{name:'mesh decoder startup',timeoutMs});
  const data=await getBytes(ALTERNATES.mesh),loader=makeLoader().setMeshoptDecoder(decoder);
  let expired=false;
  const job=()=>loader.parseAsync(data,'').then(g=>{if(expired){g.scene?.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m?.dispose?.();}});throw Error('late optional mesh');}return g;});
  const gltf=await assetDeadline(job,{name:'optional meshopt parse',timeoutMs,onTimeout:()=>expired=true});
  if(!gltf?.scene)throw Error('absent scene');
  codecStats.mesh='meshopt';return gltf;
 }catch(e){codecStats.mesh='fallback: '+String(e?.message||e);return fallback();}
}
function validateStone(t){
 if(!t?.isCompressedTexture||t.format!==RGBA_BPTC_Format||t.image?.width!==1024||t.image?.height!==1024||t.mipmaps?.length!==11||t.mipmaps.reduce((n,m)=>n+m.data.byteLength,0)!==1398128)throw Error('BC7 texture contract');
}
export async function loadPilotStone(path,fallback,{renderer,mobile=false,selection=defaultSelection(mobile),getBytes=verifiedCodecBytes,makeLoader=()=>{const manager=new LoadingManager();manager.setURLModifier(assetURL);return new KTX2Loader(manager);},timeoutMs=7000,allowWorker=typeof Worker!=='undefined'}={}){
 if(path!=='./assets/pbr/detail-v32/stone-diff.jpg'||!selection.stone||!allowWorker||typeof WebAssembly==='undefined'||!renderer?.extensions?.has('EXT_texture_compression_bptc'))return fallback();
 let loader,t,expired=false;
 try{
  if(renderer.getContext().isContextLost())throw Error('GPU context unavailable');
  const bytes=await getBytes(ALTERNATES.stone);
  loader=makeLoader().setWorkerLimit(1).setTranscoderPath(root+'basis/').detectSupport(renderer);
  // Pin to BC7 only: the measured UASTC->BC7 visual result passed; other
  // formats and software emulation haven't been approved for this pilot.
  if(!loader.workerConfig?.bptcSupported)throw Error('BC7 unavailable');
  loader.workerConfig={...loader.workerConfig,bptcSupported:true,astcSupported:false,etc1Supported:false,etc2Supported:false,dxtSupported:false,pvrtcSupported:false};
  const work=()=>new Promise((resolve,reject)=>loader.parse(bytes,x=>{if(expired){x.dispose();reject(Error('late optional texture'));}else resolve(x)},reject));
  t=await assetDeadline(work,{name:'optional Basis transcode',timeoutMs,onTimeout:()=>{expired=true;loader.manager?.abort?.();}});validateStone(t);
  t.colorSpace=SRGBColorSpace;t.wrapS=t.wrapT=RepeatWrapping;t.generateMipmaps=false;t.minFilter=LinearMipmapLinearFilter;t.magFilter=LinearFilter;t.anisotropy=Math.max(1,Math.min(8,renderer.capabilities.getMaxAnisotropy()));t.needsUpdate=true;
  const gl=renderer.getContext();if(gl.getError()!==gl.NO_ERROR)throw Error('preexisting WebGL error');
  renderer.initTexture(t);if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('BC7 upload rejected');
  codecStats.stone='UASTC/BC7';return t;
 }catch(e){t?.dispose?.();codecStats.stone='fallback: '+String(e?.message||e);return fallback();}
 finally{if(loader?.transcoderPending)loader.dispose();}
}
