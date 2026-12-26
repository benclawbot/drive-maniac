// Branch-aware projection for the new grade-separated closed track.
// Authored coordinates: Blender x,y,z. Runtime: x,height,z = x,z,-y.
export function prepareHeroRoute(data) {
 const samples=data.road.map((p,i)=>({x:p[0],y:p[2],z:-p[1],nx:data.normal[i][0],nz:-data.normal[i][1],bank:data.bank[i]}));
 return {samples,length:data.length,width:data.width,n:samples.length};
}
const mod=(i,n)=>((i%n)+n)%n;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Local progress continuity is essential: a car below a bridge cannot snap to the deck above.
// For initial spawn/recovery, caller supplies intended sample or measured altitude.
export function projectHeroRoute(track,x,z,{previousIndex=null,altitude=null,window=60}={}){
 const {samples,n}=track;
 if(previousIndex===null&&!Number.isFinite(altitude))throw new TypeError('Need route progress or altitude to resolve overlapping road levels');
 let best=null;
 const count=previousIndex===null?n:Math.min(n,window*2+1);
 const begin=previousIndex===null?0:Math.floor(previousIndex)-window;
 for(let j=0;j<count;j++){
  const i=mod(begin+j,n),a=samples[i],b=samples[(i+1)%n],dx=b.x-a.x,dz=b.z-a.z;
  const u=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
  const px=a.x+u*dx,pz=a.z+u*dz,py=a.y+u*(b.y-a.y);
  const nx=a.nx+u*(b.nx-a.nx),nz=a.nz+u*(b.nz-a.nz),nl=Math.hypot(nx,nz)||1;
  const lat=((x-px)*nx+(z-pz)*nz)/nl,bank=a.bank+u*(b.bank-a.bank);
  const surfaceY=py+lat*bank;
  const dist2=(x-px)**2+(z-pz)**2;
  const score=dist2+(Number.isFinite(altitude)?((altitude-surfaceY)*1.25)**2:0);
  if(!best||score<best.score)best={index:i,progress:mod(i+u,n),x:px,z:pz,height:surfaceY,lateral:lat,score,bank,tangentYaw:Math.atan2(dx,dz)};
 }
 return best;
}
