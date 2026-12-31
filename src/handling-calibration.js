// Player-only steering calibration. Defaults exactly reproduce pre-V50
// controller and touch response; AI, keyboard, camera and physics are untouched.
export const STEERING_DEAD_ZONE_DEFAULT=.15;
export const STEERING_RESPONSE_DEFAULT=1.45;
export const VIBRATION_STRENGTH_DEFAULT=1;
export const VIBRATION_STRENGTH_KEY='drive-maniac-vibration-strength-v50';
const DEAD_ZONE_KEY='drive-maniac-steering-dead-zone-v50';
const RESPONSE_KEY='drive-maniac-steering-response-v50';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const number=(value,fallback,min,max)=>value===null||value===undefined||value===''||!Number.isFinite(Number(value))?fallback:clamp(Number(value),min,max);
export const normalizeCalibration=(value={})=>({
 deadZone:number(value.deadZone,STEERING_DEAD_ZONE_DEFAULT,0,.30),
 response:number(value.response,STEERING_RESPONSE_DEFAULT,.65,2.75),
 vibrationStrength:number(value.vibrationStrength,VIBRATION_STRENGTH_DEFAULT,0,1)
});
function read(storage,key){try{return storage?.getItem(key);}catch{return null;}}
function browserStorage(){try{return globalThis.localStorage;}catch{return null;}}
export function getVibrationStrength(storage=browserStorage()){return number(read(storage,VIBRATION_STRENGTH_KEY),VIBRATION_STRENGTH_DEFAULT,0,1);}
export function loadHandlingCalibration(storage=browserStorage()){
 return normalizeCalibration({deadZone:read(storage,DEAD_ZONE_KEY),response:read(storage,RESPONSE_KEY),vibrationStrength:read(storage,VIBRATION_STRENGTH_KEY)});
}
export function saveHandlingCalibration(storage,value){
 const s=normalizeCalibration(value);try{storage?.setItem(DEAD_ZONE_KEY,String(s.deadZone));storage?.setItem(RESPONSE_KEY,String(s.response));storage?.setItem(VIBRATION_STRENGTH_KEY,String(s.vibrationStrength));}catch{}
 return s;
}
// Keep the historical cutoff exactly at defaults. For customized settings,
// continuously remap the remaining throw; avoids a large jump at dead-zone
// exit when the user deliberately increases the neutral range.
export function calibratedStick(axis,deadZone=STEERING_DEAD_ZONE_DEFAULT){
 const x=clamp(Number(axis)||0,-1,1),d=number(deadZone,STEERING_DEAD_ZONE_DEFAULT,0,.30),m=Math.abs(x);
 if(m<=d)return 0;
 return d===STEERING_DEAD_ZONE_DEFAULT?x:Math.sign(x)*(m-d)/(1-d);
}
export function calibratedCurve(axis,response=STEERING_RESPONSE_DEFAULT){
 const x=clamp(Number(axis)||0,-1,1),r=number(response,STEERING_RESPONSE_DEFAULT,.65,2.75);
 return -Math.sign(x)*Math.pow(Math.abs(x),r);
}
export function mountHandlingCalibration(doc,{storage=browserStorage(),initial=loadHandlingCalibration(storage),onChange=()=>{},windowTarget=doc.defaultView}={}){
 const byId=id=>doc.getElementById(id),panel=byId('handlingCalibration'),fields=[
  ['deadZone','steeringDeadZone','steeringDeadZoneValue',100,value=>Math.round(value*100)+'%'],
  ['response','steeringResponse','steeringResponseValue',100,value=>value.toFixed(2)+'× · '+(value===STEERING_RESPONSE_DEFAULT?'Default':value<1?'Direct':value===1?'Linear':'Progressive')],
  ['vibrationStrength','vibrationStrength','vibrationStrengthValue',100,value=>Math.round(value*100)+'%']
 ];
 let settings=normalizeCalibration(initial),lastTick=-Infinity;
 function render(){
  for(const [key,id,out,scale,label] of fields){
   const input=byId(id),output=byId(out),text=label(settings[key]);input.value=String(Math.round(settings[key]*scale));output.value=text;output.textContent=text;input.setAttribute('aria-valuetext',text);
  }
 }
 function update(next){
  const old=settings;settings=saveHandlingCalibration(storage,next);render();onChange(settings);
  if(old.vibrationStrength!==settings.vibrationStrength&&windowTarget?.dispatchEvent){
   const E=windowTarget.CustomEvent||globalThis.CustomEvent;
   if(E)windowTarget.dispatchEvent(new E('drive-maniac-vibration-change',{detail:{strength:settings.vibrationStrength}}));
  }
 }
 for(const [key,id,,scale] of fields)byId(id).addEventListener('input',()=>update({...settings,[key]:Number(byId(id).value)/scale}));
 byId('resetHandlingCalibration').addEventListener('click',()=>update(normalizeCalibration()));
 render();
 return {
  get value(){return {...settings};},
  tick(gamepad,now){
   if(!panel.open||panel.closest?.('[hidden]')||now-lastTick<100)return;
   lastTick=now;const axis=gamepad?.axes?.[0],present=Number.isFinite(axis),raw=present?clamp(axis,-1,1):0,output=calibratedCurve(calibratedStick(raw,settings.deadZone),settings.response);
   byId('calibrationRaw').value=raw;byId('calibrationOutput').value=-output;
   byId('calibrationStatus').textContent=present?'Stick '+Math.round(Math.abs(raw)*100)+'% · steering '+Math.round(Math.abs(output)*100)+'%':'Connect a controller to test';
  }
 };
}
