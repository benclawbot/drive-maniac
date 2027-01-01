// Meter-scale architectural finish for existing instanced buildings.
// Reuses the project's licensed Poly Haven scans. No geometry or extra passes.
const walls=new Set(['tower','plaster','pagodaPlaster','villageAnnex','warehouse']);
const trims=new Set(['towerTrim','warehouseDoorTrim','warehouseDoor']);
const panes=new Set(['officeWindow','officeWindowDark','lobbyGlass','window']);

export const ARCH_FACADE_GLSL=`
float dmArchLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float dmArchRand(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float dmArchLine(float coord,float width){
 float v=abs(fract(coord+.5)-.5);return 1.-smoothstep(width,width+max(fwidth(coord)*.7,.003),v);
}
vec4 dmArchFinish(vec2 metres,float height,float seed,float top,vec3 plaster,vec3 masonry,float alternate,float warehouse){
 float p=dmArchLuma(plaster),b=dmArchLuma(masonry);
 float brick=alternate*(1.-top);
 float plasterShade=clamp(.71+p*1.18,.68,1.26);
 float brickShade=clamp(.46+b*2.15,.54,1.32);
 float seam=dmArchLine(metres.y*.61+.19,.012)*dmArchLine(metres.x*.31+seed,.010);
 // Vertical expansion joints, staggered concrete panels and slight weather staining.
 float joint=max(dmArchLine(metres.y*.61+.19,.009)*.7,
 dmArchLine(metres.x*.31+seed+floor(metres.y*.61+.19)*.5,.009)*.78);
 float macro=.5+.5*sin(metres.x*.88+seed*15.7+sin(metres.y*.22)*.72);
 float drip=pow(.5+.5*sin(metres.x*6.7+seed*17.+sin(metres.x*2.7)),5.)
 *(.35+.65*sin(metres.y*.38+seed*8.)*.5+.32);
 float baseDirt=(1.-smoothstep(-.50,-.18,height))*(.07+.17*macro);
 float edgeDirt=smoothstep(.34,.50,height)*(.02+.08*drip);
 float dirt=(baseDirt+edgeDirt+.09*drip)*(1.-top);
 float panel=(1.-joint*.23*(1.-brick))*(.91+.14*macro);
 float value=mix(plasterShade,brickShade,brick)*panel*(1.-dirt);
 // Corrugated warehouse skin has a subtle vertical rib, not a repeated flat UV.
 float rib=dmArchLine(metres.x*3.7+seed,.11)*(1.-top)*warehouse;
 value*=1.-.16*rib;
 float relief=mix(p*.60,b,brick)-joint*.13*(1.-brick)-.12*rib-.14*dirt+seam*.015;
 float rough=clamp(mix(.78,.9,brick)+dirt*.19+(p-.25)*.18,.58,.96);
 return vec4(value,relief,rough,dirt);
}
vec4 dmArchPane(vec2 uv,float seed,float lobby){
 vec2 aa=max(fwidth(uv),vec2(.002));
 vec2 edge=min(uv,1.-uv);
 float frame=smoothstep(.045,.072+aa.x,edge.x)*smoothstep(.065,.105+aa.y,edge.y);
 float mullion=1.-smoothstep(.018,.030+aa.x,abs(uv.x-.5));
 float transom=(1.-smoothstep(.016,.035+aa.y,abs(uv.y-.70)));
 float pane=frame*(1.-mullion)*(1.-transom);
 float blind=(1.-smoothstep(.57,.64,uv.y))*dmArchLine(uv.y*9.+seed,.12);
 blind*=step(.35,seed)*(1.-lobby*.8);
 float interior=.47+.43*smoothstep(.02,.84,uv.y)-.15*blind;
 float reflection=.14+.50*smoothstep(.12,.99,uv.y);
 float sill=(1.-smoothstep(.026,.055+aa.y,abs(uv.y-.048)))*smoothstep(.03,.09,edge.x);
 return vec4(pane,interior,reflection,sill);
}
`;

