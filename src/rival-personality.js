// Fictional drivers are fixed to stable grid IDs, not the current position.
// A profile can only affect the ordinary control decisions made by racecraft;
// it never changes physical grip or engine power, spawns, lap counts or speed.
// Deliberately modest tuning keeps the difficulty ladder independently useful.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const define=(name,style,description,params)=>Object.freeze({name,style,description,...params});

export const RIVAL_PROFILES=Object.freeze([
 define('Mara Voss','Overtaker','Passes decisively on open straights; more cautious on slick roads.',{
  tag:'ATTACK',straight:1,corner:.99,wet:.965,snow:.95,gravel:.98,aggression:1.13,headway:.92,passTime:.90,mistake:1.13,lineBias:.22,look:.96
 }),
 define('Niko Arden','Precision','Prefers an orderly racing line and carries pace through tight bends.',{
  tag:'TECH',straight:.98,corner:1.025,wet:1.005,snow:.99,gravel:1,aggression:.93,headway:1.04,passTime:1.06,mistake:.72,lineBias:-.16,look:1.05
 }),
 define('Leila Sato','Rain specialist','Keeps a steady rhythm on wet and snowy asphalt; less assertive in dry traffic.',{
  tag:'WET',straight:.975,corner:.985,wet:1.045,snow:1.035,gravel:1.005,aggression:.84,headway:1.08,passTime:1.13,mistake:.78,lineBias:-.30,look:1.06
 }),
 define('Jules Ortega','Defender','Holds a consistent line and uses selective, committed passing opportunities.',{
  tag:'DEFEND',straight:.995,corner:.99,wet:.99,snow:.98,gravel:.98,aggression:.92,headway:1.09,passTime:1.17,mistake:.83,lineBias:.10,look:1
 }),
 define('Kai Mercer','Sprinter','Likes fast, straight routes and accelerates confidently, but allows extra room at bends.',{
  tag:'SPRINT',straight:1,corner:.975,wet:.97,snow:.96,gravel:.99,aggression:1.04,headway:1.02,passTime:.99,mistake:1.05,lineBias:.20,look:1.08
 }),
 define('Elena Rios','Sweeper','Smooth, consistent cornering rhythm with restrained straight-line aggression.',{
  tag:'FLOW',straight:.978,corner:1.022,wet:1.005,snow:1.005,gravel:1.01,aggression:.91,headway:1.03,passTime:1.08,mistake:.77,lineBias:-.18,look:1.035
 }),
 define('Finn Dahl','Loose-surface ace','Finds the best rhythm on gravel and snow, with a measured dry-road pace.',{
  tag:'RALLY',straight:.982,corner:1,wet:.99,snow:1.04,gravel:1.035,aggression:.98,headway:.97,passTime:1.02,mistake:.88,lineBias:.25,look:1.02
 }),
 define('Ari Chen','Tactician','Waits for a clean gap rather than forcing the next corner.',{
  tag:'TACTIC',straight:.989,corner:1.008,wet:1.018,snow:1.008,gravel:.995,aggression:.83,headway:1.12,passTime:1.20,mistake:.68,lineBias:-.12,look:1.08
 }),
 define('Sofia Bell','All-rounder','Balanced lines and decisive but controlled moves on every surface.',{
  tag:'BALANCE',straight:.993,corner:1.013,wet:1.002,snow:1.01,gravel:1.01,aggression:1.02,headway:1,passTime:1,mistake:.92,lineBias:.05,look:1
 })
]);
const NEUTRAL=define('Alex Morgan','Balanced','A consistent, neutral racing style.',{
 tag:'BALANCE',straight:1,corner:1,wet:1,snow:1,gravel:1,aggression:1,headway:1,passTime:1,mistake:1,lineBias:0,look:1
});
const COLOR=['#e91d20','#185fdd','#f8c416','#77e61a','#ff9e15','#9436d8','#19c6d4','#f4f5e9','#222831','#18ac66'];
export function getRivalProfile(id){
 return Number.isInteger(id)&&id>0?RIVAL_PROFILES[(id-1)%RIVAL_PROFILES.length]:NEUTRAL;
}
// Label/number from the actual car ID, accent matches the existing livery
// palette even when a non-zero player index is used by a replay or test.
export function driverIdentity(id,playerIndex=0){
 const valid=Number.isInteger(id)&&id>=0?id:0,player=valid===playerIndex,profile=getRivalProfile(valid);
 const accent=COLOR[player?0:1+Math.max(0,valid-(valid>playerIndex?1:0))%9];
 return player?{id:valid,name:'You',style:'Player',tag:'YOU',description:'Your racing line. Your race.',number:valid+1,accent,isPlayer:true}:
 {id:valid,name:profile.name,style:profile.style,tag:profile.tag,description:profile.description,number:valid+1,accent,isPlayer:false};
}
// Classify the current effective grip rather than the course's default
// forecast: users can choose other weather from the race menu.
// Gravel multiplies the weather grip by .82 in the race engine.
export function rivalConditions(grip=1,track={},dirtBlend=track.gravel?1:0){
 // Normalize the actual loose-surface contact before classifying rain/snow.
 // A dry dirt sector is not mislabeled 'wet' just because it has less grip.
 const dirt=track.gravel?1:clamp(dirtBlend,0,1);
 const effective=clamp(Number.isFinite(grip)?grip:1,0,1)/(1-.18*dirt);
 return effective<=.64?'snow':effective<=.88?'wet':'dry';
}
export function rivalPaceFactor(profile,bend,grip,track={},dirtBlend=track.gravel?1:0){
 const cornerWeight=clamp((Math.abs(bend)-.016)/.065,0,1);
 const weather=rivalConditions(grip,track,dirtBlend),surface=weather==='wet'?profile.wet:weather==='snow'?profile.snow:1;
 return (profile.straight+(profile.corner-profile.straight)*cornerWeight)*surface*(1+(profile.gravel-1)*(track.gravel?1:clamp(dirtBlend,0,1)));
}
export function rivalRaceTraits(profile,base,grip,track={},dirtBlend=track.gravel?1:0){
 const weather=rivalConditions(grip,track,dirtBlend);
 // In poor weather even the aggressive profiles leave more room. The
 // existing safety-envelope occupancy checks are unchanged.
 return {
  aggression:clamp(base.aggression*profile.aggression*(weather==='dry'?1:.95),0,1),
  headway:base.headway*profile.headway*(weather==='dry'?1:weather==='wet'?1.05:1.1),
  passDelay:base.passDelay*profile.passTime,
  mistakeRate:clamp(base.mistakeRate*profile.mistake,0,1),
  mistakeLoss:base.mistakeLoss
 };
}
