import * as T from 'three';
// A real bevelled facade shell and recessed glazing, instanced across the
// city. UV follows the whole pane rather than repeating per bevel strip.
export function urbanBlockGeometry(){
 const p=[],uv=[],ix=[],outline=[[-.465,-.5],[.465,-.5],[.5,-.465],[.5,.465],[.465,.5],[-.465,.5],[-.5,.465],[-.5,-.465]];
 function tri(a,b,c){const i=p.length/3;for(const v of [a,b,c]){p.push(...v);uv.push(v[0]+.5,v[1]+.5);}ix.push(i,i+1,i+2);}
 const point=(a,y)=>[a[0],y,a[1]];
 for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%8];tri(point(a,-.5),point(a,.5),point(b,.5));tri(point(a,-.5),point(b,.5),point(b,-.5));}
 for(let i=1;i<outline.length-1;i++){tri(point(outline[0],.5),point(outline[i+1],.5),point(outline[i],.5));tri(point(outline[0],-.5),point(outline[i],-.5),point(outline[i+1],-.5));}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;
}
export function urbanPaneGeometry(){
 const p=[],uv=[],ix=[];
 // Outer bevel, raised frame, inner reveal, and recessed glass plane.
 for(const [half,z] of [[.5,-.32],[.475,.50],[.383,-.19]]){
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(x*half,y*half,z);uv.push(x*half+.5,y*half+.5);}
 }
 for(let r=0;r<2;r++)for(let i=0;i<4;i++){const a=r*4+i,b=r*4+(i+1)%4,c=a+4,d=b+4;ix.push(a,b,d,a,d,c);}
 ix.push(8,9,10,8,10,11);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;
}
export const URBAN_STYLE_NAMES=['Art Deco masonry','Brick loft terraces','Painted concrete stepped apartments','Metal/glass commercial'];
export function urbanMassing(w,d,h,style){
 const setback=h>10.2&&(style===0||style===2),baseHeight=setback?2.60+Math.max(1,Math.floor((h*(style===0?.74:.68)-2.60)/2.65))*2.65:h,upperScale=setback?(style===0?.76:.80):1;
 return {baseHeight,upperScale,topWidth:w*upperScale,topDepth:d*upperScale,skin:['towerConcrete','towerBrick','tower','towerMetal'][style],setback};
}
// Window reveal bands physically occupy the same envelope as the prior
// tower. Roadside placement and route clearance are handled by the caller.
export function emitUrbanBuilding({put,x,y,z,w,d,h,H,style,accent,lc,rng,pick,detail=true}){
 const plan=urbanMassing(w,d,h,style),{baseHeight,topWidth,topDepth,skin,setback}=plan;
 const opts={roughness:.82};
 const box=(key,pos,size,color)=>put('box',key,pos,size,color,0,opts);
 const block=(key,cY,W,height,D,color)=>put('urbanBlock',key,[x,cY,z],[W,height,D],color,0,opts);
 // Distinct ground-floor masonry/plinth is a real separate volume and
 // material. Bright wall pigments remain on the upper residential floors.
 const podiumHeight=Math.min(2.60,baseHeight-.15),podiumSkin=style===1?'towerBrick':style===3?'towerMetal':'towerConcrete';
 const podiumColor=[0xb9aa95,0x8f6352,0xb2b8b0,0x465a67][style];
 block(podiumSkin,y+podiumHeight*.5,w,podiumHeight,d,podiumColor);
 if(baseHeight>podiumHeight+.02)block(skin,y+(podiumHeight+baseHeight)*.5,w,baseHeight-podiumHeight,d,H);
 if(setback){
  block(skin,y+(baseHeight+h)*.5,topWidth,h-baseHeight,topDepth,H);
  box('towerTrim',[x,y+baseHeight+.04,z],[w*1.01,.16,d*1.01],accent);
  // This terrace cap has real depth and a service railing, not a gray slab.
  for(const s of [-1,1]){
   box('urbanParapet',[x+s*w*.48,y+baseHeight+.33,z],[.15,.52,d*.94],accent);
   box('urbanParapet',[x,y+baseHeight+.33,z+s*d*.48],[w*.94,.52,.15],accent);
  }
 }
 const roofY=y+h;
 box('urbanRoof',[x,roofY+.08,z],[topWidth*1.015,.18,topDepth*1.015],0x687a87);
 for(const s of [-1,1]){
  box('urbanParapet',[x+s*topWidth*.48,roofY+.32,z],[.16,.48,topDepth],accent);
  box('urbanParapet',[x,roofY+.32,z+s*topDepth*.48],[topWidth*.94,.48,.16],accent);
  // Coping cap on the parapet.
  box('urbanMetal',[x+s*topWidth*.48,roofY+.585,z],[.21,.075,topDepth],0x56616b);
  box('urbanMetal',[x,roofY+.585,z+s*topDepth*.48],[topWidth*.96,.075,.21],0x56616b);
 }
 // Lift house, two HVAC cabinets with raised vents, a short chimney.
 const topH=style===0?1.1:.80;
 put('urbanBlock',skin,[x-topWidth*.18,roofY+topH*.5,z-topDepth*.12],[topWidth*.38,topH,topDepth*.40],H,0,opts);
 box('urbanRoof',[x-topWidth*.18,roofY+topH+.055,z-topDepth*.12],[topWidth*.41,.11,topDepth*.43],0x606e79);
 for(const s of [-1,1]){
  box('urbanService',[x+topWidth*.22,roofY+.29,z+s*topDepth*.19],[.76,.52,.66],0x87949b);
  box('urbanMetal',[x+topWidth*.22,roofY+.565,z+s*topDepth*.19],[.64,.055,.55],0x37464d);
  if(detail)for(let i=-1;i<=1;i++)box('urbanMetal',[x+topWidth*.22+i*.16,roofY+.60,z+s*topDepth*.19],[.075,.025,.49],0x293c45);
 }
 box('urbanService',[x-topWidth*.30,roofY+topH+.26,z-topDepth*.21],[.25,.52,.25],0x4c5c64);
 const hasBalcony=style===1||style===2,hasTallGlass=style===3;
 const glassOpts=lit=>({emissive:lit?0xffffff:0x000000,emissiveIntensity:lit?.43:0,roughness:.22,metalness:.32});
 // Single instanced beveled-ring geometry gives each window actual reveal depth.
 function pane(key,p,ww,hh,col,rot,lit){put(detail?'urbanPane':'box',key,p,[ww,hh,.20],col,rot,glassOpts(lit));}
 // Retain the deterministic placement RNG stream from V62, while making
 // floors a plausible 2.65 metres high instead of stacking tiny 1.65m cells.
 const rows=[];
 for(let legacy=3.14;legacy<h-.38;legacy+=1.65){const row=[];for(let k=-1;k<=1;k++){const lit=rng()>.27,color=lit?(rng()>.64?0xffdfad:lc):pick([0x233a55,0x365069,0x405b79]);row.push({lit,color});}rows.push(row);}
 const floors=[];
 function fitFloors(low,high,upper){const span=high-low;if(span<.88)return;const count=Math.max(1,Math.round(span/2.65)),height=span/count;for(let i=0;i<count;i++)floors.push({j:low+(i+.5)*height,height,upper});}
 fitFloors(2.60,baseHeight,false);if(setback)fitFloors(baseHeight,h,true);
 for(const [floor,{j,height,upper}] of floors.entries()){
  const W=upper?topWidth:w,D=upper?topDepth:d;
  const ww=hasTallGlass?W*.23:style===0?W*.15:W*.19,dd=hasTallGlass?D*.23:style===0?D*.15:D*.18;
  const hh=Math.min(height*.65,hasTallGlass?1.42:style===0?1.18:1.30);
  const row=rows[Math.min(rows.length-1,Math.max(0,Math.round((j-3.14)/1.65)))];if(!row)continue;
  for(let k=-1;k<=1;k++){
   const {lit,color}=row[k+1],key=lit?'officeWindow':'officeWindowDark';
   for(const s of [-1,1]){
    pane(key,[x+k*W*.27,y+j,z+s*(D*.5+.055)],ww,hh,color,s>0?0:Math.PI,lit);
    pane(key,[x+s*(W*.5+.055),y+j,z+k*D*.27],dd,hh,color,s>0?Math.PI/2:-Math.PI/2,lit);
    // A visible stone sill below recessed glazing creates a real shadow line.
    if(detail&&style!==3){
     box('towerTrim',[x+k*W*.27,y+j-hh*.5-.07,z+s*(D*.5+.10)],[ww*1.12,.095,.16],accent);
     box('towerTrim',[x+s*(W*.5+.10),y+j-hh*.5-.07,z+k*D*.27],[.16,.095,dd*1.12],accent);
    }
   }
  }
  // Limited balcony bands on selected floors, anchored into the facade.
  if(detail&&hasBalcony&&height>1.85&&floor%2===0){
   const s=1,Z=z+s*(D*.5+.23);
   box('towerTrim',[x,y+j-hh*.5-.12,Z],[W*.80,.15,.70],accent);
   box('urbanMetal',[x,y+j-hh*.5+.77,z+s*(D*.5+.56)],[W*.78,.075,.075],0x52626b);
   for(let k=-1;k<=1;k++)box('urbanMetal',[x+k*W*.37,y+j-hh*.5+.32,z+s*(D*.5+.56)],[.055,.91,.055],0x52626b);
  }
  if(detail&&(style===0||style===3)){
   for(const s of [-1,1]){
    box('towerTrim',[x,y+j+height*.43,z+s*(D*.5+.04)],[W*.91,.105,.12],accent);
    box('towerTrim',[x+s*(W*.5+.04),y+j+height*.43,z],[.12,.105,D*.91],accent);
   }
  }
 }
 // Tower corner pilasters stop at the base setback, ground level is articulated.
 for(const xx of [-1,1])for(const zz of [-1,1]){
  box('towerTrim',[x+xx*w*.469,y+baseHeight*.5,z+zz*d*.469],[.15,baseHeight,.15],accent);
 }
 if(detail&&(style===0||style===3)){
  // Vertical Deco fins or narrow metal mullion bays add real relief between
  // the windows. They end at the setback to leave the terrace clear.
  for(const s of [-1,1])for(const k of [-1,1]){
   const key=style===0?'towerTrim':'urbanMetal',tone=style===0?accent:0x667a87;
   box(key,[x+k*w*.134,y+(2.60+baseHeight)*.5,z+s*(d*.5+.065)],[.15,Math.max(.18,baseHeight-2.60),.18],tone);
   box(key,[x+s*(w*.5+.065),y+(2.60+baseHeight)*.5,z+k*d*.134],[.18,Math.max(.18,baseHeight-2.60),.15],tone);
  }
 }
 for(const s of [-1,1]){
  const front=z+s*(d*.5+.055),side=x+s*(w*.5+.055);
  for(let k=-1;k<=1;k++){
   pane('lobbyGlass',[x+k*w*.27,y+1.23,front],w*.24,2.10,0x608aa6,s>0?0:Math.PI,true);
   pane('lobbyGlass',[side,y+1.23,z+k*d*.27],d*.24,2.10,0x738ca6,s>0?Math.PI/2:-Math.PI/2,true);
  }
  box('towerTrim',[x,y+.12,z+s*(d*.5+.08)],[w*.95,.22,.20],accent);
  box('towerTrim',[x+s*(w*.5+.08),y+.12,z],[.20,.22,d*.95],accent);
  box('towerTrim',[x,y+2.44,z+s*(d*.5+.18)],[w*.95,.23,.43],accent);
  box('towerTrim',[x+s*(w*.5+.18),y+2.44,z],[.43,.23,d*.95],accent);
  box('urbanMetal',[x,y+2.55,z+s*(d*.5+.39)],[w*.83,.13,.68],0x405765);
  box('neonLight',[x,y+2.52,z+s*(d*.5+.72)],[w*.81,.055,.045],lc);
  // Individual recessed doors for a readable shop base, not a giant screen.
  box('urbanMetal',[x,y+1.10,front+s*.12],[.09,1.76,.08],0x455b68);
  if(detail)box('urbanMetal',[x+.14,y+.98,front+s*.16],[.045,.25,.06],0xb9c7ce);
 }
 return plan;
}
