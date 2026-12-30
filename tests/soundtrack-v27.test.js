import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createSoundtrack,SOUNDTRACK_FILE,SOUNDTRACK_NAME} from '../src/soundtrack.js';
class Media extends EventTarget{
 constructor(){super();this.paused=true;this.currentTime=0;this.dataset={};this.plays=0;this.src='';this.loop=false;}
 async play(){this.plays++;this.paused=false;this.dispatchEvent(new Event('playing'));}
 pause(){this.paused=true;this.dispatchEvent(new Event('pause'));}
}
function fixture(){
 let made=0,sources=0,connections=0;const media=new Media(),node=()=>({gain:{value:0},connect(){connections++}}),ctx={createMediaElementSource(){sources++;return node()},createGain:node},bus={};
 const track=createSoundtrack({makeMedia:()=>{made++;return media;}});
 return {track,media,ctx,bus,stats:()=>({made,sources,connections})};
}
test('single recording stays continuous through menu, countdown/race and pause; independent mixer',async()=>{
 const {track,media,ctx,bus,stats}=fixture();
 assert.equal(stats().made,0);
 assert.ok(await track.play(ctx,bus));
 assert.equal(media.loop,true);assert.ok(media.src.endsWith(SOUNDTRACK_FILE));assert.equal(media.dataset.playback,'playing');
 media.currentTime=34.75;assert.ok(await track.play(ctx,bus));assert.equal(track.time,34.75);assert.equal(media.plays,1);
 track.pause();assert.equal(media.paused,true);
 assert.ok(await track.play(ctx,bus));assert.equal(track.time,34.75);
 assert.deepEqual(stats(),{made:1,sources:1,connections:2});
});
test('autoplay rejection is retryable, unsupported source falls back without repeated fetches',async()=>{
 const {track,media,ctx,bus}=fixture();media.play=async()=>{const e=Error('gesture needed');e.name='NotAllowedError';throw e;};
 assert.equal(await track.play(ctx,bus),false);assert.equal(track.failed,false);
 media.play=async()=>{const e=Error('missing file');e.name='NotSupportedError';throw e;};assert.equal(await track.play(ctx,bus),false);assert.equal(track.failed,true);
 assert.equal(await track.play(ctx,bus),false);
});
test('hosted authorized audio has exact hash; public source permits fallback without asset',()=>{
 const path=new URL('../assets/audio/'+SOUNDTRACK_FILE,import.meta.url);
 if(existsSync(path)){const b=readFileSync(path);assert.equal(b.length,4056453);assert.equal(createHash('sha256').update(b).digest('hex'),'c56d31885f840a90a0a0fee5a05460b73bcd02069ff827c6cb88e5ba2ce1c008');}
 assert.equal(SOUNDTRACK_NAME,'Roll With the Tide');
 const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');assert.ok(html.includes('id="gameSoundtrack" preload="none" loop'));assert.ok(!html.includes('personalMusic')&&!html.includes('Personal radio'));assert.ok(html.includes('id="music"'));
});
