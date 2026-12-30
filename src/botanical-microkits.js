// Original modeled understorey microkits. Each mesh contains actual curved
// individual leaves, stem cross-sections and cupped petals, with baked root
// tint and fine color variation. No new third-party art or texture dependency.
import * as T from 'three';
const TAU=Math.PI*2,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),R=s=>()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
function builder(){
 const p=[],c=[],idx=[],uv=[];
 const color=new T.Color();
 const vert=(v,hex,f=1,u=0,w=0)=>{p.push(v.x,v.y,v.z);color.setHex(hex).multiplyScalar(f);c.push(color.r,color.g,color.b);uv.push(u,w);return p.length/3-1;};
 const tri=(a,b,c)=>idx.push(a,b,c);
 function leaf(a,b,width,hex,segments=3,twist=0){
  const dir=b.clone().sub(a),horizontal=V(-dir.z,0,dir.x).normalize();if(horizontal.lengthSq()<.001)horizontal.set(1,0,0);
  const rows=[];
  for(let i=0;i<=segments;i++){
   const t=i/segments,q=a.clone().lerp(b,t),span=width*Math.sin(Math.PI*t)**.76+.001;
   q.y+=Math.sin(Math.PI*t)*width*.34;
   const f=.57+.43*t,edge=horizontal.clone().multiplyScalar(span),a0=q.clone().sub(edge),a1=q.clone().add(edge);a0.y+=twist*t*span;a1.y-=twist*t*span;
   rows.push([vert(a0,hex,f*.83,0,t),vert(q,hex,f*1.05,.5,t),vert(a1,hex,f*.92,1,t)]);
  }
  for(let i=0;i<segments;i++)for(let j=0;j<2;j++){const a=rows[i][j],b=rows[i][j+1],c=rows[i+1][j+1],d=rows[i+1][j];tri(a,d,b);tri(b,d,c);}
 }
 function stem(a,b,r,hex,n=5){const d=b.clone().sub(a).normalize(),u=V().crossVectors(d,V(0,0,1)).normalize();if(u.lengthSq()<.01)u.set(1,0,0);const v=V().crossVectors(d,u),q=[];
  for(let y=0;y<2;y++)for(let i=0;i<n;i++){const t=i*TAU/n,pos=(y?b:a).clone().addScaledVector(u,Math.cos(t)*r*(y?.65:1)).addScaledVector(v,Math.sin(t)*r*(y?.65:1));q.push(vert(pos,hex,.68+.24*Math.sin(t+1),i/n,y));}
  for(let i=0;i<n;i++){const j=(i+1)%n;tri(q[i],q[i+n],q[j]);tri(q[j],q[i+n],q[j+n]);}
 }
 function blossom(center,rad,hex,core,petals=8,lean=.45){
  const normal=V(lean,1,.2).normalize(),u=V(1,-lean,0).normalize(),v=V().crossVectors(normal,u).normalize();
  const at=(a,r,h)=>center.clone().addScaledVector(u,Math.cos(a)*r).addScaledVector(v,Math.sin(a)*r).addScaledVector(normal,h);
  const ctr=vert(at(0,0,rad*.19),core,1,.5,.5),ring=[];
  for(let j=0;j<petals;j++)ring.push(vert(at(j*TAU/petals,rad*.30,0),core,.77+.22*Math.sin(j*3),.5,.5));
  for(let j=0;j<petals;j++){tri(ctr,ring[j],ring[(j+1)%petals]);const a=j*TAU/petals,w=TAU/petals*.38,k=vert(at(a,rad*.23,0),hex,.70,.5,0),l=vert(at(a-w,rad*.70,rad*.11),hex,.93,0,.60),r=vert(at(a+w,rad*.70,rad*.11),hex,.91,1,.60),m=vert(at(a,rad*.76,rad*.20),hex,1,.5,.62),tip=vert(at(a,rad,rad*.13),hex,1,.5,1);tri(k,l,m);tri(k,m,r);tri(l,tip,m);tri(m,tip,r);}
 }
 function finish(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();return g;}
 return {leaf,stem,blossom,finish};
}
export function fernKit(high=true){const g=builder(),count=high?8:5,m=high?7:4;for(let i=0;i<count;i++){const a=i*2.39996,len=.62+.17*Math.sin(i*6.8),dir=V(Math.cos(a),0,Math.sin(a)),side=V(-dir.z,0,dir.x);let last=V();for(let j=1;j<=m;j++){const t=j/m,pt=dir.clone().multiplyScalar(len*t);pt.y=.48*Math.sin(t*Math.PI*.72);g.stem(last,pt,.009,0x88b94e,4);last=pt;for(const sign of [-1,1]){const b=pt.clone().addScaledVector(side,sign*(.14*Math.sin(Math.PI*t)+.025)).addScaledVector(dir,.095);b.y+=.035;g.leaf(pt,b,.029,0xaad45d,high?2:1,sign*.4);}}}return g.finish();}
export function flowerBankKit(theme,high=true){
 const g=builder(),r=R(8441+theme.length),count=high?7:4;
 const colors=theme==='sunflower'?[0xffce20,0xffe047,0xffbd1d]:theme==='zen'?[0xff528e,0xffafd6,0xf47a9e]:theme==='alpine'?[0xc9eafa,0x9173d8,0xffffff]:theme==='autumn'?[0xf97a22,0xffc21d,0xd94c28]:theme==='island'?[0xff397a,0xff9e26,0xfce24b]:[0xed4896,0xf7cf3b,0xa37bf0,0xfef2c7];
 for(let j=0;j<count;j++){const a=j*2.39996,rad=.14+.29*r(),x=Math.cos(a)*rad,z=Math.sin(a)*rad,h=(theme==='sunflower'?.7:.37)+.22*r(),tip=V(x+.035*Math.cos(a),h,z+.06*Math.sin(a)),base=V(x,0,z);g.stem(base,tip,.012,0x56872f,high?5:4);
  for(let k=0;k<2;k++){const q=base.clone().lerp(tip,.22+k*.25),b=q.clone().add(V(Math.cos(a+k*2.1)*.19,.09,Math.sin(a+k*2.1)*.19));g.leaf(q,b,.055,0x82b94d,2);}
  g.blossom(tip,(theme==='sunflower'?.15:.10)+.035*r(),colors[j%colors.length],theme==='sunflower'?0x6c3c1b:0xf6ce43,high?(theme==='sunflower'?12:8):5,.34+.55*r());
 }
 return g.finish();
}
export function agaveKit(high=true){const g=builder(),n=high?13:8;for(let i=0;i<n;i++){const a=i*2.39996,h=.38+.32*Math.sin((i+1)*1.7)**2,r=.31+.26*Math.sin(i*4.7)**2;g.leaf(V(0,.015,0),V(Math.cos(a)*r,h,Math.sin(a)*r),.105-i/n*.03,i%2?0x95bc88:0x77a9a0,high?5:3,.35*Math.sin(i));}return g.finish();}
export function reedKit(high=true){const g=builder(),Rr=R(2031),n=high?11:6;for(let i=0;i<n;i++){const a=i*2.39996,r=.24*Rr(),x=Math.cos(a)*r,z=Math.sin(a)*r,h=.50+.47*Rr(),p=V(x,0,z),q=V(x+Math.cos(a)*.12,h,z+Math.sin(a)*.12);g.leaf(p,q,.025,0x98b455,high?4:2,.6);if(i%3===0){g.stem(p,q,.009,0x7e9753,4);const top=q.clone().add(V(.02,.10,.01));g.stem(q,top,.034,0x80633e,high?7:4);}}return g.finish();}
