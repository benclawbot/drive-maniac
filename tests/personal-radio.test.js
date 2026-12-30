import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalRadio,validTrack,trackName,MAX_TRACK_BYTES,trackStore} from '../src/personal-radio.js';
class Media extends EventTarget{
 constructor(){super();this.paused=true;this.duration=134;this.src='';this.volume=1;this.loop=false;}
 load(){if(!this.src)return;queueMicrotask(()=>this.dispatchEvent(new Event(this.src.includes('bad')?'error':'loadedmetadata')));}
 pause(){this.paused=true;}
 async play(){this.paused=false;}
 removeAttribute(){this.src='';}
}
const fixture=(name='song.mp3')=>({name,type:'audio/mpeg',size:300});
test('personal radio accepts only suitably sized audio, preserves filename and rejects non-audio',()=>{
 assert.ok(validTrack(fixture()));assert.ok(validTrack({name:'voice.WAV',type:'',size:4}));assert.equal(trackName(fixture('Roll With the Tide.mp3')),'Roll With the Tide');
 assert.equal(validTrack({name:'file.exe',size:20,type:'application/octet-stream'}),false);assert.equal(validTrack({name:'big.mp3',size:MAX_TRACK_BYTES+1,type:'audio/mpeg'}),false);
});
test('valid file uses a local object URL; play, loop, pause and remove release it',async()=>{
 const all=[],revoked=[];const radio=createPersonalRadio({makeMedia:()=>{const m=new Media();all.push(m);return m;},createURL:f=>'blob:'+f.name,revokeURL:u=>revoked.push(u)});
 assert.ok(await radio.set(fixture('Roll With the Tide.mp3')));assert.equal(radio.name,'Roll With the Tide');assert.equal(all[0].loop,true);assert.equal(await radio.play(),true);assert.equal(radio.playing,true);
 radio.pause();assert.equal(radio.playing,false);radio.clear();assert.equal(radio.name,'');assert.deepEqual(revoked,['blob:Roll With the Tide.mp3']);
});
test('invalid media leaves the existing music untouched; valid replacement revokes old URL',async()=>{
 const revoked=[];const radio=createPersonalRadio({makeMedia:()=>new Media(),createURL:f=>'blob:'+f.name,revokeURL:u=>revoked.push(u)});
 await radio.set(fixture('existing.mp3'));await radio.play();await assert.rejects(radio.set(fixture('bad.mp3')));assert.equal(radio.name,'existing');assert.ok(radio.playing);
 await radio.set(fixture('new.mp3'));assert.equal(radio.name,'new');assert.deepEqual(revoked,['blob:bad.mp3','blob:existing.mp3']);
});
test('audio context connects one source and gain per imported track to the music bus',async()=>{
 let sources=0,connections=0;const node=()=>({gain:{value:0},connect(){connections++},disconnect(){}});const ctx={createMediaElementSource(){sources++;return node()},createGain:node};
 const radio=createPersonalRadio({makeMedia:()=>new Media(),createURL:f=>'blob:'+f.name,revokeURL:()=>{}});
 radio.bind(ctx,{});await radio.set(fixture());await radio.play();await radio.play();radio.pause();
 assert.equal(sources,1);assert.equal(connections,2);
});
test('concurrent selections only commit the newest file; cleared pending selections stay cleared',async()=>{
 const radio=createPersonalRadio({makeMedia:()=>new Media(),createURL:f=>'blob:'+f.name,revokeURL:()=>{}});
 const a=radio.set(fixture('first.mp3')),b=radio.set(fixture('second.mp3'));assert.deepEqual(await Promise.all([a,b]),[false,true]);assert.equal(radio.name,'second');
 const c=radio.set(fixture('third.mp3'));radio.clear();assert.equal(await c,false);assert.equal(radio.name,'');
});
test('unavailable persistence fails gracefully rather than uploading the audio',async()=>{await assert.rejects(trackStore(null).read(),/unavailable/);});
