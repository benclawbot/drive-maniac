// Resolution tiers use actual physical display pixels and conservative
// capability classification. GPU strings are hints, never VRAM or FPS tests.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const HD=1920*1080,IRIS=2560000,QHD=2560*1440,UHD=3840*2160;
export function rendererClass(label){
 const name=String(label||'');
 if(/swiftshader|llvmpipe|software|basic render|warp/i.test(name))return 'software';
 if(/(?:nvidia.*(?:geforce|rtx|gtx|quadro|titan)|geforce|quadro|radeon(?:\s*\(tm\))?\s+rx\s*\d{3,5}|intel.*arc\s*(?:\(tm\)\s*)?[ab]\d{3})/i.test(name))return 'discrete';
 if(/iris|intel.*(?:uhd|hd graphics|graphics)|radeon.*(?:[56789]\d{2}m|graphics)|apple|adreno|mali|powervr/i.test(name))return 'integrated';
 return 'unknown';
}
export function readRenderCapabilities(renderer){
 const gl=renderer?.getContext?.();let label='',width=Infinity,height=Infinity;
 if(gl)try{
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  label=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||''):'';
  const tex=Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),rb=Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)),vp=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const cap=(v)=>Number.isFinite(v)&&v>0?v:Infinity;
  width=Math.min(cap(tex),cap(rb),cap(Number(vp?.[0])));height=Math.min(cap(tex),cap(rb),cap(Number(vp?.[1])));
 }catch{}
 return {gpu:rendererClass(label),maxWidth:width,maxHeight:height};
}
function maximumRatio(width,height,caps={}){
 const cap=(v)=>Number.isFinite(v)&&v>0?v:Infinity;
 return Math.min(cap(caps.maxWidth)/Math.max(1,width),cap(caps.maxHeight)/Math.max(1,height));
}
export function effectiveTier(mobile,profile='auto',caps={}){
 if(profile==='benchmark')return 'benchmark';
 if(profile==='low')return 'low';
 if(mobile)return profile==='auto'?'phone-auto':'phone-high';
 if(profile==='high')return 'high1080';
 if(profile==='ultra')return caps.gpu==='discrete'?'ultra-discrete':'ultra-safe';
 return caps.gpu==='discrete'?'auto-discrete':caps.gpu==='software'?'auto-software':'auto-integrated';
}
export function resolutionLimits(width,height,dpr=1,mobile=false,profile='auto',caps={}){
 const area=Math.max(1,width*height),native=clamp(Number(dpr)||1,1,4),limit=maximumRatio(width,height,caps);
 if(profile==='benchmark'){const r=Math.min(.75,limit);return {floor:r,start:r,ceiling:r};}
 if(!mobile){
  const tier=effectiveTier(false,profile,caps);
  if(tier==='low'){const r=Math.min(.60,Math.sqrt(IRIS/area),limit);return {floor:r,start:r,ceiling:r};}
  // High is a native 1080-class scene, Ultra is explicitly native up to
  // 4K only on recognized discrete adapters. Masked/unknown and iGPU
  // profiles never silently request the discrete memory footprint.
  const budget=tier==='high1080'?HD:tier==='ultra-discrete'?UHD:tier==='auto-discrete'?QHD:tier==='auto-software'?HD:IRIS;
  const ceiling=Math.min(native,Math.sqrt(budget/area),limit);
  if(profile==='high'||profile==='ultra')return {floor:ceiling,start:ceiling,ceiling};
  const floor=ceiling*(tier==='auto-discrete'?.67:tier==='auto-software'?.60:.72);
  const start=ceiling*(tier==='auto-discrete'?.85:tier==='auto-software'?.75:.88);
  return {floor,start,ceiling};
 }
 // Preserve phone policy, including high-DPR density and safe low mode.
 // A phone selecting Ultra gets the proven mobile High cap, not desktop.
 const selected=profile==='ultra'?'high':profile;
 const budget=selected==='high'?2050000:selected==='low'?520000:1650000;
 const ceiling=Math.min(native*(selected==='high'?1:selected==='low'?.53:.91),Math.sqrt(budget/area),limit);
 const floor=Math.min(ceiling,selected==='low'?.70:Math.max(.85,Math.min(1.05,native*.48,Math.sqrt(400000/area))));
 const start=selected==='high'||selected==='low'?ceiling:clamp(Math.min(native*.66,Math.sqrt(900000/area)),floor,ceiling);
 return {floor,start,ceiling};
}
// Keep scene DRS separate from actual presentation density. Mobile
// presentation remains in the established hard budget. The explicit Low
// and benchmark paths retain equal scene/output densities.
export function presentationRatio(width,height,dpr=1,mobile=false,sceneRatio=1,profile='auto',caps={}){
 const limit=maximumRatio(width,height,caps);
 if(profile==='low'||profile==='benchmark')return Math.min(sceneRatio,limit);
 const area=Math.max(1,width*height),native=clamp(Number(dpr)||1,1,4);
 const ceiling=mobile?Math.min(native,Math.sqrt(2050000/area),limit):resolutionLimits(width,height,dpr,false,profile,caps).ceiling;
 return Math.min(limit,ceiling);
}
export function sceneSampleBudget(width,height,ratio,mobile=false,profile='auto'){
 if(profile==='benchmark'&&mobile)return 2;
 // 4x RGBA16F plus depth can exceed a sensible memory budget at UHD.
 // Keep 4x for the proven ≤2.56 MP path; large desktop scenes use 2x.
 return !mobile&&Math.max(1,width*height*ratio*ratio)>IRIS+1?2:4;
}
export function projectedVehiclePixels(height,ratioIndependentHeight,distance,size,fov,mobile=false,isPlayer=false){
 // Use visible output rather than the adaptive world target. Opponents on
 // high-DPR phones are judged at CSS density to preserve their triangle budget.
 const pixels=mobile&&!isPlayer?Math.min(height,ratioIndependentHeight):Math.max(height,ratioIndependentHeight);
 return pixels*size/(2*Math.tan(fov*Math.PI/360)*Math.max(.01,distance));
}
export function resolutionStep(ratio,limits,direction){
 if(direction===0)return clamp(ratio,limits.floor,limits.ceiling);
 return clamp(ratio*(direction>0?1.10:.88),limits.floor,limits.ceiling);
}
export function classifyFrame(ms){return ms<=18.3?'healthy':ms>23?'slow':'hold';}
export function playerLod(lod,pixels){return lod==='distant'&&pixels>=35?'medium':lod;}
// Keep the original high-poly GT3 on the player at exactly the old thresholds.
// An opponent's far model still preserves the five functional groups and
// original silhouette/materials; reserve its full high mesh for genuinely
// close views rather than paying 230k+ triangles for a ~200px silhouette.
// Separate enter/exit bands avoid rapid LOD switching while orbiting/drifting.
export function vehicleLod(pixels,previous,isPlayer=false){
 const high=isPlayer?(previous==='high'?150:185):(previous==='high'?215:265);
 const lod=pixels>high?'high':pixels>(previous==='far'?115:136)?'far':pixels>(previous==='medium'?74:85)?'medium':'distant';
 return isPlayer?playerLod(lod,pixels):lod;
}

