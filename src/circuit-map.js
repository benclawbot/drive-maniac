// Layer-aware route map. The upper deck is drawn last with its own casing,
// without inventing a same-level junction at the X/Z intersection.
import {inJumpGap} from './race-engine.js';
const mod=(x,n)=>((x%n)+n)%n;
function strokeSpan(g,route,project,start,end,width,color,dash=[]){
 g.strokeStyle=color;g.lineWidth=width;g.setLineDash?.(dash);g.beginPath();
 let pen=false;
 for(let k=Math.floor(start);k<=Math.ceil(end);k++){
  const i=mod(k,route.n);if(inJumpGap(i,route)){pen=false;continue;}
  const p=route.samples[i],at=project(p.x,p.z);pen?g.lineTo(...at):g.moveTo(...at);pen=true;
 }
 g.stroke();g.setLineDash?.([]);
}
export function drawLayeredRoute(g,route,project,{width=6,outline='#071620',road='#c5e6e0',dirt='#cc9a59',bridge='#d9f3ff',center=false,dashSize=2}={}){
 g.save();g.lineCap=g.lineJoin='round';
 strokeSpan(g,route,project,0,route.n,width+3,outline);
 strokeSpan(g,route,project,0,route.n,width,route.gravel?dirt:road);
 for(const sector of route.surfaceSectors||[]){
  if(!Number.isFinite(sector.start+sector.end))continue;
  strokeSpan(g,route,project,sector.start,sector.end<sector.start?sector.end+route.n:sector.end,width,dirt);
 }
 for(const crossing of route.crossings||[]){
  const a=crossing.start,b=crossing.end;if(!Number.isFinite(a+b))continue;
  strokeSpan(g,route,project,a,b<a?b+route.n:b,width+4,outline);
  strokeSpan(g,route,project,a,b<a?b+route.n:b,width,bridge);
  if(center)strokeSpan(g,route,project,a,b<a?b+route.n:b,Math.max(.65,width*.16),'#34556a',[dashSize,dashSize]);
 }
 g.restore();
}

// Distinguish race records when the driving layout or surface changes. Old
// records remain in storage; the untouched original circuit keeps its key.
export function recordLayoutKey(route){
 if(route.id==='cascade')return '';
 let hash=2166136261>>>0;
 const number=v=>{hash=Math.imul(hash^(Math.round(v*100)|0),16777619)>>>0;};
 number(route.width||0);number(route.length||0);number(route.gravel?1:0);
 for(const p of route.samples){number(p.x);number(p.y);number(p.z);number(p.bank||0);}
 for(const sector of route.surfaceSectors||[]){number(sector.start);number(sector.end);}
 return route.id+'-v30-'+hash.toString(16)+'-';
}
