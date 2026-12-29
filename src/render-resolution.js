// Internal render pixels are based on physical display density, but capped by
// a workload budget. A 60Hz display's 16.7ms vsync interval is healthy, not a
// reason to stay at the starting ratio forever.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function resolutionLimits(width,height,dpr=1,mobile=false,profile='auto'){
 const area=Math.max(1,width*height),native=clamp(Number(dpr)||1,1,4);
 if(profile==='benchmark')return {floor:.75,start:.75,ceiling:.75};
 if(!mobile){const ceiling=profile==='high'?Math.min(native,Math.sqrt(2560000/area)):1;const floor=profile==='low'?.60:.55;const start=profile==='low'?.60:profile==='high'?ceiling:.75;return {floor:Math.min(floor,ceiling),start:Math.min(start,ceiling),ceiling};}
 // Default phones start around 65% of native density (bounded at 0.9 MP),
 // can climb toward 84% native / 1.35 MP and avoid sub-CSS rendering unless
 // the device cannot sustain it. Explicit Low remains a safe escape hatch.
 const budget=profile==='high'?2050000:profile==='low'?520000:1350000;
 const ceiling=Math.min(native*(profile==='high'?1:profile==='low'?.53:.84),Math.sqrt(budget/area));
 const floor=Math.min(ceiling,profile==='low'?.70:.85);
 const start=profile==='high'||profile==='low'?ceiling:clamp(Math.min(native*.66,Math.sqrt(900000/area)),floor,ceiling);
 return {floor,start,ceiling};
}
export function resolutionStep(ratio,limits,direction){
 if(direction===0)return clamp(ratio,limits.floor,limits.ceiling);
 return clamp(ratio*(direction>0?1.10:.88),limits.floor,limits.ceiling);
}
export function classifyFrame(ms){return ms<=18.3?'healthy':ms>23?'slow':'hold';}
export function playerLod(lod,pixels){return lod==='distant'&&pixels>=35?'medium':lod;}