// Resizing a WebGL canvas allocates a new empty drawing buffer. Do not do
// this after drawing the frame (or in a viewport event between frames): the
// browser can present that empty buffer, making a busy corner flash black.
// Coalesce changes and commit a single resize immediately BEFORE drawing.
export class FrameResizeQueue{
 constructor(){this.pending=false;this.pixelRatio=undefined;this.size={x:0,y:0,set(x,y){this.x=x;this.y=y;return this;}};}
 request(pixelRatio){
  this.pending=true;
  if(Number.isFinite(pixelRatio)&&pixelRatio>0)this.pixelRatio=pixelRatio;
 }
 requestedRatio(renderer){return this.pixelRatio??renderer.getPixelRatio();}
 flush(renderer,camera,width,height,onResize=()=>{}){
  if(!this.pending||!renderer||!camera||!(width>0&&height>0))return false;
  const ratio=this.requestedRatio(renderer);this.pending=false;this.pixelRatio=undefined;
  renderer.getSize(this.size);
  const resized=width!==this.size.x||height!==this.size.y||ratio!==renderer.getPixelRatio();
  if(resized)renderer.setDrawingBufferSize(width,height,ratio);
  const aspect=width/height;
  if(Math.abs(camera.aspect-aspect)>1e-6){camera.aspect=aspect;camera.updateProjectionMatrix();}
  if(resized)onResize();
  return resized;
 }
}
