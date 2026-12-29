// Original soundtrack for Drive Maniac, composed and synthesised in code.
// Songs are pure data; the player turns them into Web Audio voices ahead of
// time so frame-rate hitches never disturb the beat.
export const STEPS=16;
export const midiHz=n=>440*Math.pow(2,(n-69)/12);
// Chords: bass root (MIDI) and voicing.
const CH={
 Am:{root:33,notes:[57,60,64,69]},F:{root:29,notes:[57,60,65,69]},C:{root:36,notes:[55,60,64,67]},G:{root:31,notes:[55,59,62,67]},
 Dm:{root:38,notes:[57,62,65,69]},Em:{root:28,notes:[55,59,64,67]},
 Dmaj7:{root:38,notes:[57,61,62,66]},Bm7:{root:35,notes:[57,59,62,66]},Gmaj7:{root:31,notes:[54,59,62,67]},A6:{root:33,notes:[57,61,64,66]}
};
// Melodies are [step, midi, lengthInSteps] per bar.
const HOOK=[
 [[0,76,3],[3,76,3],[6,79,2],[8,81,4],[12,79,2],[14,76,2]],
 [[0,77,6],[6,76,2],[8,72,4],[12,74,4]],
 [[0,76,3],[3,76,3],[6,79,2],[8,84,4],[12,83,2],[14,79,2]],
 [[0,83,6],[6,79,2],[8,74,6],[14,76,2]]
];
const ANSWER=[
 [[0,81,2],[2,84,2],[4,88,4],[8,86,2],[10,84,2],[12,81,4]],
 [[0,84,6],[8,81,2],[10,77,2],[12,81,4]],
 [[0,79,2],[2,84,2],[4,86,4],[8,84,2],[10,79,2],[12,76,4]],
 [[0,83,4],[4,86,4],[8,83,2],[10,79,2],[12,74,4]]
];
const SOFT=[
 [[0,78,6],[8,81,4],[12,78,4]],
 [[0,74,8],[10,73,2],[12,71,4]],
 [[0,71,4],[4,74,4],[8,78,8]],
 [[0,76,6],[6,73,2],[8,69,8]]
];
const section=(bars,chords,parts)=>({bars,chords,parts});
export const SONGS=Object.freeze({
 race:{title:'Cascade Run',bpm:138,swing:0,loopFrom:1,sections:[
  section(4,['Am','F','C','G'],{kick:'x.......x.......',hat:'..x...x...x...x.',bass:'x.....x.x.....x.',pad:true,arp:true,rise:true}),
  section(8,['Am','F','C','G'],{kick:'x...x...x...x...',snare:'....x.......x...',hat:'x.x.x.x.x.x.x.x.',bass:'x.xx..x.x.xx..x.',pad:true,arp:true}),
  section(8,['Am','F','C','G'],{kick:'x...x...x...x...',snare:'....x.......x...',hat:'x.xxx.xxx.xxx.xx',open:'..x...x...x...x.',bass:'x.xx.xx.x.xx.xx.',pad:true,lead:HOOK}),
  section(8,['Dm','F','C','G'],{kick:'x.....x...x.....',snare:'....x.......x..x',hat:'x.x.x.x.x.x.x.x.',bass:'x..x..x.x..x..x.',pad:true,arp:true,lead:ANSWER}),
  section(4,['F','G','Em','Am'],{kick:'x...............',hat:'..x...x...x...x.',pad:true,arp:true,rise:true}),
  section(8,['Am','F','C','G'],{kick:'x...x...x...x...',snare:'....x.......x...',hat:'xxxxxxxxxxxxxxxx',open:'..x...x...x...x.',bass:'xxx.xxx.xxx.xxx.',pad:true,arp:true,lead:HOOK})
 ]},
 menu:{title:'Harbour Lights',bpm:92,swing:.12,loopFrom:0,sections:[
  section(8,['Dmaj7','Bm7','Gmaj7','A6'],{kick:'x.......x.x.....',snare:'....x.......x...',hat:'..x...x...x...x.',bass:'x.....x...x.....',pad:true,arp:'soft'}),
  section(8,['Dmaj7','Bm7','Gmaj7','A6'],{kick:'x.......x.x.....',snare:'....x.......x...',hat:'x.x.x.x.x.x.x.x.',bass:'x.....x...x...x.',pad:true,arp:'soft',lead:SOFT})
 ]}
});
export const songBars=song=>song.sections.reduce((n,s)=>n+s.bars,0);
export function barInfo(song,bar){
 const total=songBars(song),intro=song.sections.slice(0,song.loopFrom).reduce((n,s)=>n+s.bars,0);
 let b=bar<total?bar:intro+(bar-total)%(total-intro);
 for(const s of song.sections){if(b<s.bars)return {section:s,local:b,chord:CH[s.chords[b%s.chords.length]]};b-=s.bars;}
}
// Every note that starts on one sixteenth. `intensity` 0..1 adds the final-lap layer.
export function stepEvents(song,step,intensity=0){
 const bar=Math.floor(step/STEPS),i=step%STEPS,{section:s,local,chord}=barInfo(song,bar),p=s.parts,out=[];
 const last=local===s.bars-1;
 for(const drum of ['kick','snare','hat','open'])if(p[drum]?.[i]==='x')out.push({type:drum,accent:i%4===0?1:.72});
 if(p.snare&&last&&i>=12)out.push({type:'snare',accent:.35+(i-12)*.16});
 if(local===0&&i===0&&bar>0)out.push({type:'crash'});
 if(p.rise&&last&&i===0)out.push({type:'riser',length:16});
 if(p.bass?.[i]==='x')out.push({type:'bass',midi:chord.root+(i%8===6?12:0),length:1.6});
 if(p.pad&&i===0)for(const midi of chord.notes)out.push({type:'pad',midi,length:16});
 if(p.arp){const soft=p.arp==='soft';if(!soft||i%2===0){const order=[0,1,2,3,2,1],n=chord.notes[order[(soft?i/2:i)%order.length]];out.push({type:'arp',midi:n+12,length:1,soft});}}
 if(p.lead)for(const [at,midi,length] of p.lead[local%p.lead.length])if(at===i)out.push({type:'lead',midi,length,soft:song.bpm<100});
 if(intensity>.5&&song===SONGS.race){if(i%2===1)out.push({type:'hat',accent:.5});if(i%4===2)out.push({type:'arp',midi:chord.notes[3]+24,length:1});}
 return out;
}
function impulse(ctx,seconds,decay){
 const n=Math.floor(ctx.sampleRate*seconds),buf=ctx.createBuffer(2,n,ctx.sampleRate);
 let seed=7;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
 for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<n;i++)d[i]=rnd()*Math.pow(1-i/n,decay);}
 return buf;
}
export function createMusicPlayer(ctx,destination){
 const out=ctx.createGain(),tone=ctx.createBiquadFilter();tone.type='lowpass';tone.frequency.value=18000;out.connect(tone);tone.connect(destination);
 const reverb=ctx.createConvolver();reverb.buffer=impulse(ctx,2.2,2.6);const wet=ctx.createGain();wet.gain.value=.34;reverb.connect(wet);wet.connect(out);
 const delay=ctx.createDelay(1),feedback=ctx.createGain(),echo=ctx.createGain(),damp=ctx.createBiquadFilter();
 feedback.gain.value=.34;echo.gain.value=.30;damp.type='lowpass';damp.frequency.value=3200;delay.connect(damp);damp.connect(feedback);feedback.connect(delay);damp.connect(echo);echo.connect(out);
 const noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);{const d=noise.getChannelData(0);let s=99;for(let i=0;i<d.length;i++){s=(Math.imul(s,1664525)+1013904223)>>>0;d[i]=s/2147483648-1;}}
 let song=null,name=null,step=0,next=0,intensity=0,channel=null;
 const gain=(value,dest)=>{const g=ctx.createGain();g.gain.value=value;g.connect(dest);return g;};
 function env(g,t,peak,attack,decay,sustain=.0001){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),t+attack);g.gain.exponentialRampToValueAtTime(Math.max(.0001,sustain),t+attack+decay);}
 function run(src,t,stop,nodes){src.start(t);src.stop(stop);src.onended=()=>{src.disconnect();for(const n of nodes)n.disconnect();};}
 function osc(type,hz,t,stop,dest,detune=0){const o=ctx.createOscillator();o.type=type;o.frequency.setValueAtTime(hz,t);o.detune.value=detune;o.connect(dest);return o;}
 function burst(t,length,type,freq,peak,dest,q=.7){const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noise;s.loop=true;f.type=type;f.frequency.value=freq;f.Q.value=q;s.connect(f);f.connect(g);g.connect(dest);env(g,t,peak,.002,length);run(s,t,t+length+.02,[f,g]);return g;}
 function play(e,t,dur,dry){
  // Melodic parts duck under the kick.
  const duck=dry.duck;
  if(e.type==='kick'){const g=gain(0,dry.drums),o=osc('sine',150,t,0,g);o.frequency.exponentialRampToValueAtTime(43,t+.13);env(g,t,.95*e.accent,.003,.30);run(o,t,t+.34,[g]);burst(t,.012,'highpass',2500,.18*e.accent,dry.drums);
   duck.gain.setValueAtTime(.48,t);duck.gain.linearRampToValueAtTime(1,t+.22);return;}
  if(e.type==='snare'){burst(t,.17,'bandpass',2100,.55*e.accent,dry.drums,.8);burst(t,.24,'highpass',5200,.16*e.accent,dry.verb);const g=gain(0,dry.drums),o=osc('triangle',196,t,0,g);o.frequency.exponentialRampToValueAtTime(130,t+.09);env(g,t,.34*e.accent,.002,.11);run(o,t,t+.14,[g]);return;}
  if(e.type==='hat'){burst(t,.035,'highpass',7800,.17*e.accent,dry.drums);return;}
  if(e.type==='open'){burst(t,.17,'highpass',6900,.12,dry.drums);return;}
  if(e.type==='crash'){burst(t,1.3,'highpass',4200,.20,dry.drums);burst(t,1.6,'bandpass',6500,.09,dry.verb);return;}
  if(e.type==='riser'){const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=gain(0,dry.verb),len=dur*e.length;s.buffer=noise;s.loop=true;f.type='bandpass';f.Q.value=1.4;f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(7000,t+len);s.connect(f);f.connect(g);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+len*.96);g.gain.linearRampToValueAtTime(0,t+len);run(s,t,t+len+.02,[f,g]);return;}
  const hz=midiHz(e.midi),len=dur*e.length;
  if(e.type==='bass'){const f=ctx.createBiquadFilter(),g=gain(0,duck);f.type='lowpass';f.Q.value=5;f.frequency.setValueAtTime(1400,t);f.frequency.exponentialRampToValueAtTime(180,t+len);f.connect(g);
   const a=osc('sawtooth',hz,t,0,f,-4),b=osc('square',hz,t,0,f,5),sg=gain(0,duck),s=osc('sine',hz,t,0,sg);env(g,t,.23,.006,len);env(sg,t,.30,.008,len);run(a,t,t+len+.05,[]);run(b,t,t+len+.05,[f,g]);run(s,t,t+len+.05,[sg]);return;}
  if(e.type==='pad'){const f=ctx.createBiquadFilter(),g=gain(0,duck),v=gain(.8,dry.verb);f.type='lowpass';f.frequency.setValueAtTime(900,t);f.frequency.linearRampToValueAtTime(2100,t+len*.5);f.frequency.linearRampToValueAtTime(1000,t+len);f.connect(g);g.connect(v);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.038,t+Math.min(.35,len*.3));g.gain.setValueAtTime(.038,t+len*.86);g.gain.linearRampToValueAtTime(0,t+len+.18);
   const a=osc('sawtooth',hz,t,0,f,-11),b=osc('sawtooth',hz,t,0,f,11);run(a,t,t+len+.2,[]);run(b,t,t+len+.2,[f,g,v]);return;}
  if(e.type==='arp'){const f=ctx.createBiquadFilter(),g=gain(0,duck),send=gain(.55,delay);f.type='lowpass';f.frequency.setValueAtTime(e.soft?2600:4200,t);f.frequency.exponentialRampToValueAtTime(700,t+.16);f.connect(g);g.connect(send);env(g,t,e.soft?.075:.055,.003,e.soft?.38:.14);const o=osc(e.soft?'triangle':'square',hz,t,0,f);run(o,t,t+.45,[f,g,send]);return;}
  if(e.type==='lead'){const f=ctx.createBiquadFilter(),g=gain(0,duck),send=gain(.45,delay),v=gain(.5,dry.verb);f.type='lowpass';f.frequency.value=e.soft?2300:4600;f.Q.value=1.2;f.connect(g);g.connect(send);g.connect(v);
   const peak=e.soft?.085:.092;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+.015);g.gain.linearRampToValueAtTime(peak*.7,t+len*.7);g.gain.linearRampToValueAtTime(0,t+len+.06);
   const lfo=ctx.createOscillator(),depth=ctx.createGain();lfo.frequency.value=5.4;depth.gain.setValueAtTime(0,t);depth.gain.linearRampToValueAtTime(14,t+Math.min(len,.5));lfo.connect(depth);
   const a=osc(e.soft?'triangle':'sawtooth',hz,t,0,f,-8),b=osc(e.soft?'sine':'square',hz,t,0,f,8);depth.connect(a.detune);depth.connect(b.detune);run(lfo,t,t+len+.1,[depth]);run(a,t,t+len+.1,[]);run(b,t,t+len+.1,[f,g,send,v]);}
 }
 function fadeOut(c,t){for(const g of [c.drums,c.verb,c.duck])g.gain.setTargetAtTime(0,t,.18);}
 return{
  output:out,
  get current(){return name;},
  setSong(value,at=ctx.currentTime){
   if(value===name)return;if(channel){fadeOut(channel,at);const old=channel;if(typeof setTimeout==='function'&&!ctx.startRendering)setTimeout(()=>{old.drums.disconnect();old.verb.disconnect();old.duck.disconnect();},2500);}
   name=value;song=value?SONGS[value]:null;step=0;next=at+.08;
   channel=song?{drums:gain(1,out),verb:gain(.7,reverb),duck:gain(1,out)}:null;
   if(song)delay.delayTime.setValueAtTime(60/song.bpm*.75,at);
  },
  setIntensity(v){intensity=v;},
  // Menu and pause states muffle the mix rather than stopping it.
  setMuffled(v,t=ctx.currentTime){tone.frequency.setTargetAtTime(v?750:18000,t,.12);},
  schedule(until){
   if(!song)return;
   // After a suspended tab, resume on the beat instead of replaying missed notes.
   if(next<ctx.currentTime-.25)next=ctx.currentTime+.05;
   const dur=60/(song.bpm*(intensity>.5&&name==='race'?1.035:1))/4;
   while(next<until){const t=next+(step%2?dur*song.swing:0);for(const e of stepEvents(song,step,intensity))play(e,Math.max(t,ctx.currentTime),dur,channel);next+=dur;step++;}
  }
 };
}
