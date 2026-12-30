// Local-only radio: never fetch, upload or encode a player's imported file.
// One selected track is stored in this browser's private IndexedDB.
export const MAX_TRACK_BYTES=30*1024*1024;
export function validTrack(file){
 return !!file&&typeof file.size==='number'&&file.size>0&&file.size<=MAX_TRACK_BYTES&&
 (/^audio\//i.test(file.type||'')||/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(file.name||''));
}
export function trackName(file){return String(file.name||'Personal track').replace(/\.[a-z0-9]+$/i,'').slice(0,120);}
export function trackStore(dbAPI=globalThis.indexedDB){
 async function open(){
  if(!dbAPI)throw Error('Local storage unavailable');
  return new Promise((resolve,reject)=>{const r=dbAPI.open('drive-maniac-personal-radio',1);r.onupgradeneeded=()=>r.result.createObjectStore('tracks');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Storage blocked'));});
 }
 async function transact(mode,fn){
  const db=await open();try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('tracks',mode);const r=fn(tx.objectStore('tracks'));
   tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Storage transaction failed'));
  });}finally{db.close();}
 }
 return {read:()=>transact('readonly',s=>s.get('current')),write:file=>transact('readwrite',s=>s.put(file,'current')),clear:()=>transact('readwrite',s=>s.delete('current'))};
}
export function createPersonalRadio({makeMedia=()=>new Audio(),createURL=f=>URL.createObjectURL(f),revokeURL=u=>URL.revokeObjectURL(u),timeout=8000}={}){
 let item=null,ctx=null,bus=null,sequence=0;
 const dispose=i=>{if(!i)return;i.media.pause();i.source?.disconnect();i.gain?.disconnect();i.media.removeAttribute?.('src');i.media.load?.();revokeURL(i.url);};
 const connect=i=>{if(!i||!ctx||i.source)return;try{
  i.source=ctx.createMediaElementSource(i.media);i.gain=ctx.createGain();i.gain.gain.value=.55;i.source.connect(i.gain);i.gain.connect(bus);i.media.volume=1;
 }catch{ i.media.volume=.35; }};
 return {
  get name(){return item?.name||'';},get playing(){return !!item&&!item.media.paused;},
  bind(context,dest){ctx=context;bus=dest;connect(item);},
  async set(file){
   if(!validTrack(file))throw Error('Choose an audio file up to 30 MB.');
   const ticket=++sequence,media=makeMedia(),url=createURL(file);
   const next={media,url,name:trackName(file),source:null,gain:null};
   try{
    media.loop=true;media.preload='metadata';media.volume=.35;
    await new Promise((resolve,reject)=>{
     const cleanup=()=>{clearTimeout(timer);media.removeEventListener('loadedmetadata',ok);media.removeEventListener('error',fail);};
     const ok=()=>{cleanup();Number.isFinite(media.duration)&&media.duration>0?resolve():reject(Error('Audio duration unavailable'));};
     const fail=()=>{cleanup();reject(Error('This audio file cannot be played.'));};
     const timer=setTimeout(fail,timeout);media.addEventListener('loadedmetadata',ok);media.addEventListener('error',fail);media.src=url;media.load?.();
    });
    if(ticket!==sequence){dispose(next);return false;}
    dispose(item);item=next;connect(item);return true;
   }catch(e){dispose(next);throw e;}
  },
  async play(){const current=item;if(!current)return false;try{
   if(!current.source&&ctx)connect(current);
   await current.media.play();if(current!==item){current.media.pause();return false;}return true;
  }catch{return false;}},
  pause(){item?.media.pause();},
  clear(){sequence++;dispose(item);item=null;}
 };
}
