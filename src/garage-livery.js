// Original graphic liveries. Only tint the selected player's paint layer;
// the existing physical lacquer, roughness, dirt, lights, glass, wheels and
// geometry stay untouched. Patterns live in normalized car-group coordinates,
// consistently aligned across all LODs and differently sized car models.
import * as T from 'three';

export const LIVERY_PRESETS=Object.freeze([
 {id:'retro',name:'Sunset Racer',description:'Twin cream racing stripes and sunset chevrons',base:'#F65824',accent:'#FFF0C1',secondary:'#FCAB20'},
 {id:'pop-art',name:'Bubble Pop',description:'Candy-pink polka dots with electric-blue bubbles',base:'#10C8EC',accent:'#FF3EAF',secondary:'#FFEE50'},
 {id:'shards',name:'Prism Attack',description:'Angular geometric colour blocking',base:'#6739F3',accent:'#00F2CD',secondary:'#FFC430'},
 {id:'sunset',name:'Heat Wave',description:'Flowing magenta and gold sunset ribbons',base:'#FA3B74',accent:'#FFBB36',secondary:'#8735DD'},
 {id:'memphis',name:'Mixtape 90',description:'Playful Memphis shapes and candy confetti',base:'#FFF1CA',accent:'#FD4F82',secondary:'#22B7AB'},
 {id:'checker',name:'Turbo Check',description:'Offset racing chequerboard and contrast stripe',base:'#1C39D7',accent:'#FFF1C8',secondary:'#FA4A25'},
 {id:'lightning',name:'Voltage',description:'Jagged lightning bolt on lime-green paint',base:'#9DDF12',accent:'#181B47',secondary:'#00BDE5'},
 {id:'ocean',name:'Tropical Swell',description:'Turquoise surf curves and pink foam',base:'#087EB6',accent:'#39E8C8',secondary:'#FF76A8'},
 {id:'rally',name:'Candy Rally',description:'Retro diagonal rally blocks and two-tone hood',base:'#F64345',accent:'#30B5EF',secondary:'#FBE454'},
 {id:'space',name:'Cosmic Disco',description:'Planet orbits with luminous stars',base:'#291B70',accent:'#F952DC',secondary:'#67DFFD'}
].map((p,i)=>Object.freeze({...p,index:i+1})));
export const GARAGE_CONFIG_KEY='drive-maniac-garage-v51';
export const GARAGE_MODELS=Object.freeze(['gt3','subaru','audi','toyota','hyundai','bmw','ferrari']);
export const DEFAULT_GARAGE_CONFIG=Object.freeze({model:'gt3',preset:'original',base:'#E91D20',accent:'#F2F2E0',secondary:'#171A22',raceNumber:7});
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t;
const validHex=(h,f)=>typeof h==='string'&&/^#[0-9a-f]{6}$/i.test(h)?h.toUpperCase():f;
const presetOf=id=>LIVERY_PRESETS.find(p=>p.id===id);
export function normalizeGarageConfig(value={}){
 const p=presetOf(value?.preset),fallback=p||DEFAULT_GARAGE_CONFIG;
 let raceNumber=value?.raceNumber===null||value?.raceNumber===''?null:Number(value?.raceNumber);
 if(raceNumber!==null)raceNumber=Number.isFinite(raceNumber)?clamp(Math.round(raceNumber),0,99):DEFAULT_GARAGE_CONFIG.raceNumber;
 return {model:GARAGE_MODELS.includes(value?.model)?value.model:'gt3',preset:p?.id||'original',base:validHex(value?.base,fallback.base),accent:validHex(value?.accent,fallback.accent),secondary:validHex(value?.secondary,fallback.secondary),raceNumber};
}
export function garagePresetConfig(id,previous={}){
 const p=presetOf(id)||DEFAULT_GARAGE_CONFIG;
 return normalizeGarageConfig({model:previous.model,preset:p.id||'original',base:p.base,accent:p.accent,secondary:p.secondary,raceNumber:previous.raceNumber===undefined?DEFAULT_GARAGE_CONFIG.raceNumber:previous.raceNumber});
}
function storageDefault(){try{return globalThis.localStorage;}catch{return null;}}
export function loadGarageConfig(storage=storageDefault()){
 try{return normalizeGarageConfig(JSON.parse(storage?.getItem(GARAGE_CONFIG_KEY)||'{}'));}catch{return {...DEFAULT_GARAGE_CONFIG};}
}
export function saveGarageConfig(storage,value){
 const c=normalizeGarageConfig(value);
 try{storage?.setItem(GARAGE_CONFIG_KEY,JSON.stringify(c));}catch{}
 return c;
}
const numericColors=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const smooth=(a,b,x)=>{const t=clamp((x-a)/Math.max(.0001,b-a));return t*t*(3-2*t);};
const strip=(x,center,width,aa=.006)=>1-smooth(width-aa,width+aa,Math.abs(x-center));
const inside=(d,aa=.006)=>1-smooth(-aa,aa,d);
// Pure JS preview/reference painter. Returns two successive blends (accent,
// secondary) and exactly matches the shader's pattern structure at mid-LOD.
export function liveryPattern(config,point,aa=.006){
 const id=presetOf(config?.preset)?.index||0,y=Number(point.y),z=Number(point.z),rawX=Number(point.x);
 const side=smooth(.35,.49,Math.abs(rawX-.5))*(1-smooth(.62,.92,y));
 const x=mix(rawX,rawX<.5?clamp(y)*.31:1-clamp(y)*.31,side*.85),a=Math.abs(x-.5);
 let p=0,q=0;
 if(id===1){p=strip(x,.41,.055,aa)+strip(x,.59,.055,aa);q=inside(z-.22,aa)*inside(Math.abs(z-(.12+.56*a))-.04,aa)+inside(a-.026,aa);}
 else if(id===2){const u=x*5+.5*Math.floor(z*7),v=z*7;p=inside(Math.hypot(fract(u)-.5,fract(v)-.5)-.30,aa*5);q=inside(Math.hypot(fract(u+.5)-.5,fract(v+.5)-.5)-.14,aa*5);}
 else if(id===3){p=inside(z-(.34+1.05*x),aa)*inside(.16-z+.76*x,aa);q=Math.max(inside(.49-.35*x-z,aa)*inside(z-.73+.34*x,aa),inside(.68-z-.20*x,aa)*inside(z-.91+.35*x,aa));}
 else if(id===4){const wave=z+.16*Math.sin(6.28318*x)+.055*Math.sin(14*x);p=strip(wave,.45,.16,aa);q=Math.max(strip(wave,.25,.035,aa),strip(wave,.61,.045,aa));}
 else if(id===5){const u=fract(x*4+.42*Math.floor(z*6))-.5,v=fract(z*6)-.5;
  p=inside(Math.hypot(u-.17,v+.10)-.16,aa*4);const w=fract(x*5+.3*Math.sin(z*16))-.5;
  q=Math.max(inside(Math.max(Math.abs(u+.22),Math.abs(v-.20))-.095,aa*4),inside(Math.abs(w+.15)-.05,aa*4)*inside(Math.abs(v)-.19,aa*4));}
 else if(id===6){const gx=x*5,gz=z*8;
  p=(Math.floor(gx)+Math.floor(gz))%2===0?1:0;p*=inside(.24-a,aa);q=strip(x,.5,.055,aa);p*=1-q;}
 else if(id===7){const bolt=.48+.13*Math.sign(Math.sin(z*16))+.19*(z-.5);
  p=strip(x,bolt,.105,aa);q=Math.max(strip(x,bolt+.13,.035,aa),strip(z,.11,.06,aa));}
 else if(id===8){const wave=z+.22*Math.sin(x*8)+.06*Math.cos(x*17);
  p=smooth(.38-aa,.38+aa,wave);q=strip(wave,.38,.038,aa)+strip(wave,.17,.025,aa);}
 else if(id===9){const diag=z+.67*x;
  p=inside(diag-.56,aa)+inside(1.4-diag,aa);q=Math.max(strip(diag,.58,.055,aa),strip(diag,1.14,.07,aa));}
 else if(id===10){const d=Math.hypot((x-.32)*1.1,(z-.48)*.78);
  p=Math.max(strip(d,.27,.055,aa),strip(d,.42,.019,aa));
  const u=fract(x*7+.8*z)-.5,v=fract(z*8+.5*x)-.5;
  q=Math.max(inside(Math.abs(u)+Math.abs(v)*.58-.14,aa*5),inside(Math.abs(u)*.58+Math.abs(v)-.14,aa*5));}
 return [clamp(p),clamp(q)];
}
export function liveryColorAt(config,point,aa=.006){
 const c=normalizeGarageConfig(config),[p,q]=liveryPattern(c,point,aa),base=numericColors(c.base),accent=numericColors(c.accent),secondary=numericColors(c.secondary);
 return base.map((v,i)=>Math.round(mix(mix(v,accent[i],p),secondary[i],q)));
}
// Compact SVG-like raster swatches using the exact procedural paint pattern.
// The swatch deliberately isolates livery rather than changing camera assets.
export function drawLiverySwatch(canvasOrContext,config){
 const ctx=canvasOrContext?.getContext?canvasOrContext.getContext('2d'):canvasOrContext;
 if(!ctx)return;
 const canvas=ctx.canvas,w=canvas.width||180,h=canvas.height||100;if(!w||!h)return;
 const c=normalizeGarageConfig(config),img=ctx.createImageData(w,h);
 const base=numericColors(c.base),accent=numericColors(c.accent),secondary=numericColors(c.secondary);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(x+.5)/w,v=(y+.5)/h;
  const [p,q]=c.preset==='original'?[strip(v,.41,.055)+strip(v,.59,.055),0]:liveryPattern(c,{x:v,y:.9,z:u});
  const i=(y*w+x)*4;
  for(let k=0;k<3;k++)img.data[i+k]=Math.round(mix(mix(base[k],accent[k],p),secondary[k],q));
  img.data[i+3]=255;
 }
 ctx.putImageData(img,0,0);
 if(c.preset!=='original'&&c.raceNumber!==null){
  const d=Math.min(w,h)*.36,x=w*.77,y=h*.5;
  ctx.fillStyle='#FFF5E4';ctx.fillRect(x-d*.5,y-d*.5,d,d);
  ctx.fillStyle='#1B172A';ctx.font='900 '+Math.round(d*.63)+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(c.raceNumber),x,y+.03*d);
 }
}

