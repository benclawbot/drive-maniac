// Actual same-level road footprint, evaluated against the rendered ribbon
// triangles. Custom hairpins may have overlapping offset edges, not another
// drivable level. Only their exposed outline may carry painted kerbs.
const footprints=new WeakMap(),CELL=8;
const wrap=(p,n)=>((p%n)+n)%n;
export const customEdgeTrack=track=>String(track?.id||'').startsWith('custom-');
function footprint(track){
 let result=footprints.get(track);if(result)return result;
 const n=track.n,h=track.width*.5,grid=new Map();
 const edge=(s,l)=>[s.x+s.nx*l,s.y+s.bank*l,s.z+s.nz*l];
 const add=(i,a,b,c)=>{
  const den=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(den)<1e-7)return;
  const tri={i,a,b,c,den};
  for(let x=Math.floor(Math.min(a[0],b[0],c[0])/CELL);x<=Math.floor(Math.max(a[0],b[0],c[0])/CELL);x++)
   for(let z=Math.floor(Math.min(a[2],b[2],c[2])/CELL);z<=Math.floor(Math.max(a[2],b[2],c[2])/CELL);z++){
    const key=x+','+z;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(tri);
   }
 };
 const lanes=[-h,-h/2,0,h/2,h];
 for(let i=0;i<n;i++){const a=track.samples[i],b=track.samples[(i+1)%n];for(let j=0;j<4;j++){
  const p=edge(a,lanes[j]),q=edge(b,lanes[j]),r=edge(a,lanes[j+1]),s=edge(b,lanes[j+1]);
  add(i,p,q,r);add(i,r,q,s);
 }}
 result={grid};footprints.set(track,result);return result;
}
// Exclude the specific emitting segment only, not an arbitrary 25m radius.
// Same-level tolerance accounts for camber and ordinary grade at a hairpin,
// and is much smaller than the minimum flyover clearance.
export function roadCoversPoint(track,x,y,z,progress,{heightTolerance=.95,excludeOwn=true,maxArc=Infinity}={}){
 if(!customEdgeTrack(track))return false;
 const i=wrap(Math.floor(progress),track.n);
 for(const t of footprint(track).grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL))||[]){
  if(excludeOwn&&t.i===i)continue;
  const d=Math.abs(t.i-i);if(Math.min(d,track.n-d)*track.length/track.n>maxArc)continue;
  const {a,b,c,den}=t,u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/den,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/den,w=1-u-v;
  if(Math.min(u,v,w)<-.00001)continue;
  if(Math.abs(u*a[1]+v*b[1]+w*c[1]-y)<=heightTolerance)return true;
 }
 return false;
}
export function exposedCircuitEdge(track,progress,side){
 if(!customEdgeTrack(track))return true;
 const i=Math.floor(progress),u=progress-i,a=track.samples[wrap(i,track.n)],b=track.samples[wrap(i+1,track.n)];
 // Interpolate the actual offset mesh, rather than recomputing a normal
 // across the joint (which is what caused the folded offset in the first place).
 const l=side*(track.width*.5+.08),x=(a.x+a.nx*l)*(1-u)+(b.x+b.nx*l)*u,z=(a.z+a.nz*l)*(1-u)+(b.z+b.nz*l)*u,y=(a.y+a.bank*l)*(1-u)+(b.y+b.bank*l)*u;
 return !roadCoversPoint(track,x,y,z,progress,{excludeOwn:false});
}
// Split at sub-station resolution, retaining paint sequence and end caps;
// refine the transition so the first exposed kerb starts at the perimeter.
export function exposedEdgeIntervals(track,start,end,side){
 if(!customEdgeTrack(track))return [[start,end]];
 const visible=p=>exposedCircuitEdge(track,p,side),pieces=[],step=Math.min(.5,.25*track.n/track.length),n=Math.max(1,Math.ceil((end-start)/step));
 let last=start,was=visible(start),open=was?start:null;
 for(let k=1;k<=n;k++){const p=start+(end-start)*k/n,on=visible(p);
  if(on!==was){let lo=last,hi=p;for(let j=0;j<10;j++){const mid=(lo+hi)*.5;if(visible(mid)===was)lo=mid;else hi=mid;}const cut=(lo+hi)*.5;
   if(was&&cut-open>.045*track.n/track.length)pieces.push([open,cut]);open=on?cut:null;
  }was=on;last=p;
 }
 if(was&&end-open>.045*track.n/track.length)pieces.push([open,end]);return pieces;
}
