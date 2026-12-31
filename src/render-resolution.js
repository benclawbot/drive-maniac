// Internal render pixels are based on physical display density, but capped by
// a workload budget. A 60Hz display's 16.7ms vsync interval is healthy, not a
// reason to stay at the starting ratio forever.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function resolutionLimits(width,height,dpr=1,mobile=false,profile='auto'){
 const area=Math.max(1,width*height),native=clamp(Number(dpr)||1,1,4);
 if(profile==='benchmark')return {floor:.75,start:.75,ceiling:.75};
 if(!mobile){const ceiling=Math.min(profile==='high'?native:1,Math.sqrt(2560000/area));const floor=profile==='low'?.60:.72;const start=profile==='low'?.60:profile==='high'?ceiling:.88;return {floor:Math.min(floor,ceiling),start:Math.min(start,ceiling),ceiling};}
 // Default phones start around 65% of native density (bounded at 0.9 MP),
 // can climb toward 91% native / 1.65 MP and avoid sub-CSS rendering unless
 // the device cannot sustain it. Explicit Low remains a safe escape hatch.
 const budget=profile==='high'?2050000:profile==='low'?520000:1650000;
 const ceiling=Math.min(native*(profile==='high'?1:profile==='low'?.53:.91),Math.sqrt(budget/area));
 const floor=Math.min(ceiling,profile==='low'?.70:Math.max(.85,Math.min(1.05,native*.48,Math.sqrt(400000/area))));
 const start=profile==='high'||profile==='low'?ceiling:clamp(Math.min(native*.66,Math.sqrt(900000/area)),floor,ceiling);
 return {floor,start,ceiling};
}
// Adapt the expensive scene target independently of the final presentation.
// 1080p desktop can present at one real pixel per CSS pixel even when the
// scene is below that density. Cap the full-screen output on very large
// displays and phones; explicit Performance/benchmark keeps the old path.
export function presentationRatio(width,height,dpr=1,mobile=false,sceneRatio=1,profile='auto'){
 if(profile==='low'||profile==='benchmark')return sceneRatio;
 const area=Math.max(1,width*height),native=clamp(Number(dpr)||1,1,4);
 const ceiling=mobile?Math.min(native,Math.sqrt(2050000/area)):Math.min(profile==='high'?native:1,Math.sqrt(2560000/area));
 return Math.max(sceneRatio,ceiling);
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