const SHADER_DECLARATIONS=`
varying vec3 dmGaragePoint;
varying float dmGarageActive;
uniform float dmGaragePreset,dmGarageNumber;
uniform vec3 dmGarageBase,dmGarageAccent,dmGarageSecondary;
float dmGs(float lo,float hi,float v){return smoothstep(lo,hi,v);}
float dmGStrip(float x,float c,float w,float aa){return 1.-dmGs(max(0.,w-aa),w+aa,abs(x-c));}
float dmGInside(float d,float aa){return 1.-dmGs(-aa,aa,d);}
vec2 dmGPattern(vec3 point,float id,float aa){
 float rawX=point.x,y=point.y,z=point.z;
 float side=dmGs(.35,.49,abs(rawX-.5))*(1.-dmGs(.62,.92,y));
 float x=mix(rawX,rawX<.5?clamp(y,0.,1.)*.31:1.-clamp(y,0.,1.)*.31,side*.85),a=abs(x-.5),p=0.,q=0.;
 if(id<1.5){p=dmGStrip(x,.41,.055,aa)+dmGStrip(x,.59,.055,aa);q=dmGInside(z-.22,aa)*dmGInside(abs(z-(.12+.56*a))-.04,aa)+dmGInside(a-.026,aa);}
 else if(id<2.5){float u=x*5.+.5*floor(z*7.),v=z*7.;p=dmGInside(length(vec2(fract(u)-.5,fract(v)-.5))-.30,aa*5.);q=dmGInside(length(vec2(fract(u+.5)-.5,fract(v+.5)-.5))-.14,aa*5.);}
 else if(id<3.5){p=dmGInside(z-(.34+1.05*x),aa)*dmGInside(.16-z+.76*x,aa);q=max(dmGInside(.49-.35*x-z,aa)*dmGInside(z-.73+.34*x,aa),dmGInside(.68-z-.20*x,aa)*dmGInside(z-.91+.35*x,aa));}
 else if(id<4.5){float wave=z+.16*sin(6.28318*x)+.055*sin(14.*x);p=dmGStrip(wave,.45,.16,aa);q=max(dmGStrip(wave,.25,.035,aa),dmGStrip(wave,.61,.045,aa));}
 else if(id<5.5){float u=fract(x*4.+.42*floor(z*6.))-.5,v=fract(z*6.)-.5;p=dmGInside(length(vec2(u-.17,v+.10))-.16,aa*4.);float w=fract(x*5.+.3*sin(z*16.))-.5;q=max(dmGInside(max(abs(u+.22),abs(v-.20))-.095,aa*4.),dmGInside(abs(w+.15)-.05,aa*4.)*dmGInside(abs(v)-.19,aa*4.));}
 else if(id<6.5){vec2 g=vec2(x*5.,z*8.);float checker=1.-mod(floor(g.x)+floor(g.y),2.);float edge=min(min(fract(g.x),1.-fract(g.x)),min(fract(g.y),1.-fract(g.y)));p=mix(.5,checker,dmGs(0.,aa*6.,edge))*dmGInside(.24-a,aa);q=dmGStrip(x,.5,.055,aa);p*=1.-q;}
 else if(id<7.5){float bolt=.48+.13*sign(sin(z*16.))+.19*(z-.5);p=dmGStrip(x,bolt,.105,aa);q=max(dmGStrip(x,bolt+.13,.035,aa),dmGStrip(z,.11,.06,aa));}
 else if(id<8.5){float wave=z+.22*sin(x*8.)+.06*cos(x*17.);p=dmGs(.38-aa,.38+aa,wave);q=dmGStrip(wave,.38,.038,aa)+dmGStrip(wave,.17,.025,aa);}
 else if(id<9.5){float d=z+.67*x;p=dmGInside(d-.56,aa)+dmGInside(1.4-d,aa);q=max(dmGStrip(d,.58,.055,aa),dmGStrip(d,1.14,.07,aa));}
 else{float d=length(vec2((x-.32)*1.1,(z-.48)*.78));p=max(dmGStrip(d,.27,.055,aa),dmGStrip(d,.42,.019,aa));float u=fract(x*7.+.8*z)-.5,v=fract(z*8.+.5*x)-.5;q=max(dmGInside(abs(u)+abs(v)*.58-.14,aa*5.),dmGInside(abs(u)*.58+abs(v)-.14,aa*5.));}
 return clamp(vec2(p,q),0.,1.);
}
// Race number mark: real painted panel and crisp seven-segment digits,
// no texture fetch. Suppress fine lettering as the car approaches pixel size.
float dmGRect(vec2 p,vec2 halfSize,float aa){return dmGInside(max(abs(p.x)-halfSize.x,abs(p.y)-halfSize.y),aa);}
float dmGDigit(vec2 p,float n,float aa){
 if(n<0.)return 0.;
 // Digit encoded with seven binary segment conditions; no bitwise ops.
 float a=float(n!=1.&&n!=4.),b=float(n!=5.&&n!=6.),c=float(n!=2.);
 float d=float(n!=1.&&n!=4.&&n!=7.),e=float(n==0.||n==2.||n==6.||n==8.);
 float f=float(n!=1.&&n!=2.&&n!=3.&&n!=7.),g=float(n!=0.&&n!=1.&&n!=7.);
 return max(max(max(a*dmGRect(p-vec2(0.,.70),vec2(.35,.075),aa),d*dmGRect(p-vec2(0.,-.70),vec2(.35,.075),aa)),g*dmGRect(p,vec2(.35,.075),aa)),
 max(max(f*dmGRect(p-vec2(-.36,.36),vec2(.075,.26),aa),b*dmGRect(p-vec2(.36,.36),vec2(.075,.26),aa)),
 max(e*dmGRect(p-vec2(-.36,-.36),vec2(.075,.26),aa),c*dmGRect(p-vec2(.36,-.36),vec2(.075,.26),aa))));
}
vec3 dmGNumber(vec3 color,vec3 p,float num,float aa){
 if(num<0.||aa>.038)return color;
 // On the hood, use +Z as the car nose; side doors face either outward X.
 vec2 hood=vec2((p.x-.50)/.26,(p.z-.77)/.19);
 vec2 side=vec2((p.z-.49)/.23,(p.y-.44)/.29)*vec2(p.x>.5?-1.:1.,1.);
 bool sideVisible=abs(p.x-.5)>.39&&p.y<.76;
 vec2 coord=sideVisible?side:hood;
 float board=dmGRect(coord,vec2(.5),aa*3.);
 if(board<.001)return color;
 float tens=floor(num/10.),ones=mod(num,10.);
 vec2 ncoord=coord*vec2(2.2,1.7);
 float digits=tens<1.?dmGDigit(ncoord,ones,aa*5.):max(dmGDigit((ncoord+vec2(.53,0.))*vec2(1.15,1.),tens,aa*5.),dmGDigit((ncoord-vec2(.53,0.))*vec2(1.15,1.),ones,aa*5.));
 return mix(color,mix(vec3(.94,.90,.82),vec3(.009,.012,.022),digits),board*(1.-dmGs(.023,.038,aa)));
}
`;
const VERT_DECLARATIONS=`
uniform mat4 dmGarageLocalToCar;
uniform vec3 dmGarageMin,dmGarageExtent;
varying vec3 dmGaragePoint;
varying float dmGarageActive;
#ifdef USE_INSTANCING
attribute float dmGaragePlayer;
#endif
`;
const VERT_BODY=`
dmGaragePoint=clamp(((dmGarageLocalToCar*vec4(position,1.)).xyz-dmGarageMin)/dmGarageExtent,0.,1.);
dmGarageActive=1.;
#ifdef USE_INSTANCING
dmGarageActive=dmGaragePlayer;
#endif
`;
const FRAG_BODY=`
if(dmGarageActive>.5&&dmGaragePreset>.5){
 float dmGarageAA=clamp(max(length(dFdx(dmGaragePoint)),length(dFdy(dmGaragePoint)))*.70,.0018,.055);
 vec2 dmGarageMask=dmGPattern(dmGaragePoint,dmGaragePreset,dmGarageAA);
 vec3 dmGaragePaint=mix(mix(dmGarageBase,dmGarageAccent,dmGarageMask.x),dmGarageSecondary,dmGarageMask.y);
 diffuseColor.rgb=dmGNumber(dmGaragePaint,dmGaragePoint,dmGarageNumber,dmGarageAA);
}
`;

