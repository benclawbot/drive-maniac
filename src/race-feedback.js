// Deterministic contact-dependent control signals for the original SFX engine.
// No music, imported sounds, physics changes, or additional render passes.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const nonnegative=v=>Math.max(0,Number.isFinite(v)?v:0);
export function feedbackSurface(weather='sun',gravel=false,surface){
 // Zone overrides describe the actual contact patch; ice uses the hard snow
 // family but only a little loose material, mud and grass retain grit.
 const names={tarmac:'asphalt',road:'asphalt',dry:'asphalt',asphalt:'asphalt',concrete:'asphalt',gravel:'gravel',dirt:'gravel',sand:'gravel',shale:'gravel',grit:'gravel',petals:'grass',leaves:'grass',earth:'mud',steel:'wet','sea-spray':'wet',grass:'grass',snow:'snow',ice:'ice',slush:'snow',wet:'wet',puddle:'wet',water:'wet',mud:'mud'};
 if(surface&&Object.hasOwn(names,surface))return names[surface];
 return weather==='snow'?'snow':weather==='rain'?(gravel?'mud':'wet'):gravel?'gravel':'asphalt';
}
export function contactMix({speed=0,slip=0,brake=0,handbrake=0,grounded=true,surface='asphalt',curbContact=false,speedLimit=24}={}){
 const fast=clamp(nonnegative(speed)/speedLimit),roll=grounded?clamp((speed-0.6)/5):0;
 const slide=roll*clamp((Math.abs(slip)-.035)*2.85+clamp(handbrake)*.26+clamp(brake)*.10);
 const grit=surface==='gravel'||surface==='mud'||surface==='grass',snow=surface==='snow'||surface==='ice',wet=surface==='wet'||surface==='mud';
 const rubber=grit?.10:snow?(surface==='ice'?.12:.025):wet?.26:1;
 const roughness=grit?(surface==='grass'?.22:surface==='mud'?.29:.39):snow?(surface==='ice'?.095:.33):wet?.19:.14;
 return {
  rolling:roll*fast*roughness,
  squeal:slide*rubber*(.24+.46*fast),
  squealPitch:720+fast*440+slide*240,
  grains:grit?roll*(.19*fast+.33*slide)*(surface==='grass'?.57:surface==='mud'?.72:1):0,
  crunch:snow?roll*(.26*fast+.26*slide)*(surface==='ice'?.17:1):0,
  spray:wet?roll*(fast*.20+slide*.16)*(surface==='mud'?.72:1):0,
  scrape:curbContact?roll*(.025+.22*fast):0,
  wind:fast*fast*.15+(grounded?0:.13),
  grainRate:.55+fast*1.2,
  pitchFilter:300+700*fast
 };
}
export function soundAt(listener,source,right=null,range=36){
 if(!listener||!source)return {distance:0,pan:0,gain:1,doppler:1,filter:3600};
 const dx=source.x-listener.x,dy=(source.y||0)-(listener.y||0),dz=source.z-listener.z,d=Math.hypot(dx,dy,dz),l=Math.max(.01,d),ux=dx/l,uz=dz/l;
 // Radial relative velocity, not world axes or whether the car is turning.
 // Miniature scene exaggerates a physical Doppler effect mildly for clarity.
 const approach=((listener.vx||0)-(source.vx||0))*ux+((listener.vz||0)-(source.vz||0))*uz;
 const pan=clamp(right?(ux*right.x+uz*right.z)*.95:0,-.95,.95);
 const k=clamp(1-d/range),gain=k*k*(.85+.15/(1+d*.10));
 return {distance:d,pan,gain,doppler:clamp(156/(156-clamp(approach,-36,36)),.82,1.24),filter:680+3100*k*k};
}
export function assignRivalVoices(ids,nearby,range=36){
 // Keep each sample voice attached to one car until another is substantially
 // closer. Swapping by raw sorted index caused the same audio voice/gear to
 // jump between cars whenever distances crossed.
 const available=nearby.filter(n=>n.d<range).slice().sort((a,b)=>a.d-b.d||a.o.id-b.o.id);
 const byId=new Map(available.map(n=>[n.o.id,n]));
 const used=new Set(),chosen=ids.map(id=>{if(byId.has(id)&&!used.has(id)){used.add(id);return id;}return null;});
 for(let i=0;i<chosen.length;i++){
  const best=available.find(n=>!used.has(n.o.id));if(!best)break;
  if(chosen[i]===null){chosen[i]=best.o.id;used.add(best.o.id);}
 }
 // At most one displacement each update; 26% hysteresis plus 2 m margin.
 const next=available.find(n=>!used.has(n.o.id));
 if(next){let worst=-1,d=0;for(let i=0;i<chosen.length;i++){const n=byId.get(chosen[i]);if(n&&n.d>d){d=n.d;worst=i;}}if(worst>=0&&next.d<d*.74-2)chosen[worst]=next.o.id;}
 return chosen;
}

// Cyclic granular texture for physically different tyre-contact materials.
// Seeded pseudo-random crackle with finite resonator decay; no music.
export function contactTexture(kind,sampleRate,length=1.6){
 const n=Math.max(1,Math.floor(sampleRate*length)),out=new Float32Array(n);
 let seed=kind==='gravel'?2987:kind==='snow'?7119:9161;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 // Grain duration and resonant frequencies (Hz) create the surface identity.
 const gravel=kind==='gravel',snow=kind==='snow',count=Math.round(length*(gravel?103:snow?151:59));
 for(let j=0;j<count;j++){
  const start=Math.floor(rnd()*n),dur=Math.max(1,Math.round(sampleRate*(gravel?.008+rnd()*.019:snow?.018+rnd()*.042:.014+rnd()*.045)));
  const f1=gravel?650+rnd()*2200:snow?170+rnd()*520:340+rnd()*800;
  const f2=f1*(1.23+rnd()*.56),amplitude=(.1+.9*rnd())*(gravel?1:snow?.70:.66);
  let smooth=0;
  for(let i=0;i<dur;i++){
   const t=i/Math.max(1,dur-1),p=i/sampleRate,env=Math.sin(Math.PI*t)**.44*Math.exp(-t*(gravel?6.4:snow?3.8:2.5));
   smooth+=(rnd()*2-1-smooth)*(gravel?.78:snow?.15:.23);
   const resonance=Math.sin(2*Math.PI*p*f1)*.46+Math.sin(2*Math.PI*p*f2)*.16;
   out[(start+i)%n]+=env*amplitude*(smooth*(gravel?.58:snow?.96:.52)+resonance);
  }
 }
 // Gain-normalise, but preserve the sparse impact envelope. Circular grain
 // indexing and smooth windows avoid a hard discontinuity at sample loop.
 let mean=0,max=0;for(const v of out)mean+=v;mean/=n;
 for(let i=0;i<n;i++){out[i]-=mean;max=Math.max(max,Math.abs(out[i]));}
 for(let i=0;i<n;i++)out[i]*=.88/Math.max(max,.88);
 return out;
}

export function impactCharacter(speed,{remote=false,level=1,surface='asphalt'}={}){
 const force=clamp(nonnegative(speed)/12,.06,1),heavy=clamp((force-.25)/.75),gain=clamp(level)*(remote?.55:1);
 return {force,heavy,gain,thud:(.18+force*.49)*gain,crack:(.10+heavy*.47)*gain,ring:heavy*.14*gain,decay:.09+force*.20,loose:surface==='gravel'||surface==='mud'||surface==='grass'};
}
