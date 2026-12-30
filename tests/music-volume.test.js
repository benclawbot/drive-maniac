import test from 'node:test';
import assert from 'node:assert/strict';
import {installMusicVolumeControl,normalizeMusicVolume,musicGain,MUSIC_VOLUME_KEY} from '../src/music-volume.js';
import {makeAudio} from '../src/race-audio.js';

class Range extends EventTarget{
 constructor(){super();this.value='100';this.attributes={};}
 setAttribute(key,value){this.attributes[key]=value;}
}
function controls(saved,failStorage=false){
 const input=new Range(),output={},calls=[],map=new Map();
 if(saved!==undefined)map.set(MUSIC_VOLUME_KEY,saved);
 const storage={getItem:k=>{if(failStorage)throw Error();return map.get(k)??null;},setItem:(k,v)=>{if(failStorage)throw Error();map.set(k,v);}};
 installMusicVolumeControl({input,output,audio:{setMusicVolume:v=>calls.push(v)},storage});
 return {input,output,calls,map,set(value){input.value=String(value);input.dispatchEvent(new Event('input'));}};
}
test('normalization retains full default and gracefully clamps invalid stored values',()=>{
 for(const value of [undefined,null,'',NaN,Infinity,'oops'])assert.equal(normalizeMusicVolume(value),1);
 assert.equal(normalizeMusicVolume('0'),0);assert.equal(normalizeMusicVolume('-2'),0);
 assert.equal(normalizeMusicVolume('1.4'),1);assert.equal(normalizeMusicVolume('0.45'),.45);
});
test('volume control initializes from storage, persists percentage, and supports real silence',()=>{
 const c=controls('0.35');assert.equal(c.input.value,'35');assert.equal(c.output.textContent,'35%');assert.deepEqual(c.calls,[.35]);
 c.set(72);assert.equal(c.map.get(MUSIC_VOLUME_KEY),'0.72');assert.equal(c.output.textContent,'72%');assert.equal(c.input.attributes['aria-valuetext'],'72%');
 c.set(0);assert.equal(c.map.get(MUSIC_VOLUME_KEY),'0');assert.equal(c.calls.at(-1),0);
 assert.equal(controls(c.map.get(MUSIC_VOLUME_KEY)).input.value,'0');
});
test('storage errors never block the volume setting',()=>{
 const c=controls(undefined,true);assert.equal(c.input.value,'100');c.set(22);assert.equal(c.calls.at(-1),.22);
});
test('music mixer preserves old default levels and mute overrides the slider',()=>{
 assert.equal(musicGain(true,false,1),.62);assert.equal(musicGain(true,true,1),.66);
 assert.equal(musicGain(true,false,.5),.31);assert.equal(musicGain(true,true,.5),.33);
 assert.equal(musicGain(false,true,.5),0);assert.equal(musicGain(true,true,0),0);
});
test('settings can be changed before audio unlock; effects mute and music mute preserve chosen volume',()=>{
 const audio=makeAudio();audio.setMusicVolume(.28);assert.equal(audio.state.musicVolume,.28);assert.equal(audio.state.unlocked,false);
 audio.setEnabled(false);assert.equal(audio.state.enabled,false);assert.equal(audio.state.musicVolume,.28);
 audio.setMusicEnabled(false);assert.equal(audio.state.musicEnabled,false);assert.equal(audio.state.musicVolume,.28);
 audio.setMusicVolume(.8);audio.setMusicEnabled(true);assert.equal(audio.state.musicVolume,.8);assert.equal(audio.state.musicEnabled,true);assert.equal(audio.state.enabled,false);
});

function audioContextFixture(){
 const param=()=>({value:0,setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.value=v;},linearRampToValueAtTime(v){this.value=v;},exponentialRampToValueAtTime(v){this.value=v;}});
 const node=()=>{
  const n={connect(){},disconnect(){},start(){},stop(){},setPeriodicWave(){}};
  for(const name of ['gain','frequency','Q','detune','pan','playbackRate','threshold','knee','ratio','attack','release','delayTime'])n[name]=param();
  return n;
 };
 const gains=[];
 const ctx={currentTime:0,state:'running',sampleRate:100,destination:{},createGain(){const n=node();gains.push(n);return n;},createBuffer(c,len){const data=Array.from({length:c},()=>new Float32Array(len));return {getChannelData:i=>data[i]};},createPeriodicWave(){return {};},createBiquadFilter:node,createOscillator:node,createBufferSource:node,createWaveShaper:node,createDynamicsCompressor:node,createStereoPanner:node,createConvolver:node,createDelay:node,createMediaElementSource:node};
 return {ctx,gains};
}
test('live mixer updates only music bus while retaining same playing media and playhead',async()=>{
 const {ctx,gains}=audioContextFixture();
 const media=new class extends EventTarget{
  constructor(){super();this.dataset={};this.paused=true;this.plays=0;this.currentTime=0;}
  async play(){this.plays++;this.paused=false;this.dispatchEvent(new Event('playing'));}
  pause(){this.paused=true;this.dispatchEvent(new Event('pause'));}
 }();
 const prior=globalThis.document;globalThis.document={getElementById:()=>media};
 try{
  const audio=makeAudio({context:ctx});
  assert.equal(await audio.prepare(),true);const warmCount=gains.length;assert.ok(warmCount>10);assert.equal(audio.state.unlocked,false);assert.equal(audio.state.active,false);assert.equal(media.plays,0);
  assert.equal(await audio.prepare(),true);assert.equal(gains.length,warmCount,'no repeated graph construction');
  audio.setMusicVolume(.3);audio.unlock();
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(Math.abs(gains[4].gain.value-.186)<1e-12);
  assert.equal(media.plays,1);media.currentTime=8;
  const other=gains.slice(0,4).map(g=>g.gain.value);
  audio.setMusicVolume(.5);
  assert.equal(gains[4].gain.value,.31);
  assert.deepEqual(gains.slice(0,4).map(g=>g.gain.value),other);
  assert.equal(media.plays,1);assert.equal(media.currentTime,8);
  audio.start();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(gains[4].gain.value,.33);assert.equal(media.plays,1);assert.equal(media.currentTime,8);
  audio.setMusicVolume(0);assert.equal(gains[4].gain.value,0);assert.equal(media.paused,false);
  audio.setMusicEnabled(false);assert.equal(media.paused,true);
  audio.setMusicVolume(.7);assert.equal(gains[4].gain.value,0);
  audio.setMusicEnabled(true);await new Promise(resolve=>setImmediate(resolve));
  assert.ok(Math.abs(gains[4].gain.value-.462)<1e-12);assert.equal(media.plays,2);assert.equal(media.currentTime,8);
 }finally{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;}
});
