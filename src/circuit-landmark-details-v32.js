// Original miniature streetscape dressing. Each set is intentionally composed,
// not free scatter; the caller supplies terrain sampling and bounded primitives.
// Bitmap-style lettering is expressed as compact horizontal geometry runs and
// uses the same instanced batches as the architecture; no new font assets.
const FONT={
 A:['01110','10001','10001','11111','10001','10001','10001'],
 B:['11110','10001','10001','11110','10001','10001','11110'],
 C:['01111','10000','10000','10000','10000','10000','01111'],
 D:['11110','10001','10001','10001','10001','10001','11110'],
 E:['11111','10000','10000','11110','10000','10000','11111'],
 F:['11111','10000','10000','11110','10000','10000','10000'],
 G:['01111','10000','10000','10111','10001','10001','01111'],
 H:['10001','10001','10001','11111','10001','10001','10001'],
 I:['111','010','010','010','010','010','111'],
 J:['00111','00010','00010','00010','00010','10010','01100'],
 K:['10001','10010','10100','11000','10100','10010','10001'],
 L:['10000','10000','10000','10000','10000','10000','11111'],
 M:['10001','11011','10101','10101','10001','10001','10001'],
 N:['10001','11001','10101','10011','10001','10001','10001'],
 O:['01110','10001','10001','10001','10001','10001','01110'],
 P:['11110','10001','10001','11110','10000','10000','10000'],
 R:['11110','10001','10001','11110','10100','10010','10001'],
 S:['01111','10000','10000','01110','00001','00001','11110'],
 T:['11111','00100','00100','00100','00100','00100','00100'],
 U:['10001','10001','10001','10001','10001','10001','01110'],
 V:['10001','10001','10001','10001','10001','01010','00100'],
 W:['10001','10001','10001','10101','10101','11011','10001'],
 X:['10001','10001','01010','00100','01010','10001','10001'],
 Y:['10001','10001','01010','00100','00100','00100','00100'],
 Z:['11111','00001','00010','00100','01000','10000','11111'],
};
export function letteringRuns(word){
 const chars=String(word).toUpperCase().split('').map(c=>FONT[c]||['000','000','000','000','000','000','000']);
 const width=chars.reduce((a,c)=>a+c[0].length+1,-1);let x=0;const runs=[];
 for(const glyph of chars){for(let row=0;row<7;row++){const r=glyph[row];for(let i=0;i<r.length;){if(r[i]!=='1'){i++;continue;}let e=i+1;while(r[e]==='1')e++;runs.push({x:x+(i+e-1)*.5-(width-1)*.5,y:3-row,length:e-i});i=e;}}x+=glyph[0].length+1;}
 return {runs,width};
}
export function addMiniatureLandmarkDetail(p,theme,{box,cyl,roof,shape,bar,height,y,mobile=false}){
 const variant=p.variant%4,accent=[0xd94731,0x1c94ac,0xe9aa2b,0x3b9f63][variant],white=0xf5e9ce,wood=0x8b5b35,metal=0x475963,stone=theme==='alpine'?0xaebdca:theme==='canyon'?0xb47a50:0xb6a58a;
 const at=(u,v)=>height(u,v),groundBox=(key,u,v,w,h,d,color,rot=0)=>box(key,u,at(u,v)+h*.5,v,w,h,d,color,rot);
 const label=(word,u,Y,v,w,h,bg=0x283c4a,fg=white,lit=false)=>{
  box(lit?'paint':'wood',u,Y,v,w,h,.15,bg);
  const {runs,width}=letteringRuns(word),s=Math.min(w/(width+2),h*.67/7);
  for(const r of runs)box(lit?'lamp':'paint',u+r.x*s,Y+r.y*s,v-.086,r.length*s*.96,s*.86,.025,fg);
 };
 const bench=(u,v,color=wood)=>{
   const Y=Math.max(at(u-.8,v),at(u+.8,v),at(u,v))+.08;
   for(let s of [-1,1]){let h=Y-at(u+s*.78,v)+.47;box('metal',u+s*.78,Y+.47-h*.5,v,.16,h,.50,metal);box('metal',u+s*.78,Y+.72,v+.20,.12,.75,.11,metal);}
   for(let k=0;k<3;k++)box('wood',u,Y+.46,v+(k-1)*.18,2.05,.10,.15,color);
   for(let k=0;k<2;k++)box('wood',u,Y+.74+k*.20,v+.27,2.05,.14,.1,color);
 };
 const planter=(u,v,col=0xa8523e)=>{
   const Y=at(u,v);box('brick',u,Y+.22,v,1.5,.46,.75,col);
   box('stone',u,Y+.44,v,1.61,.12,.84,stone);
   box('stone',u,Y+.48,v,1.33,.06,.62,0x695a41);
   for(let j=-1;j<=1;j++){shape('leaf','foliage',u+j*.43,Y+.66,v,.46,.41,.53,0x529246);
    if(theme!=='alpine')shape('leaf','paint',u+j*.43,Y+.90,v,.18,.19,.20,[0xe84e61,0xf3c64d,0xc64fa8][(j+1+variant)%3]);}
 };
 const lowWall=(u0,v0,u1,v1,color=stone)=>{
  const n=Math.ceil(Math.hypot(u1-u0,v1-v0)/.88),du=(u1-u0)/n,dv=(v1-v0)/n,rot=Math.atan2(du,dv);
  for(let k=0;k<n;k++){let u=u0+du*(k+.5),v=v0+dv*(k+.5),Y=at(u,v);box('brick',u,Y+.31,v,.43,.61,Math.hypot(du,dv)+.025,color,rot);box('stone',u,Y+.64,v,.54,.09,Math.hypot(du,dv)+.03,0xc1b6a2,rot);}
 };
 const barrel=(u,v,col=wood)=>{
  const Y=at(u,v);cyl('wood',u,Y+.43,v,.59,.86,.59,col);for(let k of [-1,1])cyl('metal',u,Y+.43+k*.24,v,.64,.11,.64,0x655b4f);
 };
 const crate=(u,v,color=wood,h=.6)=>{
  const Y=at(u,v);box('wood',u,Y+h*.5,v,.76,h,.73,color);
  for(let j of [-1,1])box('wood',u+j*.27,Y+h*.5,v-.38,.09,h,.07,0xb59065);
  box('wood',u,Y+h*.85,v-.38,.75,.09,.08,0xb59065);
 };
 const umbrella=(u,v,color)=>{
  const Y=at(u,v);cyl('metal',u,Y+1.06,v,.09,2.12,.09,white);
  shape('cone','paint',u,Y+2.13,v,2.23,.80,2.23,color);
  shape('cone','paint',u,Y+2.50,v,.27,.35,.27,white);
  cyl('stone',u,Y+.09,v,.57,.18,.57,stone);
 };
 const lamp=(u,v,col=0xffd28e)=>{
  const Y=at(u,v);cyl('metal',u,Y+.80,v,.12,1.60,.12,metal);box('metal',u,Y+1.56,v,.46,.10,.46,metal);box('lamp',u,Y+1.77,v,.32,.37,.32,col);roof('roof',u,Y+1.96,v,.59,.58,.59,metal);
 };
 const patio=(u,v,w,d)=>{
  // Ground-fitted pavers: local slabs read as a paved courtyard without a
  // single flat rectangle, slab elevations always follow the sampled terrain.
  let nc=Math.ceil(w/.73),nr=Math.ceil(d/.65);if(mobile){nc=Math.max(1,Math.ceil(w/1.05));nr=Math.max(1,Math.ceil(d/.82));}
  for(let j=0;j<nr;j++)for(let i=0;i<nc;i++){const x=u-w*.5+(i+.5)*w/nc,z=v-d*.5+(j+.5)*d/nr,Y=at(x,z);box('paver',x,Y+.038,z,w/nc-.025,.078,d/nr-.024,[0xab9b86,0xb8a791,0x9c9591][(i+2*j+variant)%3]);}
 };
 switch(p.type){
 case 'vines':
  // Wine labels, press and paired barrels, by the row entrances.
  label('VINES',0,at(0,-6)+1.25,-6,2.3,.56,0x584b31);for(let u of [-.94,.94])groundBox('wood',u,-5.91,.12,1.16,.14,wood);
  barrel(-5.7,-3.6);barrel(-5.7,-2.6);crate(5.6,-3.6,0xa87d49);
  break;
 case 'farm':case 'cottage':
  patio(0,-4.1,5.0,2.4);bench(-2.5,-4.1);planter(2.3,-4.0);
  lowWall(-4.6,-3.1,-4.6,1.9);barrel(3.95,.8);crate(4.0,1.8);
  label(p.type==='farm'?'FARM':'CAFE',0,y+2.35,-2.34,1.62,.40,0x4d583b);
  break;
 case 'chalet':case 'snow-shelter':
  patio(0,-4.7,4.3,2.15);bench(-2.5,-4.45,0xa67d53);lamp(2.55,-4.55);
  for(let j=0;j<3;j++)for(let k=0;k<4-j;k++){const u=3.55+k*.34,v=1.4+j*.04,Y=at(u,v)+.19+j*.30;bar('wood',u,Y,v-.53,u,Y,v+.59,.26,0x9f7651);}
  label(p.type==='chalet'?'LODGE':'REST',0,y+2.48,p.type==='chalet'?-2.51:-2.01,1.8,.43,0x315b73);
  break;
 case 'stone-lookout':
  bench(-2.46,2.5);bench(2.46,2.5);lamp(-3.86,-1.08);lamp(3.86,-1.08);
  lowWall(-4.1,3.9,4.1,3.9);
  break;
 case 'storefront':case 'arcade':case 'station':{
  const words=p.type==='arcade'?['ARCADE','TURBO','PIXEL','DRIVE']:p.type==='station'?['METRO','PARK','DEPOT','RALLY']:['CAFE','SUSHI','MOTEL','MOTOR'];
  const h=p.type==='station'?4.1:5.7;
  label(words[variant],0,y+h-.73,-2.70,4.7,.74,[0x23394d,0x6b315a,0x286048,0x6d4230][variant],0xffe6b0,true);
  // Street furniture, display glazing frames, shop frontage paving.
  patio(0,-4.1,7.1,2.3);bench(-2.6,-4.35,accent);planter(2.4,-4.2,[0x396b89,0x86446c,0x467d57,0xb1774c][variant]);
  for(let u of [-4.65,4.65])lamp(u,-3.42,0xc5e6ff);
  for(let u of [-2.96,-1.48,0,1.48,2.96]){box('metal',u,y+1.04,-2.74,.05,1.75,.065,0xa5bac3);box('metal',u,y+.91,-2.74,1.25,.065,.065,0xa5bac3);}
  // Neon-colored side fins and textured brick kick plates.
  for(let u of [-3.86,3.86])box('brick',u,y+.24,0,.17,.48,4.95,0x73757c);
  break;}
 case 'lodge':
  patio(0,-4.7,4.9,2.0);bench(2.65,-4.3,0xb08a63);planter(-2.7,-4.1);barrel(3.7,2);crate(3.7,3);
  label('LODGE',0,y+2.53,-2.54,1.9,.43,0x426a4c);break;
 case 'market':
  patio(0,-3.12,8.7,1.15);bench(0,-4.5);planter(3.6,-4.3);planter(-3.6,-4.3);
  label('MARKET',0,at(0,-5.8)+1.27,-5.8,2.6,.53,accent);
  for(let u of [-1.05,1.05])groundBox('wood',u,-5.7,.12,1.32,.13,wood);
  break;
 case 'trail':case 'boardwalk':
  bench(-3.05,0);lamp(2.7,-3.4);planter(3.1,1.6);
  label(p.type==='trail'?'TRAIL':'PIER',-3.1,at(-3.1,-2.8)+1.30,-2.8,1.55,.46,theme==='island'?0x247b96:0x5a7746);
  groundBox('wood',-3.1,-2.7,.15,1.40,.14,wood);
  break;
 case 'mine':
  label('MINE',0,y+2.32,-2.03,1.5,.4,0x704b34);barrel(3.25,-1.9,0x8d6946);crate(3.25,-.8);
  // Ore wagon with four wheel hubs, not a scenery-blocking full vehicle.
  {const u=3.4,v=3.45,Y=at(u,v);box('metal',u,Y+.47,v,1.25,.54,1.42,0x705a4c);
   for(let a of [-1,1])for(let b of [-1,1]){bar('metal',u+a*.70,Y+.19,v+b*.46,u+a*.77,Y+.19,v+b*.46,.37,0x48423b);bar('metal',u+a*.78,Y+.19,v+b*.46,u+a*.81,Y+.19,v+b*.46,.15,0x938879);}
   for(let i=-1;i<=1;i++)shape('rock','stone',u+i*.3,Y+.79,v,.53,.39,.78,0xa9754c);}
  break;
 case 'strata':
  lowWall(-4.3,-2.65,4.3,-2.65,0xb47a4c);bench(0,-4.7);label('CANYON',-3.6,at(-3.6,-4.4)+1,-4.4,1.8,.49,0x80593b);groundBox('wood',-3.6,-4.28,.15,1.05,.13,wood);break;
 case 'warehouse':
  patio(0,-4.1,5.8,2.2);barrel(-4.2,-1.2,0xadac8c);crate(4.25,-.9);crate(4.25,.2);label('DEPOT',0,y+2.83,-2.46,2.3,.6,0x385e72);break;
 case 'cargo-crane':case 'cargo-yard':
  patio(0,-4.3,6.8,1.4);for(let u of [-3.45,-2.65,2.65,3.45]){const Y=at(u,-2.9);cyl('metal',u,Y+.35,-2.9,.46,.70,.46,variant%2?0xc67d28:0x4084a0);cyl('metal',u,Y+.51,-2.9,.48,.06,.48,0xe9b74e);}
  crate(-4.4,-1.3);crate(4.4,-1.3);lamp(0,-5.4);break;
 case 'shrine':case 'zen-pavilion':case 'garden':
  patio(0,-4.45,3.4,2.15);for(let i=-2;i<=2;i++){const u=i*1.0,Y=at(u,4.1);shape('rock','stone',u,Y+.14,4.1,.55,.30,.47,[0x839a89,0x99aaa1,0x6d877e][(i+2)%3]);}lamp(3.85,3.6,0xffdba6);bench(-3.1,1.9,0xb45f3a);planter(3.1,1.9,0x9c6051);lowWall(-4.6,2.5,-4.6,4.8,0xb6c7a8);
  if(p.type==='garden'){for(let u of [-2.2,2.2]){let Y=at(u,-2.0);box('wood',u,Y+1.06,-2,.22,2.12,.22,0xb5472d);box('wood',u,Y+2.18,-2,.35,.15,.36,0xe35a35);}let Y=Math.max(at(-2.2,-2),at(2.2,-2));box('wood',0,Y+2.26,-2,5.4,.24,.3,0xca442e);box('roof',0,Y+2.46,-2,5.8,.2,.41,0x354d49);}
  break;
 case 'gazebo':
  patio(0,-3.9,4.8,2.2);bench(-2.6,-4.2);planter(2.6,-4.2);for(let u of [-1.9,1.9]){let Y=at(u,-1.10);box('wood',u,Y+.75,-1.1,.15,1.35,2.15,0x9c6940);}break;
 case 'beach-hut':
  patio(0,-3.9,3.5,2.0);umbrella(3.4,-2.95,accent);umbrella(-3.4,-2.95,variant%2?0xf2ca4d:0x3caec4);
  for(let u of [-3.4,3.4]){let v=-1.8,Y=at(u,v);for(const z of [-.65,.65]){const floor=at(u,v+z)-.12,top=Y+.30;if(top>floor)box('wood',u,(floor+top)/2,v+z,.73,top-floor,.15,wood);}box('wood',u,Y+.30,v,.93,.12,1.75,0xbc9061);box('paint',u,Y+.39,v,.78,.12,1.58,variant%2?0x4facca:0xe75742);}
  label('SURF',0,y+2.31,-2.14,1.65,.43,0x277a87);break;
 }
}
