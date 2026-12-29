// A planar, full-footprint GT3 contact solver at the fixed 60Hz race step.
// Original model measures ~4.54 x 1.97m, scaled in-game by .84.
export const CAR_HALF_LENGTH=1.90,CAR_HALF_WIDTH=.82,CONTACT_HEIGHT=1.19;
const INV_MASS=1,INV_INERTIA=1/((CAR_HALF_LENGTH**2+CAR_HALF_WIDTH**2)/3);
const dot=(a,b)=>a.x*b.x+a.z*b.z,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const sub=(a,b)=>({x:a.x-b.x,z:a.z-b.z});
const crossY=(r,n)=>r.z*n.x-r.x*n.z;
function axes(c){return {f:{x:Math.sin(c.yaw),z:Math.cos(c.yaw)},r:{x:Math.cos(c.yaw),z:-Math.sin(c.yaw)}};}
function corners(c,q){return [[1,1],[-1,1],[-1,-1],[1,-1]].map(([u,v])=>({x:c.x+u*CAR_HALF_LENGTH*q.f.x+v*CAR_HALF_WIDTH*q.r.x,z:c.z+u*CAR_HALF_LENGTH*q.f.z+v*CAR_HALF_WIDTH*q.r.z}));}
function radius(q,n){return CAR_HALF_LENGTH*Math.abs(dot(q.f,n))+CAR_HALF_WIDTH*Math.abs(dot(q.r,n));}
// Clip an oriented rectangle by another's four half-spaces. The centroid of
// the small overlap region gives a stable contact point for off-center hits.
function clip(poly,center,n,limit){
 const out=[];if(!poly.length)return out;
 let prev=poly.at(-1),d0=dot(sub(prev,center),n)-limit;
 for(const cur of poly){const d1=dot(sub(cur,center),n)-limit;
  if((d0<=0)!==(d1<=0)){const t=d0/(d0-d1);out.push({x:prev.x+(cur.x-prev.x)*t,z:prev.z+(cur.z-prev.z)*t});}
  if(d1<=0)out.push(cur);prev=cur;d0=d1;
 }
 return out;
}
export function carContact(a,b){
 if(Math.abs((a.y||0)-(b.y||0))>=CONTACT_HEIGHT)return null;
 const dx=b.x-a.x,dz=b.z-a.z,delta={x:dx,z:dz};
 const maxR=2*Math.hypot(CAR_HALF_LENGTH,CAR_HALF_WIDTH);
 if(dx*dx+dz*dz>=maxR*maxR)return null;
 const A=axes(a),B=axes(b);let depth=Infinity,normal;
 for(const n of [A.f,A.r,B.f,B.r]){
  const dist=dot(delta,n),overlap=radius(A,n)+radius(B,n)-Math.abs(dist);
  if(overlap<=0)return null;if(overlap<depth){depth=overlap;const sign=dist<0?-1:1;normal={x:n.x*sign,z:n.z*sign};}
 }
 let poly=corners(a,A);
 poly=clip(poly,b,B.f,CAR_HALF_LENGTH);poly=clip(poly,b,{x:-B.f.x,z:-B.f.z},CAR_HALF_LENGTH);
 poly=clip(poly,b,B.r,CAR_HALF_WIDTH);poly=clip(poly,b,{x:-B.r.x,z:-B.r.z},CAR_HALF_WIDTH);
 const point=poly.length?{x:poly.reduce((s,p)=>s+p.x,0)/poly.length,z:poly.reduce((s,p)=>s+p.z,0)/poly.length}:{x:(a.x+b.x)/2,z:(a.z+b.z)/2};
 return {normal,depth,point};
}
function relativeNormalVelocity(a,b,ra,rb,n){
 return (b.vx-a.vx)*n.x+(b.vz-a.vz)*n.z+(b.w||0)*crossY(rb,n)-(a.w||0)*crossY(ra,n);
}
function apply(a,b,ra,rb,n,j){
 a.vx-=j*n.x*INV_MASS;a.vz-=j*n.z*INV_MASS;
 b.vx+=j*n.x*INV_MASS;b.vz+=j*n.z*INV_MASS;
 a.w=clamp((a.w||0)-j*crossY(ra,n)*INV_INERTIA,-3.8,3.8);
 b.w=clamp((b.w||0)+j*crossY(rb,n)*INV_INERTIA,-3.8,3.8);
}
function denominator(ra,rb,n){return 2*INV_MASS+INV_INERTIA*(crossY(ra,n)**2+crossY(rb,n)**2);}
export function resolveCarCollision(a,b,contact=carContact(a,b)){
 if(!contact)return null;const {normal:n,depth,point}=contact;
 const ra=sub(point,a),rb=sub(point,b);
 const vn=relativeNormalVelocity(a,b,ra,rb,n);
 let impact=0;
 if(vn<0){
  impact=-vn;
  // Damp GT3 bodywork contacts: light taps slide, harder hits exchange
  // momentum with a small bounce, not a huge arcade launch.
  const t={x:-n.z,z:n.x},slide=Math.abs(relativeNormalVelocity(a,b,ra,rb,t));
  const glancing=slide>impact*1.65&&impact<4.5;
  const restitution=glancing?.025:impact>3?.13:.035;
  const j=-(1+restitution)*vn/denominator(ra,rb,n);
  apply(a,b,ra,rb,n,j);
  const vt=relativeNormalVelocity(a,b,ra,rb,t);
  // A sideswipe is a low-friction scrape: preserve the motion along
  // bodywork instead of making a brief contact feel like a full brake.
  const friction=glancing?.075:.17;
  const jt=clamp(-vt/denominator(ra,rb,t),-j*friction,j*friction);
  apply(a,b,ra,rb,t,jt);
 }
 // Full footprint separation, with a tiny skin. More passes handle packs
 // squeezed at the barrier, without re-applying impact on separating cars.
 const separation=(depth+.001)*.5;
 a.x-=n.x*separation;a.z-=n.z*separation;b.x+=n.x*separation;b.z+=n.z*separation;
 return {impact,depth,normal:n};
}
