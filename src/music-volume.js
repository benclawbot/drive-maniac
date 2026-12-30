// One normalized, persistent control for both the recording and fallback score.
// Effects and race cues use separate buses.
export const MUSIC_VOLUME_KEY='drive-maniac-audio-music-volume';
export function normalizeMusicVolume(value){
 if(value===undefined||value===null||value===''||!Number.isFinite(Number(value)))return 1;
 return Math.min(1,Math.max(0,Number(value)));
}
export function musicGain(enabled,active,volume){
 return enabled?(active?.66:.62)*normalizeMusicVolume(volume):0;
}
export function installMusicVolumeControl({input,output,audio,storage}){
 if(storage===undefined){try{storage=globalThis.localStorage;}catch{storage=null;}}
 let saved;
 try{saved=storage?.getItem(MUSIC_VOLUME_KEY);}catch{}
 input.value=String(Math.round(normalizeMusicVolume(saved)*100));
 function apply(persist=false){
  const volume=normalizeMusicVolume(Number(input.value)/100);
  const percentage=Math.round(volume*100)+'%';
  output.textContent=percentage;
  input.setAttribute('aria-valuetext',percentage);
  audio.setMusicVolume(volume);
  if(persist){try{storage?.setItem(MUSIC_VOLUME_KEY,String(volume));}catch{}}
 }
 input.addEventListener('input',()=>apply(true));
 // The native range control owns arrow keys, not the driving input handler.
 input.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key))e.stopPropagation();
 });
 apply();
}