function vec(v,fallback){
 if(v?.isVector3)return v.clone();
 if(Array.isArray(v))return new T.Vector3(...v.slice(0,3));
 if(v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z))return new T.Vector3(v.x,v.y,v.z);
 return new T.Vector3(...fallback);
}
function color(hex){return new T.Color(hex);}
// Browser-only loader. These masks contain a single grayscale channel;
// upload R8 rather than wasting four channels of integrated-GPU memory.
// A 4096² source becomes a bounded 2048² texture (5.33 MiB incl. mips),
// and conservative thresholding retains original logos at filtered edges.
export async function loadGaragePaintMask(url,{maxSize=2048,loader=new T.TextureLoader(),doc=globalThis.document}={}){
 const source=await loader.loadAsync(url);
 try{
  const image=source.image,width=image?.width||image?.naturalWidth,height=image?.height||image?.naturalHeight;
  if(!width||!height||!doc?.createElement)throw new Error('Invalid garage paint mask image');
  const scale=Math.min(1,clamp(Math.round(maxSize)||2048,32,2048)/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  const canvas=doc.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw new Error('Cannot decode garage paint mask');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,w,h);
  const rgba=ctx.getImageData(0,0,w,h).data,red=new Uint8Array(w*h);
  for(let i=0;i<red.length;i++)red[i]=rgba[i*4];
  const mask=new T.DataTexture(red,w,h,T.RedFormat,T.UnsignedByteType);
  mask.name='Protected garage atlas paint';mask.flipY=false;mask.wrapS=mask.wrapT=T.RepeatWrapping;
  mask.colorSpace=T.NoColorSpace;mask.generateMipmaps=true;mask.minFilter=T.LinearMipmapLinearFilter;mask.magFilter=T.LinearFilter;mask.needsUpdate=true;
  return mask;
 }finally{source.dispose();}
}

