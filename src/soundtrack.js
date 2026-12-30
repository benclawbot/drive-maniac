// An original, owner-selected Mozart soundtrack. Media loads only upon music
// playback, not during the heavier terrain and model startup path.
export const SOUNDTRACK_FILE='roll-with-the-tide-a-c56d31885f84.mp3';
export const SOUNDTRACK_NAME='Roll With the Tide';
export const SOUNDTRACK_PATH='./assets/audio/'+SOUNDTRACK_FILE;
export function createSoundtrack({makeMedia=()=>document.getElementById('gameSoundtrack')||new Audio(),url=SOUNDTRACK_PATH}={}){
 let media=null,source=null,level=null,failed=false,pending=null;
 function state(value){if(media?.dataset)media.dataset.playback=value;}
 function prepare(ctx,dest){
  if(media||failed)return;
  try{
   media=makeMedia();media.loop=true;media.preload='none';
   media.addEventListener('playing',()=>state('playing'));
   media.addEventListener('pause',()=>state('paused'));
   media.addEventListener('error',()=>{failed=true;state('unavailable');});
   media.src=url;
   // Shared music volume/mute bus and limiter, independent of engine effects.
   source=ctx.createMediaElementSource(media);level=ctx.createGain();level.gain.value=.92;
   source.connect(level);level.connect(dest);media.volume=1;
   state('ready');
  }catch{failed=true;state('unavailable');}
 }
 return {
  get playing(){return !!media&&!failed&&!media.paused;},
  get failed(){return failed;},
  get time(){return media?.currentTime||0;},
  play(ctx,dest){
   prepare(ctx,dest);
   if(failed||!media)return Promise.resolve(false);
   if(!media.paused&&!pending)return Promise.resolve(true);
   if(pending)return pending;
   state('starting');
   // Rejections can be autoplay restrictions: retry only on a later gesture.
   try{pending=Promise.resolve(media.play()).then(()=>true,error=>{if(error?.name==='NotSupportedError')failed=true;state(failed?'unavailable':'paused');return false;}).finally(()=>{pending=null;});}
   catch{state('paused');return Promise.resolve(false);}
   return pending;
  },
  pause(){if(media){media.pause();state('paused');}}
 };
}
