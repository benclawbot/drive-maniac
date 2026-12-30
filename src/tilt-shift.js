// Shared, bounded camera-effect settings. Values are independent of render scale.
export const TILT_DEFAULTS=Object.freeze({enabled:false,type:'linear',blur:12,radius:27,feather:25,angle:0,offset:0});
export const TILT_KEY='drive-maniac-tilt-shift-v14';
const bounds={blur:[0,32],radius:[5,65],feather:[4,65],angle:[-90,90],offset:[-35,35]};
export function normalizeTilt(value={}){
 const s={...TILT_DEFAULTS};s.enabled=value.enabled===true;
 if(['linear','radial','optical'].includes(value.type))s.type=value.type;
 for(const [k,[lo,hi]] of Object.entries(bounds)){if(value[k]!==undefined&&value[k]!==null&&Number.isFinite(Number(value[k])))s[k]=Math.max(lo,Math.min(hi,Number(value[k])));}
 return s;
}
export function loadTilt(storage){try{return normalizeTilt(JSON.parse(storage.getItem(TILT_KEY)||'{}')||{});}catch{return {...TILT_DEFAULTS};}}
export function saveTilt(storage,s){try{storage.setItem(TILT_KEY,JSON.stringify(normalizeTilt(s)));}catch{}}
export function focusMask(x,y,aspect,s,focusCenter={x:0,y:0}){
 s=normalizeTilt(s);
 const a=s.angle*Math.PI/180,px=(x-.5-focusCenter.x)*aspect,py=y-.5-focusCenter.y-s.offset/100;
 const d=s.type==='radial'?Math.hypot(px,py):Math.abs(-Math.sin(a)*px+Math.cos(a)*py);
 const z=Math.max(0,Math.min(1,(d-s.radius/200)/(s.feather/100)));
 return z*z*(3-2*z);
}
// Nine Gaussian taps per axis. Blur radius measured relative to image height
// so device pixel ratio, orientation and graphics presets do not change the look.
export const tiltShader={
 uniforms:{tDiffuse:{value:null},resolution:{value:null},direction:{value:null},focusCenter:{value:null},strength:{value:12},radius:{value:.135},feather:{value:.25},angle:{value:0},offset:{value:0},radial:{value:0}},
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
 fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 resolution,direction,focusCenter;uniform float strength,radius,feather,angle,offset,radial;varying vec2 vUv;
 void main(){vec2 p=(vUv-.5-focusCenter)*vec2(resolution.x/resolution.y,1.);p.y-=offset;
 float d=radial>.5?length(p):abs(dot(p,vec2(-sin(angle),cos(angle))));
 float m=smoothstep(radius,radius+feather,d);vec2 delta=direction/resolution*strength*(resolution.y/720.)*m/4.;
 vec4 c=texture2D(tDiffuse,vUv)*.204164;
 c+=(texture2D(tDiffuse,clamp(vUv+delta,0.,1.))+texture2D(tDiffuse,clamp(vUv-delta,0.,1.)))*.180174;
 c+=(texture2D(tDiffuse,clamp(vUv+delta*2.,0.,1.))+texture2D(tDiffuse,clamp(vUv-delta*2.,0.,1.)))*.123832;
 c+=(texture2D(tDiffuse,clamp(vUv+delta*3.,0.,1.))+texture2D(tDiffuse,clamp(vUv-delta*3.,0.,1.)))*.066282;
 c+=(texture2D(tDiffuse,clamp(vUv+delta*4.,0.,1.))+texture2D(tDiffuse,clamp(vUv-delta*4.,0.,1.)))*.027630;
 gl_FragColor=c;}`
};
