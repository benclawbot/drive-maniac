// All sound is original and synthesised at run time: flat-six engine, tyres,
// coast ambience, race cues and the soundtrack in music.js.
import {createDrivetrain,stepDrivetrain,firingFrequency,IDLE_RPM,REDLINE_RPM} from './engine-model.js';
import {MAX_DRIVE_SPEED} from './physics.js';
import {createSoundtrack,SOUNDTRACK_NAME} from './soundtrack.js';
import {createGT3Bank} from './gt3-samples.js';
import {createMusicPlayer,midiHz} from './music.js';
import {normalizeMusicVolume,musicGain} from './music-volume.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function proximityGain(distance,range){const k=clamp(1-distance/range,0,1);return k*k;}

export function makeAudio({context=null}={}){
 let ctx=context,master,fxBus,ambBus,cueBus,musicBus,music,noiseBuffer,engine,gt3Bank,playerSample,rivals=[],layers={},timer=null;
 let enabled=true,musicEnabled=true,musicVolume=1,active=false,unlocked=false,weather='sun',impactTime=-1,kerbPhase=0,wildlife=0,popUntil=0,popNext=0,lastThrottle=0,waterfall=[],switchTimer=null,finished=false;
 const drivetrain=createDrivetrain(),soundtrack=createSoundtrack();
 let desiredSong='menu',musicSync=0,hidden=false;
 const gain=(value,dest)=>{const g=ctx.createGain();g.gain.value=value;if(dest)g.connect(dest);return g;};
 const filter=(type,freq,q=.7,dest)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;if(dest)f.connect(dest);return f;};
 const set=(param,value,tc=.05)=>param.setTargetAtTime(value,ctx.currentTime,tc);
 function loop(dest,rate=1){const s=ctx.createBufferSource();s.buffer=noiseBuffer;s.loop=true;s.playbackRate.value=rate;s.connect(dest);s.start(0,Math.random()*1.5);return s;}
 function release(src,nodes){src.onended=()=>{src.disconnect();for(const n of nodes)n.disconnect();};}
 // One-shot tone with a pitch glide.
 function blip({type='sine',from,to=from,length=.2,peak=.2,at=ctx.currentTime,dest=cueBus,attack=.004,pan=0}){
  const o=ctx.createOscillator(),g=gain(0),p=ctx.createStereoPanner();p.pan.value=pan;o.type=type;o.frequency.setValueAtTime(from,at);if(to!==from)o.frequency.exponentialRampToValueAtTime(to,at+length);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),at+attack);g.gain.exponentialRampToValueAtTime(.0001,at+length);o.connect(g);g.connect(p);p.connect(dest);release(o,[g,p]);o.start(at);o.stop(at+length+.02);
 }
 function burst({type='bandpass',freq,to=freq,q=.8,length=.2,peak=.2,at=ctx.currentTime,dest=fxBus,attack=.003,pan=0}){
  const s=ctx.createBufferSource(),f=filter(type,freq,q),g=gain(0),p=ctx.createStereoPanner();s.buffer=noiseBuffer;s.loop=true;p.pan.value=pan;f.frequency.setValueAtTime(freq,at);if(to!==freq)f.frequency.exponentialRampToValueAtTime(to,at+length);
  g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),at+attack);g.gain.exponentialRampToValueAtTime(.0001,at+length);s.connect(f);f.connect(g);g.connect(p);p.connect(dest);release(s,[f,g,p]);s.start(at,Math.random());s.stop(at+length+.02);
 }
 function engineVoice(dest){
  const harmonics=[0,1,.72,.52,.40,.24,.20,.13,.10,.07,.05],wave=ctx.createPeriodicWave(new Float32Array(harmonics.length),Float32Array.from(harmonics));
  const out=gain(0,dest),body=filter('peaking',520,1.2,out);body.gain.value=6;
  const low=filter('lowpass',900,.9,body),shaper=ctx.createWaveShaper(),curve=new Float32Array(1024);for(let i=0;i<curve.length;i++){const x=i/511.5-1;curve[i]=Math.tanh(x*2.6)*.72+x*x*.12-.04;}shaper.curve=curve;shaper.oversample='2x';shaper.connect(low);
  const drive=gain(.5,shaper),oscs=[[null,1,.55],['sawtooth',.5,.34],['square',1.5,.10],['sawtooth',2.01,.11]].map(([type,ratio,level])=>{const o=ctx.createOscillator(),g=gain(level,drive);if(type)o.type=type;else o.setPeriodicWave(wave);o.connect(g);o.start();return {o,g,ratio,level};});
  // Intake roar: noise chopped at the firing rate.
  const intake=gain(0,body),chop=gain(.5,intake),band=filter('bandpass',900,1.1,chop),lfo=ctx.createOscillator(),depth=gain(.5);lfo.type='sawtooth';lfo.connect(depth);depth.connect(chop.gain);lfo.start();loop(band);
  // Uneven combustion keeps the tone from sounding like a test signal.
  const jitterGain=gain(14),jitterLow=filter('lowpass',28,.7,jitterGain);loop(jitterLow,.6);for(const x of oscs)jitterGain.connect(x.o.detune);
  return {
   update(rpm,load,level,cut=false){
    const f=firingFrequency(rpm),n=(rpm-IDLE_RPM)/(REDLINE_RPM-IDLE_RPM);
    for(const x of oscs)set(x.o.frequency,f*x.ratio,.018);
    set(oscs[3].g.gain,.04+n*n*.22,.05);set(oscs[1].g.gain,.42-n*.2,.05);
    set(lfo.frequency,f*.5,.018);set(band.frequency,500+rpm*.42,.04);set(intake.gain,(.05+load*.20)*(.3+n),.05);
    set(drive.gain,.35+load*.75+n*.2,.04);set(low.frequency,480+n*2600+load*1900,.05);set(body.frequency,380+n*620,.06);
    set(out.gain,level,cut?.008:.023);
   },
   mute(){set(out.gain,0,.06);}
  };
 }
 function rivalVoice(){
  const pan=ctx.createStereoPanner(),g=gain(0),low=filter('lowpass',1500,1,g);g.connect(pan);pan.connect(fxBus);
  const oscs=[['sawtooth',1],['square',.5]].map(([type,ratio])=>{const o=ctx.createOscillator();o.type=type;const mix=gain(1,low);o.connect(mix);o.start();return {o,ratio,mix};});
  return {pan,g,low,oscs,box:createDrivetrain(),sample:gt3Bank.voice(low)};
 }
 function noiseLayer(dest,type,freq,q=.7,rate=1){const g=gain(0,dest),f=filter(type,freq,q,g);loop(f,rate);return {g,f};}
 function init(){
  if(master)return true;
  if(!ctx){const C=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);if(!C)return false;ctx=new C();}
  noiseBuffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);{const d=noiseBuffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-9;limiter.knee.value=6;limiter.ratio.value=8;limiter.attack.value=.004;limiter.release.value=.18;
  master=gain(.82,limiter);limiter.connect(ctx.destination);
  fxBus=gain(0,master);ambBus=gain(0,master);cueBus=gain(enabled?.9:0,master);musicBus=gain(musicGain(musicEnabled,active,musicVolume),master);
  music=createMusicPlayer(ctx,musicBus);
  engine=engineVoice(fxBus);gt3Bank=createGT3Bank(ctx);playerSample=gt3Bank.voice(fxBus);if(!context)void gt3Bank.preload().then(ok=>{if(typeof document!=='undefined')document.body.dataset.gt3Audio=ok?'recorded':'synthetic-fallback';});
  for(let i=0;i<3;i++)rivals.push(rivalVoice());
  layers.road=noiseLayer(fxBus,'lowpass',240,.8,.7);
  layers.wind=noiseLayer(fxBus,'bandpass',700,.5);
  layers.spray=noiseLayer(fxBus,'highpass',2600,.6);
  layers.crunch=noiseLayer(fxBus,'bandpass',1400,1.6,.28);
  layers.squealA=noiseLayer(fxBus,'bandpass',1050,11);
  layers.squealB=noiseLayer(fxBus,'bandpass',1580,14,1.13);
  {const g=gain(0,fxBus),f=filter('bandpass',1100,5,g),o=ctx.createOscillator(),l=ctx.createOscillator(),d=gain(55);o.type='sawtooth';o.frequency.value=930;l.frequency.value=11;l.connect(d);d.connect(o.frequency);o.connect(f);o.start();l.start();layers.howl={g,o};}
  layers.falls=noiseLayer(ambBus,'lowpass',1700,.5,.9);
  layers.ocean=noiseLayer(ambBus,'lowpass',420,.6,.5);
  layers.rain=noiseLayer(ambBus,'highpass',1900,.4,1.07);
  {const l=ctx.createOscillator(),d=gain(.016);l.frequency.value=.11;l.connect(d);d.connect(layers.ocean.g.gain);l.start();}
  return true;
 }
 function tick(){if(ctx&&music&&unlocked)music.schedule(ctx.currentTime+.25);}
 function begin(){if(!init())return false;unlocked=true;if(!context){ctx.resume?.().catch(()=>{});if(!timer&&typeof setInterval==='function')timer=setInterval(tick,60);}return true;}
 function mix(){
  if(!master)return;
  set(fxBus.gain,enabled&&active?.9:0,.08);set(ambBus.gain,enabled?(active?1:.55):0,.2);set(cueBus.gain,enabled?.9:0,.03);
  set(musicBus.gain,musicGain(musicEnabled,active,musicVolume),.08);
 }
 function syncMusic(){
  if(!music)return;
  const token=++musicSync;
  if(!desiredSong||hidden||!musicEnabled||!unlocked){soundtrack.pause();music.setSong(null);return;}
  if(soundtrack.failed){music.setSong(desiredSong);tick();return;}
  // The same recording plays uninterrupted between menu, countdown and race.
  // Fall back to the original score only if the authorized source is absent
  // or the device denies playback. No restart or second overlapping score.
  music.setSong(null);
  void soundtrack.play(ctx,musicBus).then(ok=>{if(token!==musicSync)return;if(!ok&&musicEnabled&&!hidden&&desiredSong){music.setSong(desiredSong);tick();}});
 }
 function song(name){clearTimeout(switchTimer);desiredSong=name;syncMusic();}
 function countdown(n){
  if(!ctx||!active)return;
  if(n>0){blip({type:'square',from:660,length:.22,peak:.11});blip({from:330,length:.25,peak:.13});}
  else{for(const hz of [880,1108,1318,1760])blip({type:'square',from:hz,length:.55,peak:.055});burst({freq:900,to:6000,length:.5,peak:.12,dest:cueBus});}
 }
 function chime(notes,spacing=.09,type='triangle',peak=.16){notes.forEach((n,i)=>{const at=ctx.currentTime+i*spacing;blip({type,from:midiHz(n),length:i===notes.length-1?.55:.18,peak,at});blip({from:midiHz(n+12),length:.16,peak:peak*.35,at});});}
 function hit(speed=4){
  if(!ctx||!active||ctx.currentTime-impactTime<.14)return;impactTime=ctx.currentTime;
  const k=clamp(speed/11,.15,1);
  blip({from:150,to:38,length:.22,peak:.5*k,dest:fxBus});burst({type:'lowpass',freq:1800,to:250,length:.20,peak:.55*k});
  if(k>.35){for(const [hz,i] of [[523,0],[811,1],[1297,2]])blip({type:'square',from:hz*(.94+Math.random()*.12),to:hz*.7,length:.09+i*.02,peak:.05*k,dest:fxBus});burst({type:'highpass',freq:3600,length:.3,peak:.14*k,at:ctx.currentTime+.02});}
 }
 // Race-simulation events for the player's car.
 function event(e,player,lapGoal=5){
  if(!ctx||!active)return;
  if(e.kind==='impact'){if(e.a===player||e.b===player)hit(e.speed);return;}
  if(e.id!==player)return;
  if(e.kind==='jump'){burst({freq:300,to:2600,q:1.2,length:.75,peak:.24,attack:.18});blip({type:'triangle',from:180,to:520,length:.5,peak:.07});}
  else if(e.kind==='landing'){const k=clamp((e.speed||0)/7,.35,1);blip({from:95,to:32,length:.34,peak:.65*k,dest:fxBus});burst({type:'lowpass',freq:950,to:120,length:.3,peak:.6*k});burst({freq:2400,q:3,length:.22,peak:.16*k,at:ctx.currentTime+.04});}
  else if(e.kind==='jump-miss'){burst({type:'lowpass',freq:3200,to:200,length:.9,peak:.5});blip({type:'sawtooth',from:420,to:70,length:.6,peak:.13});}
  else if(e.kind==='recovery'){chime([64,71],.08,'sine',.12);}
  else if(e.kind==='lap'&&e.lap<lapGoal){if(e.lap===lapGoal-1){chime([76,80,83,88,83,88],.11,'square',.09);music.setIntensity(1);}else chime([76,83],.1);}
 }
 function finish(place=1){
  if(!ctx)return;finished=true;active=false;song(null);engine.mute();playerSample?.mute();for(const r of rivals){set(r.g.gain,0);r.sample?.mute();}mix();
  if(place===1){chime([69,73,76,81],.13,'square',.11);for(const n of [69,73,76,81,85])blip({type:'sawtooth',from:midiHz(n),length:1.7,peak:.035,at:ctx.currentTime+.55,attack:.04});burst({type:'highpass',freq:5000,length:1.6,peak:.16,dest:cueBus,at:ctx.currentTime+.55});}
  else chime([69,72,76,74],.17,'triangle',.17);
  if(typeof setTimeout==='function'&&!context)switchTimer=setTimeout(()=>song('menu'),2600);
 }
 function ambience(c,dt){
  let near=Infinity;for(const p of waterfall)near=Math.min(near,Math.hypot(p[0]-c.x,p[1]-c.y,p[2]-c.z));
  set(layers.falls.g.gain,.20*proximityGain(near,48),.2);
  set(layers.ocean.g.gain,weather==='rain'?.055:.035,.4);
  set(layers.rain.g.gain,weather==='rain'?.11:0,.4);
  wildlife-=dt;if(wildlife>0||!enabled)return;
  const pan=Math.random()*1.6-.8,at=ctx.currentTime;
  if(weather==='sun'){wildlife=1.4+Math.random()*4;const base=2300+Math.random()*1700,count=2+Math.floor(Math.random()*4);for(let i=0;i<count;i++)blip({from:base*(1+.08*i),to:base*(1.25+Math.random()*.2),length:.07,peak:.035,at:at+i*.11,pan,dest:ambBus});}
  else if(weather==='night'){wildlife=.55+Math.random()*.7;for(let i=0;i<5;i++)blip({from:4550,length:.022,peak:.022,at:at+i*.038,pan,dest:ambBus});}
  else if(weather==='snow'){wildlife=3+Math.random()*3;burst({freq:420,to:780,q:2.5,length:2.6,peak:.09,attack:1.1,pan,dest:ambBus});}
  else{wildlife=9+Math.random()*14;burst({type:'lowpass',freq:240,to:55,length:2.8,peak:.55,attack:.12,pan,dest:ambBus});}
 }
 function update(c,inp={},value='sun',{dt=1/60,cars=null,playerIndex=0,right=null,countdown:count=0,halfWidth=Infinity}={}){
  weather=value;if(!master||!active)return;
  const speed=Math.hypot(c.vx,c.vz),throttle=count>0?(inp.throttle||0):Math.max(inp.throttle||0,0),grounded=!c.air,fast=clamp(speed/MAX_DRIVE_SPEED,0,1);
  const shift=stepDrivetrain(drivetrain,{speed,throttle,neutral:count>0,air:c.air},dt);
  const load=drivetrain.cut>0?0:throttle;
  const cutting=drivetrain.cut>0,level=cutting?.024:.085+load*.055+(drivetrain.rpm/REDLINE_RPM)*.025;
  const real=playerSample?.update(drivetrain.rpm,level*(2.6+load*.95),cutting);
  engine.update(drivetrain.rpm,load,level*(real?.32:1),cutting);
  if(shift){
   // Short ignition crack, gearbox thud and lever clack, not a long cartoon beep.
   burst({type:'bandpass',freq:shift>0?1550:2100,to:680,q:1.1,length:.064,peak:shift>0?.39:.24});
   burst({type:'highpass',freq:3500,length:.028,peak:.12,at:ctx.currentTime+.012});
   blip({type:'sine',from:135,to:51,length:.085,peak:shift>0?.23:.13,dest:fxBus});
   if(shift>0&&throttle>.65)burst({type:'lowpass',freq:1500,to:270,length:.075,peak:.24,at:ctx.currentTime+.038});
  }
  // Overrun crackle after lifting off at high revs.
  if(lastThrottle>.6&&throttle<.2&&drivetrain.rpm>4800){popUntil=ctx.currentTime+.55;popNext=ctx.currentTime+.05;}
  lastThrottle=throttle;
  if(ctx.currentTime<popUntil&&ctx.currentTime>=popNext){popNext=ctx.currentTime+.04+Math.random()*.12;burst({freq:500+Math.random()*900,q:1.4,length:.05,peak:.22+Math.random()*.14});}
  const slide=grounded?clamp(((c.slip||0)-.085)*3.6,0,1)*clamp((speed-3)/7,0,1):0;
  const wet=weather==='rain',snow=weather==='snow',dry=wet?.18:snow?0:1;
  set(layers.squealA.g.gain,slide*.62*dry);set(layers.squealB.g.gain,slide*.45*dry);set(layers.howl.g.gain,slide*slide*.028*dry);set(layers.howl.o.frequency,880+fast*260+slide*90);
  set(layers.road.g.gain,grounded?fast*(snow?.08:.16):0);
  set(layers.wind.g.gain,fast*fast*.13+(c.air?.09:0));set(layers.wind.f.frequency,450+fast*1400);
  set(layers.spray.g.gain,wet&&grounded?fast*.11+slide*.14:0);
  set(layers.crunch.g.gain,snow&&grounded?fast*.34+slide*.35:0);
  // Kerb teeth thump at a rate set by road speed.
  if(grounded&&speed>2&&Math.abs(c.lateral||0)>halfWidth-1.35){kerbPhase+=speed*dt/1.1;if(kerbPhase>=1){kerbPhase%=1;blip({type:'triangle',from:105,to:60,length:.055,peak:.24,dest:fxBus});}}
  const others=cars?cars.filter(o=>o.id!==playerIndex&&!o.finished).map(o=>({o,d:Math.hypot(o.x-c.x,o.y-c.y,o.z-c.z)})).sort((a,b)=>a.d-b.d):[];
  rivals.forEach((voice,i)=>{
   const n=others[i];if(!n){set(voice.g.gain,0);voice.sample?.mute();return;}
   const {o,d}=n,v=Math.hypot(o.vx,o.vz);stepDrivetrain(voice.box,{speed:v,throttle:.8,air:o.air},dt);
   const ux=(o.x-c.x)/(d||1),uz=(o.z-c.z)/(d||1),closing=((c.vx-o.vx)*ux+(c.vz-o.vz)*uz),doppler=clamp(1+closing/90,.82,1.22),f=firingFrequency(voice.box.rpm)*doppler*(.96+i*.035);
   const real=voice.sample?.update(voice.box.rpm,voice.box.cut>0?.15:1.05,voice.box.cut>0,doppler);
   for(const x of voice.oscs){set(x.o.frequency,f*x.ratio,.04);set(x.mix.gain,real?.20:1,.06);}
   set(voice.low.frequency,600+1900*proximityGain(d,30),.08);set(voice.g.gain,.055*proximityGain(d,26),.08);
   set(voice.pan.pan,clamp(right?(ux*right.x+uz*right.z)*.85:0,-1,1),.08);
  });
  ambience(c,dt);
 }
 return{
  // Browsers only allow sound after a gesture; the menu calls this on first touch.
  unlock(){if(unlocked){if(!soundtrack.failed&&!soundtrack.playing&&musicEnabled)syncMusic();return;}if(begin()){mix();if(!active)song('menu');}},
  start(fresh=true){
   if(!begin())return;active=true;
   if(fresh||finished){finished=false;Object.assign(drivetrain,createDrivetrain());music.setIntensity(0);music.setSong(null);}
   music.setMuffled(false);song('race');mix();
  },
  pause(){active=false;if(!master)return;if(music.current==='race')music.setMuffled(true);engine.mute();playerSample?.mute();for(const r of rivals){set(r.g.gain,0);r.sample?.mute();}mix();},
  menu(){active=false;finished=false;if(!master)return;music.setMuffled(false);music.setIntensity(0);song('menu');engine.mute();playerSample?.mute();for(const r of rivals){set(r.g.gain,0);r.sample?.mute();}mix();},
  suspend(){hidden=true;musicSync++;soundtrack.pause();ctx?.suspend?.().catch(()=>{});},
  resume(){hidden=false;if(unlocked){ctx?.resume?.().catch(()=>{});syncMusic();}},
  setEnabled(v){enabled=v;mix();},
  setMusicEnabled(v){musicEnabled=v;mix();syncMusic();},
  setMusicVolume(v){musicVolume=normalizeMusicVolume(v);if(master)set(musicBus.gain,musicGain(musicEnabled,active,musicVolume),.06);},
  setWaterfall(paths=[]){waterfall=paths.flat();},
  click(){if(ctx&&unlocked)blip({type:'triangle',from:520,to:880,length:.07,peak:.09});},
  update,event,hit,countdown,finish,tick,
  get state(){return {unlocked,active,enabled,musicEnabled,musicVolume,song:soundtrack.playing?SOUNDTRACK_NAME:music?.current??null,soundtrackTime:soundtrack.time,gear:drivetrain.gear+1,rpm:Math.round(drivetrain.rpm),context:ctx?.state??null};}
 };
}