export function createGarageLiveryController(initial=DEFAULT_GARAGE_CONFIG){
 let config=normalizeGarageConfig(initial);
 const uniforms={dmGaragePreset:{value:presetOf(config.preset)?.index||0},dmGarageNumber:{value:config.raceNumber??-1},dmGarageBase:{value:color(config.base)},dmGarageAccent:{value:color(config.accent)},dmGarageSecondary:{value:color(config.secondary)}};
 const bound=new WeakMap();
 function setConfig(value){
  config=normalizeGarageConfig(value);uniforms.dmGaragePreset.value=presetOf(config.preset)?.index||0;uniforms.dmGarageNumber.value=config.raceNumber??-1;
  uniforms.dmGarageBase.value.set(config.base);uniforms.dmGarageAccent.value.set(config.accent);uniforms.dmGarageSecondary.value.set(config.secondary);
  return {...config};
 }
 function bindMaterial(material,{geometry,localToCar,bounds,capacity=10,paintUVBounds=null,paintMask=null}={}){
  if(!material)throw new TypeError('livery requires a paint material');
  if(bound.has(material))return bound.get(material);
  const min=vec(bounds?.min,[-1,0,-2.1]),max=vec(bounds?.max,[1,1.35,2.1]),extent=max.clone().sub(min);
  extent.set(Math.max(.001,extent.x),Math.max(.001,extent.y),Math.max(.001,extent.z));
  const matrix=localToCar?.isMatrix4?localToCar.clone():localToCar?.length===16?new T.Matrix4().fromArray(localToCar):new T.Matrix4();
  const existing=material.onBeforeCompile,priorKey=material.customProgramCacheKey;
  // Subaru's source atlas has an explicitly authored blue paint tile. Never
  // recolor unclassified mixed atlases: only caller-verified UV bounds opt in.
  const mask=Array.isArray(paintUVBounds)&&paintUVBounds.length===4&&paintUVBounds.every(Number.isFinite)&&paintUVBounds[2]>paintUVBounds[0]&&paintUVBounds[3]>paintUVBounds[1]?new T.Vector4(...paintUVBounds):null;
  const maskTexture=paintMask?.isTexture?paintMask:null,masked=!!(mask||maskTexture);
  let attr=null;capacity=clamp(Math.round(capacity)||10,1,256);
  if(geometry){
   attr=geometry.getAttribute('dmGaragePlayer');
   if(!attr||attr.count!==capacity){attr=new T.InstancedBufferAttribute(new Float32Array(capacity),1);attr.setUsage(T.DynamicDrawUsage);geometry.setAttribute('dmGaragePlayer',attr);}
  }
  material.onBeforeCompile=function(shader,renderer){
   if(existing)existing.call(this,shader,renderer);
   Object.assign(shader.uniforms,uniforms,{dmGarageLocalToCar:{value:matrix},dmGarageMin:{value:min},dmGarageExtent:{value:extent}});
   const maskVertex=masked?'varying vec2 dmGaragePaintUV;\n':'';
   const maskVertexBody=masked?'dmGaragePaintUV=uv;\n':'';
   shader.vertexShader=VERT_DECLARATIONS+maskVertex+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+VERT_BODY+maskVertexBody);
   if(mask)shader.uniforms.dmGaragePaintUVBounds={value:mask};
   if(maskTexture)shader.uniforms.dmGaragePaintMask={value:maskTexture};
   const paintBody=masked?FRAG_BODY.replace('diffuseColor.rgb=dmGNumber(dmGaragePaint,dmGaragePoint,dmGarageNumber,dmGarageAA);', 'diffuseColor.rgb=mix(diffuseColor.rgb,dmGNumber(dmGaragePaint,dmGaragePoint,dmGarageNumber,dmGarageAA),dmGAtlasPaint(dmGaragePaintUV,diffuseColor.rgb));'):FRAG_BODY;
   // Chain into the established finish after its racing stripes but before
   // deposited dirt. Generic PBR paint gets the same pattern after color.
   const needle='// Small, irregular spray clusters behind the wheels';
   const fragment=shader.fragmentShader.includes(needle)?shader.fragmentShader.replace(needle,paintBody+'\n'+needle):
    shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+paintBody);
   const maskFrag=masked?`varying vec2 dmGaragePaintUV;
${mask?'uniform vec4 dmGaragePaintUVBounds;':''}
${maskTexture?'uniform sampler2D dmGaragePaintMask;':''}
float dmGAtlasPaint(vec2 uv,vec3 tint){
 ${mask?`bool inPaint=all(greaterThan(uv,dmGaragePaintUVBounds.xy))&&all(lessThan(uv,dmGaragePaintUVBounds.zw));
 float range=inPaint?smoothstep(.07,.18,tint.b-tint.r)*smoothstep(.035,.13,tint.b-tint.g):0.;`:'float range=1.;'}
 ${maskTexture?'range*=smoothstep(.40,.85,texture2D(dmGaragePaintMask,uv).r);':''}
 return range;
}
`:'';
   shader.fragmentShader=SHADER_DECLARATIONS+maskFrag+fragment;
  };
  material.customProgramCacheKey=()=>String(priorKey?.call(material)||'')+'-garage-patterns-v51'+(mask?'-protected-blue-atlas':'')+(maskTexture?'-mask-texture':'');
  material.needsUpdate=true;
  let previous=-2;
  function setPlayerIndex(index){
   if(!attr)return;
   index=Number.isInteger(index)&&index>=0&&index<capacity?index:-1;
   if(previous===index)return;
   attr.array.fill(0);if(index>=0)attr.array[index]=1;attr.needsUpdate=true;previous=index;
  }
  const binding={setPlayerIndex,attribute:attr,configUniforms:uniforms};bound.set(material,binding);return binding;
 }
 return {setConfig,bindMaterial,get config(){return {...config};},uniforms};
}