export function installArchitectureFinish(material,key,textures,night={value:0}){
 const wall=walls.has(key),trim=trims.has(key),pane=panes.has(key);
 if(!wall&&!trim&&!pane)return false;
 const t=textures||{},secondary=wall?(t.brickAlt||t.brick):trim?t.metal:null;
 if(wall&&!material.map)material.map=t.plaster||t.rock||null;
 if(trim&&!material.map)material.map=t.pavers||t.plaster||t.rock||null;
 // Colour is still supplied by each instance. Painted wall brightness comes
 // from real scan luminance, not a brown brick texture overwriting its pigment.
 if(wall){material.emissive?.setHex(0);material.emissiveIntensity=0;material.roughness=.81;material.metalness=0;}
 if(trim){material.roughness=.65;material.metalness=.13;}
 if(pane){material.roughness=.28;material.metalness=.26;}
 material.userData.architectureFinish=key;
 const last=material.onBeforeCompile, prior=material.customProgramCacheKey();
 material.onBeforeCompile=function(s,r){
  last.call(this,s,r);
  if(secondary)s.uniforms.dmArchExtra={value:secondary};
  if(pane)s.uniforms.dmArchNight=night;
  s.vertexShader='varying vec3 dmArchWorld,dmArchLocal; varying vec2 dmArchOrigin;'+(pane?'varying vec2 dmArchUV;':'')+'\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec4 dmArchPos=vec4(position,1.);vec4 dmArchCenter=vec4(0.,0.,0.,1.);
   #ifdef USE_INSTANCING
    dmArchPos=instanceMatrix*dmArchPos;dmArchCenter=instanceMatrix*dmArchCenter;
   #endif
   dmArchWorld=(modelMatrix*dmArchPos).xyz;dmArchOrigin=(modelMatrix*dmArchCenter).xz;
   dmArchLocal=position;${pane?'dmArchUV=uv;':''}`);
  s.fragmentShader='varying vec3 dmArchWorld,dmArchLocal; varying vec2 dmArchOrigin;\n'+(secondary?'uniform sampler2D dmArchExtra;\n':'')+(pane?'varying vec2 dmArchUV;uniform float dmArchNight;\n':'')+ARCH_FACADE_GLSL+s.fragmentShader;
  if(pane){
   const lit=key==='officeWindow'||key==='lobbyGlass',lobby=key==='lobbyGlass';
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float dmGlassSeed=dmArchRand(floor(dmArchOrigin*17.));
    vec4 dmGlass=dmArchPane(dmArchUV,dmGlassSeed,${lobby?'1.':'0.'});
    vec3 dmGlassTint=diffuseColor.rgb;
    vec3 dmReflection=mix(vec3(.035,.066,.100),vec3(.17,.30,.43),dmGlass.z);
    vec3 dmInterior=dmGlassTint*(${lit?'.09+.28*dmGlass.y':'.05+.10*dmGlass.y'});
    vec3 dmFrame=mix(vec3(.045,.060,.072),vec3(.23,.26,.28),dmGlass.w);
    diffuseColor.rgb=mix(dmFrame,dmInterior+dmReflection*.58,dmGlass.x);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.65,.19,dmGlass.x);`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=mix(.13,.38,dmGlass.x);`);
   if(lit)s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    totalEmissiveRadiance*=dmGlassTint*dmGlass.x*dmGlass.y*mix(.13,.92,dmArchNight)*mix(.61,1.,dmGlassSeed);`);
  }else{
   s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
    vec3 dmArchNormal=abs(normalize(cross(dFdx(dmArchWorld),dFdy(dmArchWorld))));
    float dmArchTop=step(.58,dmArchNormal.y);
    vec2 dmArchMetres=dmArchNormal.y>max(dmArchNormal.x,dmArchNormal.z)?dmArchWorld.xz:dmArchNormal.x>dmArchNormal.z?dmArchWorld.zy:dmArchWorld.xy;
    float dmArchSeed=dmArchRand(floor(dmArchOrigin*.71));
    vec3 dmArchMain=vec3(.35);
    #ifdef USE_MAP
    dmArchMain=texture2D(map,dmArchMetres*${trim?'.62':'.71'}).rgb;
    #endif
    vec3 dmArchAlt=${secondary?'texture2D(dmArchExtra,dmArchMetres*'+(trim?'.72':'.34')+').rgb':'dmArchMain'};
    ${trim?`vec4 dmArchDetail=vec4(clamp(.47+dmArchLuma(mix(dmArchAlt,dmArchMain,dmArchTop))*1.8,.52,1.34),dmArchLuma(mix(dmArchAlt,dmArchMain,dmArchTop)),.65,.0);
      dmArchDetail.x*=1.-dmArchLine(dmArchMetres.x*.52,.014)*.16*dmArchTop;`:`float dmArchBrick=mix(.10,.92,step(.48,dmArchSeed))*(1.-smoothstep(.25,.46,dmArchLocal.y)*.42);
      vec4 dmArchDetail=dmArchFinish(dmArchMetres,dmArchLocal.y,dmArchSeed,dmArchTop,dmArchMain,dmArchAlt,${secondary?'dmArchBrick':'0.'},${key==='warehouse'?'1.':'0.'});`}
    diffuseColor.rgb*=dmArchDetail.x;`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(mix(roughnessFactor,dmArchDetail.z,.8),.25,.99);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 dmArchRx=cross(dFdy(-vViewPosition),normal),dmArchRy=cross(normal,dFdx(-vViewPosition));
    float dmArchDet=dot(dFdx(-vViewPosition),dmArchRx);
    vec3 dmArchGrad=sign(dmArchDet)*(dFdx(dmArchDetail.y)*dmArchRx+dFdy(dmArchDetail.y)*dmArchRy);
    normal=normalize(max(abs(dmArchDet),.0000001)*normal-dmArchGrad*${trim?'.022':'.044'});`);
  }
 };
 material.customProgramCacheKey=()=>prior+'-architecture-v62-'+key+'-'+Boolean(secondary);
 material.needsUpdate=true;return true;
}
