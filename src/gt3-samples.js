const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,v)=>{const x=clamp((v-a)/(b-a),0,1);return x*x*(3-2*x);};
export const GT3_BANK=Object.freeze([{file:'gt3-low.wav',rpm:3000},{file:'gt3-mid.wav',rpm:6000},{file:'gt3-high.wav',rpm:7000}]);
// Low/mid/high tape-like RPM layers overlap smoothly. No fixed replay of a
// whole acceleration: all three pitch continuously with the actual drivetrain.
export function gt3Weights(rpm){
 const m=smooth(2500,5400,rpm),h=smooth(5700,7600,rpm);
 return [1-m,m*(1-h),m*h];
}
export function gt3Rates(rpm){return GT3_BANK.map(b=>clamp(rpm/b.rpm,.28,2.5));}
export function createGT3Bank(ctx,{fetcher=globalThis.fetch}={}){
 let buffers=null,promise=null;
 return {
  get ready(){return !!buffers;},
  preload(){
   if(!promise&&ctx?.decodeAudioData&&fetcher)promise=Promise.all(GT3_BANK.map(async b=>{
    const r=await fetcher('./assets/audio/gt3/'+b.file);if(!r.ok)throw Error('Engine audio '+r.status);return ctx.decodeAudioData(await r.arrayBuffer());
   })).then(v=>{buffers=v;return true;}).catch(()=>false);
   return promise||Promise.resolve(false);
  },
  voice(dest){
   let layers=null;
   function init(){if(layers||!buffers)return;
    layers=buffers.map(buffer=>{const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.loop=true;gain.gain.value=0;source.connect(gain);gain.connect(dest);source.start();return {source,gain};});
   }
   return {
    update(rpm,level,cut=false,doppler=1){
     init();if(!layers)return false;const w=gt3Weights(rpm),rates=gt3Rates(rpm),now=ctx.currentTime;
     layers.forEach((l,i)=>{l.source.playbackRate.setTargetAtTime(rates[i]*doppler,now,cut?.008:.022);l.gain.gain.setTargetAtTime(level*w[i],now,cut?.008:.035);});
     return true;
    },
    mute(){if(layers)for(const l of layers)l.gain.gain.setTargetAtTime(0,ctx.currentTime,.025);}
   };
  }
 };
}
