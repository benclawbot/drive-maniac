// All sound is original and synthesised at run time: flat-six engine, tyres,
// coast ambience, race cues and the soundtrack in music.js.
import {createDrivetrain,stepDrivetrain,firingFrequency,IDLE_RPM,REDLINE_RPM} from './engine-model.js';
import {MAX_DRIVE_SPEED} from './physics.js';
import {createSoundtrack,SOUNDTRACK_NAME} from './soundtrack.js';
import {createGT3Bank} from './gt3-samples.js';
import {createMusicPlayer,midiHz} from './music.js';
import {normalizeMusicVolume,musicGain} from './music-volume.js';
import {feedbackSurface,contactMix,contactTexture,soundAt,assignRivalVoices,impactCharacter} from './race-feedback.js';
import {hazardCue} from './circuit-hazards.js';
import {raceSurfaceKind,mixedContactAudio} from './circuit-surfaces.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function proximityGain(distance,range){const k=clamp(1-distance/range,0,1);return k*k;}

export function makeAudio({context=null}={}){
 let ctx=context,master,fxBus,ambBus,cueBus,musicBus,music,noiseBuffer,engine,gt3Bank,gt3Preload=null,playerSample,rivals=[],layers={},timer=null;
 let enabled=true,musicEnabled=true,musicVolume=1,active=false,unlocked=false,weather='sun',surfaceKind='asphalt',biomeKind='cascade',impactTime=-1,remoteImpactTime=-1,kerbPhase=0,rivalClock=0,wildlife=0,popUntil=0,popNext=0,lastThrottle=0,waterfall=[],switchTimer=null,finished=false;
 const drivetrain=createDrivetrain(),soundtrack=createSoundtrack();
 let desiredSong='menu',musicSync=0,hidden=false;
 const gain=(value,dest)=>{const g=ctx.createGain();g.gain.value=value;if(dest)g.connect(dest);return g;};
 const filter=(type,freq,q=.7,dest)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;if(dest)f.connect(dest);return f;};
 const set=(param,value,tc=.05)=>param.setTargetAtTime(value,ctx.currentTime,tc);
 function loop(dest,rate=1,buffer=noiseBuffer){const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.playbackRate.value=rate;s.connect(dest);s.start(0,Math.random()*1.5);return s;}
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
  const tire=noiseLayer(low,'bandpass',1250,.7,1.15);
  return {id:null,pan,g,low,oscs,tire,box:createDrivetrain(),sample:gt3Bank.voice(low)};
 }
 function noiseLayer(dest,type,freq,q=.7,rate=1,buffer=noiseBuffer){const g=gain(0,dest),f=filter(type,freq,q,g),source=loop(f,rate,buffer);return {g,f,source};}
 function granularBuffer(kind){const data=contactTexture(kind,ctx.sampleRate),b=ctx.createBuffer(1,data.length,ctx.sampleRate);b.getChannelData(0).set(data);return b;}
 function init(){
  if(master)return true;
  if(!ctx){const C=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);if(!C)return false;ctx=new C();}
  noiseBuffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);{const d=noiseBuffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-9;limiter.knee.value=6;limiter.ratio.value=8;limiter.attack.value=.004;limiter.release.value=.18;
  master=gain(.82,limiter);limiter.connect(ctx.destination);
  fxBus=gain(0,master);ambBus=gain(0,master);cueBus=gain(enabled?.9:0,master);musicBus=gain(musicGain(musicEnabled,active,musicVolume),master);
  music=createMusicPlayer(ctx,musicBus);
  engine=engineVoice(fxBus);gt3Bank=createGT3Bank(ctx);playerSample=gt3Bank.voice(fxBus);if(!context)gt3Preload=gt3Bank.preload().then(ok=>{if(typeof document!=='undefined')document.body.dataset.gt3Audio=ok?'recorded':'synthetic-fallback';return ok;});
  for(let i=0;i<3;i++)rivals.push(rivalVoice());
  layers.road=noiseLayer(fxBus,'lowpass',240,.8,.7);
  layers.wind=noiseLayer(fxBus,'bandpass',700,.5);
  layers.spray=noiseLayer(fxBus,'highpass',2600,.6);
  layers.crunch=noiseLayer(fxBus,'bandpass',780,.8,.9,granularBuffer('snow'));
  layers.gravel=noiseLayer(fxBus,'bandpass',2100,.8,.9,granularBuffer('gravel'));
  layers.splashes=noiseLayer(fxBus,'bandpass',1150,.6,.9,granularBuffer('water'));
  layers.scrape=noiseLayer(fxBus,'bandpass',2050,1.9,1.1);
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
 function hit(speed=4,{pan=0,level=1,remote=false,surface=surfaceKind}={}){
  if(!ctx||!active||!enabled||level<.015)return;
  if(remote){if(ctx.currentTime-remoteImpactTime<.12)return;remoteImpactTime=ctx.currentTime;}
  else {if(ctx.currentTime-impactTime<.10)return;impactTime=ctx.currentTime;}
  const a=impactCharacter(speed,{level,remote,surface}),at=ctx.currentTime;
  // Layer a sub-bass chassis impulse, short body-panel crunch and a
  // rapidly decaying mechanical rattle. Spectral balance follows force.
  blip({from:128,to:39,length:.10+a.force*.18,peak:a.thud*.80,dest:fxBus,at,pan});
  burst({type:'lowpass',freq:1300+a.force*1700,to:170,length:a.decay,peak:a.thud*.76,at,pan});
  burst({type:'bandpass',freq:1630+a.force*950,to:720,q:1.1,length:.050+a.force*.035,peak:a.crack,at,pan});
  if(a.heavy>.10){
   for(const [hz,i] of [[413,0],[741,1],[1157,2]])blip({from:hz*(.95+Math.random()*.10),to:hz*.94,length:.085+i*.038,peak:a.ring*(1-.18*i),dest:fxBus,at:at+i*.013,attack:.0015,pan});
   burst({type:'highpass',freq:3700,length:.08+a.heavy*.13,peak:a.crack*.58,at:at+.016,pan});
   if(a.loose)burst({type:'bandpass',freq:2300,to:970,length:.19,peak:a.crack*.31,at:at+.025,pan});
  }
 }
 // Position simulation cues at their source, including pickups and weapon impacts.
 // Relative position makes nearby opponent-on-opponent contacts audible while
 // a collision across the circuit is silent.
 function event(e,player,lapGoal=5,{cars=null,right=null,weather:value=weather,gravel=false,surface=null,track=null}={}){
  if(!ctx||!active||!enabled)return;
  const listener=cars?.[player],contactCar=cars?.[e.id??e.a]??listener,cue=hazardCue(track,contactCar,0);
  const actualSurface=surface||(cue?.active?cue.kind:null),kind=track&&contactCar?raceSurfaceKind(track,contactCar,value,actualSurface):actualSurface?feedbackSurface(value,gravel,actualSurface):(cars?feedbackSurface(value,gravel):surfaceKind);
  if(['boost','pickup','fire','shot','hit'].includes(e.kind)){
   const {gain:level,pan}=soundAt(listener,e,right,e.kind==='hit'?52:32);
   if(level<.012)return;
   const rumble=(from,to,length,peak)=>blip({from,to,length,peak:peak*level,pan,dest:fxBus});
   const noise=(freq,to,length,peak,type='bandpass',attack=.003)=>burst({freq,to,length,peak:peak*level,pan,type,attack});
   if(e.kind==='boost'){
    rumble(155,46,.46,.32);noise(290,3100,1.7,.54,'bandpass',.1);noise(4500,630,.39,.25,'highpass');
   }else if(e.kind==='pickup'){
    noise(5500,340,.24,.39);rumble(540,1510,.21,.11);
   }else if(e.kind==='fire'){
    if(e.weapon==='missile'){noise(3300,320,.8,.55);rumble(340,80,.46,.16);}
    if(e.weapon==='oil')noise(830,120,.4,.55);
   }else if(e.kind==='shot'){
    noise(2800,410,.085,.48);rumble(185,65,.09,.24);
   }else if(e.weapon==='oil'){
    noise(2200,670,.86,.47,'bandpass',.07);rumble(630,220,.59,.13);
   }else{
    const size=e.weapon==='missile'?1:.65;
    rumble(144,32,.63*size,.79*size);
    noise(2850,120,.85*size,.87*size,'lowpass');noise(4100,900,.31,.44);
    noise(520,80,1.14*size,.56,'lowpass',.036);
   }
   return;
  }
  if(e.kind==='impact'){
   const own=e.a===player||e.b===player;
   if(own){const other=cars?.[e.a===player?e.b:e.a];const spatial=soundAt(listener,other,right);hit(e.speed,{pan:spatial.pan*.55,surface:kind});}
   else if(listener){const a=cars[e.a],b=cars[e.b];if(a&&b){const source={x:(a.x+b.x)*.5,y:((a.y||0)+(b.y||0))*.5,z:(a.z+b.z)*.5};const spatial=soundAt(listener,source,right,26);hit(e.speed,{level:spatial.gain,pan:spatial.pan,remote:true,surface:kind});}}
   return;
  }
  if(e.id!==player)return;
  const wet=kind==='wet'||kind==='mud',snow=kind==='snow'||kind==='ice',grit=kind==='gravel'||kind==='mud'||kind==='grass';
  if(e.kind==='jump'){
   // Suspension unloading and tyre contact release, followed by air rush.
   const k=clamp((e.speed||0)/MAX_DRIVE_SPEED,0,1);
   burst({type:'lowpass',freq:950,to:330,q:.8,length:.105,peak:.17+k*.16});
   blip({from:116,to:48,length:.10,peak:.09+k*.12,dest:fxBus});
   burst({freq:410,to:1600,q:.65,length:.38+k*.32,peak:.12+k*.13,attack:.055});
  }
  else if(e.kind==='landing'){
   const k=clamp((e.speed||0)/7,.10,1);
   blip({from:100,to:31,length:.18+k*.16,peak:.28+.46*k,dest:fxBus});
   burst({type:'lowpass',freq:880+400*k,to:130,length:.16+k*.12,peak:.22+.46*k});
   burst({freq:wet?2250:snow?650:grit?1740:1350,to:wet?730:snow?280:700,q:.85,length:.19+k*.13,peak:(.14+.26*k),at:ctx.currentTime+.018});
   // A smaller rebound follows the first suspension bottom-out.
   burst({type:'lowpass',freq:760,to:120,length:.11,peak:.09+k*.10,at:ctx.currentTime+.063});
  }
  else if(e.kind==='jump-miss'){
   burst({type:'lowpass',freq:2500,to:150,length:.52,peak:.42});
   blip({from:91,to:30,length:.31,peak:.32,dest:fxBus});
  }
  else if(e.kind==='recovery'){chime([64,71],.08,'sine',.12);}
  else if(e.kind==='lap'&&e.lap<lapGoal){if(e.lap===lapGoal-1){chime([76,80,83,88,83,88],.11,'square',.09);music.setIntensity(1);}else chime([76,83],.1);}
 }
 function firework(index){
  if(!ctx||!enabled||!finished)return;
  const pan=index%2?.53:-.53;
  blip({from:112,to:38,length:.26,peak:.23,pan,dest:cueBus});
  burst({type:'lowpass',freq:2600,to:170,length:.46,peak:.28,pan,dest:cueBus});
  burst({type:'highpass',freq:4100,length:.59,peak:.11,pan,dest:cueBus,attack:.06});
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
  set(layers.ocean.g.gain,['cascade','docks','island'].includes(biomeKind)?(weather==='rain'?.055:.035):0,.4);
  set(layers.rain.g.gain,weather==='rain'?.11:0,.4);
  wildlife-=dt;if(wildlife>0||!enabled)return;
  const pan=Math.random()*1.6-.8,at=ctx.currentTime;
  if(biomeKind==='neon'||biomeKind==='docks'){wildlife=3+Math.random()*4;burst({freq:180,to:360,q:.6,length:1.5,peak:.035,attack:.55,pan,dest:ambBus});}
  else if(biomeKind==='canyon'&&weather==='sun'){wildlife=3.5+Math.random()*5;burst({freq:340,to:720,q:.65,length:2.5,peak:.065,attack:.7,pan,dest:ambBus});}
  else if(weather==='sun'){wildlife=1.4+Math.random()*4;const base=2300+Math.random()*1700,count=2+Math.floor(Math.random()*4);for(let i=0;i<count;i++)blip({from:base*(1+.08*i),to:base*(1.25+Math.random()*.2),length:.07,peak:.035,at:at+i*.11,pan,dest:ambBus});}
  else if(weather==='night'){wildlife=.55+Math.random()*.7;for(let i=0;i<5;i++)blip({from:4550,length:.022,peak:.022,at:at+i*.038,pan,dest:ambBus});}
  else if(weather==='snow'){wildlife=3+Math.random()*3;burst({freq:420,to:780,q:2.5,length:2.6,peak:.09,attack:1.1,pan,dest:ambBus});}
  else{wildlife=9+Math.random()*14;burst({type:'lowpass',freq:240,to:55,length:2.8,peak:.55,attack:.12,pan,dest:ambBus});}
 }
 function update(c,inp={},value='sun',{dt=1/60,cars=null,playerIndex=0,right=null,countdown:count=0,halfWidth=Infinity,gravel=false,surface=null,biome='cascade',track=null}={}){
  const cue=hazardCue(track,c,0),surfaceOverride=surface||(cue?.active?cue.kind:null);weather=value;surfaceKind=track?raceSurfaceKind(track,c,value,surfaceOverride):feedbackSurface(value,gravel,surfaceOverride);biomeKind=track?.biome??biome;if(!master||!active)return;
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
  const touchesKerb=Boolean(c.curbContact&&Math.abs(c.lateral||0)>halfWidth-1.15);
  const contactArgs={speed,slip:c.slip||0,brake:inp.brake||0,handbrake:inp.handbrake||0,grounded,surface:surfaceKind,curbContact:touchesKerb,speedLimit:MAX_DRIVE_SPEED};
  const contact=track?mixedContactAudio(track,c,value,surfaceOverride,contactArgs):contactMix(contactArgs);
  set(layers.squealA.g.gain,contact.squeal*.85,.035);set(layers.squealB.g.gain,contact.squeal*.62,.041);set(layers.howl.g.gain,contact.squeal*contact.squeal*.14,.055);
  set(layers.squealA.f.frequency,contact.squealPitch,.07);set(layers.squealB.f.frequency,contact.squealPitch*1.51,.09);set(layers.howl.o.frequency,contact.squealPitch*.91);
  set(layers.road.g.gain,contact.rolling,.09);set(layers.road.f.frequency,contact.pitchFilter,.1);
  set(layers.wind.g.gain,contact.wind,.12);set(layers.wind.f.frequency,450+fast*1400,.09);
  set(layers.spray.g.gain,contact.spray*.65,.055);set(layers.splashes.g.gain,contact.spray*1.45,.06);
  set(layers.crunch.g.gain,contact.crunch*1.12,.055);set(layers.gravel.g.gain,contact.grains*1.24,.055);
  for(const k of ['gravel','crunch','splashes'])set(layers[k].source.playbackRate,contact.grainRate,.11);
  const edgeSign=Math.sign(c.lateral||0),edgePan=edgeSign*.5;
  set(layers.scrape.g.gain,contact.scrape,.035);
  // The constrained road boundary provides an actual contact flag: no
  // artificial scraping/rumble simply because the car is close to the edge.
  if(grounded&&speed>2&&touchesKerb){kerbPhase+=speed*dt/.85;if(kerbPhase>=1){kerbPhase%=1;blip({from:108,to:53,length:.060,peak:.09+fast*.16,dest:fxBus,pan:edgePan});burst({type:'bandpass',freq:650+fast*650,to:310,length:.065,peak:.08+fast*.14,pan:edgePan});}}else kerbPhase=0;
  const others=cars?cars.filter(o=>o.id!==playerIndex&&!o.finished).map(o=>({o,d:Math.hypot(o.x-c.x,(o.y||0)-(c.y||0),o.z-c.z)})).sort((a,b)=>a.d-b.d):[];
  rivalClock-=dt;if(rivalClock<=0){rivalClock=.15;const ids=assignRivalVoices(rivals.map(v=>v.id),others);rivals.forEach((voice,i)=>{if(voice.id!==ids[i]){voice.id=ids[i];const rival=others.find(n=>n.o.id===voice.id);if(rival){Object.assign(voice.box,createDrivetrain());stepDrivetrain(voice.box,{speed:Math.hypot(rival.o.vx,rival.o.vz),throttle:.8},1/60);}}});}
  rivals.forEach((voice,i)=>{
   const n=others.find(row=>row.o.id===voice.id);if(!n){set(voice.g.gain,0);voice.sample?.mute();return;}
   const {o}=n,v=Math.hypot(o.vx,o.vz),spatial=soundAt(c,o,right,36);
   stepDrivetrain(voice.box,{speed:v,throttle:.8,air:o.air},dt);
   const f=firingFrequency(voice.box.rpm)*spatial.doppler*(.985+(o.id%5)*.009);
   const real=voice.sample?.update(voice.box.rpm,voice.box.cut>0?.15:1.05,voice.box.cut>0,spatial.doppler);
   for(const x of voice.oscs){set(x.o.frequency,f*x.ratio,.04);set(x.mix.gain,real?.20:1,.06);}
   const rivalCue=hazardCue(track,o,0),rivalOverride=rivalCue?.active?rivalCue.kind:null,rivalMaterial=track?raceSurfaceKind(track,o,value,rivalOverride):surfaceKind;
   const rivalArgs={speed:v,slip:o.slip||0,grounded:!o.air,surface:rivalMaterial,speedLimit:MAX_DRIVE_SPEED};
   const rivalContact=track?mixedContactAudio(track,o,value,rivalOverride,rivalArgs):contactMix(rivalArgs);
   set(voice.tire.g.gain,rivalContact.rolling*.55+rivalContact.squeal*.35+rivalContact.grains*.32+rivalContact.crunch*.23+rivalContact.spray*.26,.075);
   set(voice.tire.f.frequency,rivalMaterial==='snow'?700:rivalMaterial==='gravel'?2100:1400,.1);
   set(voice.low.frequency,spatial.filter,.08);set(voice.g.gain,.083*spatial.gain,.09);set(voice.pan.pan,spatial.pan,.055);
  });
  ambience(c,dt);
 }
 return{
  // Build the muted graph and start local sample decoding under the loading cover.
  // Do not resume audio, unlock autoplay, or play music here.
  async prepare(){try{if(!init())return false;return gt3Preload?await gt3Preload:true;}catch{
   // Some browsers refuse AudioContext creation before interaction. Roll
   // back a partial internal graph so the subsequent trusted gesture can retry.
   if(!context){try{void ctx?.close?.().catch?.(()=>{});}catch{}ctx=null;master=fxBus=ambBus=cueBus=musicBus=music=noiseBuffer=engine=gt3Bank=playerSample=null;gt3Preload=null;rivals=[];layers={};}
   return false;
  }},
  // Browsers only allow sound after a gesture; the menu calls this on first touch.
  unlock(){if(unlocked){if(ctx?.state==='suspended')ctx.resume?.().catch(()=>{});if(!soundtrack.failed&&!soundtrack.playing&&musicEnabled)syncMusic();return;}if(begin()){mix();if(!active)song('menu');}},
  start(fresh=true){
   if(!begin())return;active=true;
   if(fresh||finished){finished=false;Object.assign(drivetrain,createDrivetrain());for(const voice of rivals){voice.id=null;Object.assign(voice.box,createDrivetrain());}rivalClock=kerbPhase=0;music.setIntensity(0);music.setSong(null);}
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
  update,event,hit,countdown,finish,firework,tick,
  get state(){return {unlocked,active,enabled,musicEnabled,musicVolume,surface:surfaceKind,song:soundtrack.playing?SOUNDTRACK_NAME:music?.current??null,soundtrackTime:soundtrack.time,gear:drivetrain.gear+1,rpm:Math.round(drivetrain.rpm),context:ctx?.state??null};}
 };
}
