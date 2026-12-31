// Output-only feedback: grounded wheel contact and existing collision events.
// No physics changes, timers, audio dependency or per-frame motor requests.
import {feedbackSurface} from './race-feedback.js';
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,Number.isFinite(x)?x:0));
const profiles=Object.freeze({
 asphalt:[.045,.085,12],wet:[.07,.13,18],gravel:[.25,.55,58],
 mud:[.29,.37,48],grass:[.14,.30,34],snow:[.14,.23,32],ice:[.025,.05,9]
});
export const VIBRATION_KEY='drive-maniac-vibration-v50';
export const VIBRATION_STRENGTH_KEY='drive-maniac-vibration-strength-v50';
export function readVibration(storage){
 try{const raw=storage.getItem(VIBRATION_STRENGTH_KEY);return {enabled:storage.getItem(VIBRATION_KEY)!=='off',strength:raw===null||!Number.isFinite(Number(raw))?1:clamp(Number(raw))};}
 catch{return {enabled:true,strength:1};}
}
export function surfaceVibration({speed=0,slip=0,dirt=0,weather='sun',surface,grounded=true,curb=false,roughness=0}={}){
 if(!grounded||speed<.75)return {strong:0,weak:0,phone:0};
 const a=profiles[feedbackSurface(weather,false,surface)],b=profiles[feedbackSurface(weather,true,surface)],m=clamp(dirt);
 const pace=clamp((speed-.75)/17)**.72,drag=clamp(Math.abs(slip)*1.85),kerb=curb?clamp(speed/14):0,bump=clamp(roughness);
 const mix=i=>a[i]+(b[i]-a[i])*m;
 return {strong:clamp(pace*(mix(0)+drag*.09+bump*.10)+kerb*.32),
 weak:clamp(pace*(mix(1)+drag*.15+bump*.18)+kerb*.52),
 phone:Math.round(clamp(pace*(mix(2)+drag*11+bump*18)+kerb*38,0,100))};
}
export function playerImpact(event,playerId){
 if(!event)return 0;
 if(event.kind==='impact'&&(event.a===playerId||event.b===playerId))return clamp((event.speed-1)/10);
 if(event.kind==='landing'&&event.id===playerId)return clamp(.20+(event.speed||0)/12);
 if(event.kind==='jump-miss'&&event.id===playerId)return .50;
 return 0;
}
const safe=fn=>{try{const r=fn();r?.catch?.(()=>{});return r;}catch{return undefined;}};
const actuatorOf=g=>g?.vibrationActuator||g?.hapticActuators?.[0]||null;
export class RaceHaptics{
 constructor({nav,phone=false,interval=150}={}){
  this.nav=nav;this.phone=phone;this.interval=interval;this.enabled=true;this.strength=1;
  this.last=-Infinity;this.impact=0;this.impactUntil=0;this.actuator=null;this.padIndex=null;this.phoneActive=false;this.running=false;
 }
 configure({enabled=true,strength=1}={}){
  this.enabled=!!enabled;this.strength=clamp(strength);
  if(!this.enabled||!this.strength)this.stop();
 }
 event(e,id,t){
  if(!this.enabled||!this.strength)return;
  const force=playerImpact(e,id);if(force>0){this.impact=Math.max(t<this.impactUntil?this.impact:0,force);this.impactUntil=t+200;this.last=-Infinity;}
 }
 stopMotor(){
  const a=this.actuator;if(a&&this.running){if(typeof a.reset==='function')safe(()=>a.reset());else if(typeof a.playEffect==='function')safe(()=>a.playEffect('dual-rumble',{duration:0,strongMagnitude:0,weakMagnitude:0}));else if(typeof a.pulse==='function')safe(()=>a.pulse(0,0));}
  this.running=false;this.actuator=null;this.padIndex=null;
 }
 stopPhone(){if(this.phoneActive)safe(()=>this.nav?.vibrate?.(0));this.phoneActive=false;}
 stop(){this.stopMotor();this.stopPhone();this.impact=0;this.impactUntil=0;this.last=-Infinity;}
 tick(t,{active=false,pad=null,...contact}={}){
  if(!active||!this.enabled||!this.strength){if(this.running||this.phoneActive||this.impact)this.stop();return;}
  const actuator=actuatorOf(pad),usable=actuator&&(typeof actuator.playEffect==='function'||typeof actuator.pulse==='function');
  if(this.padIndex!==(usable?pad.index:null)||(this.actuator&&this.actuator!==actuator)){this.stopMotor();this.last=-Infinity;}
  const base=surfaceVibration(contact),hit=t<this.impactUntil?this.impact*Math.max(.35,(this.impactUntil-t)/200):0;
  const strong=clamp(Math.max(base.strong,hit*.9)*this.strength),weak=clamp(Math.max(base.weak,hit*.65)*this.strength);
  const pulse=Math.round(Math.max(base.phone,hit*100)*this.strength);
  if(strong<.008&&weak<.008&&pulse<2){if(this.running)this.stopMotor();this.stopPhone();return;}
  if(t-this.last<this.interval)return;this.last=t;
  if(usable){
   this.stopPhone();this.actuator=actuator;this.padIndex=pad.index;this.running=true;
   if(typeof actuator.playEffect==='function')safe(()=>actuator.playEffect('dual-rumble',{startDelay:0,duration:this.interval+15,strongMagnitude:strong,weakMagnitude:weak}));
   else safe(()=>actuator.pulse(Math.max(strong,weak),this.interval+15));
  }else if(this.phone&&typeof this.nav?.vibrate==='function'){
   // Phone motors have no intensity control: use short duty-cycle pulses.
   // Below ~8 ms suppress the pulse rather than turning it into constant buzz.
   if(pulse>=8){safe(()=>this.nav.vibrate(Math.min(110,pulse)));this.phoneActive=true;}
   else this.stopPhone();
  }
 }
}
