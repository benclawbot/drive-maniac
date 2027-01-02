import * as T from 'three';
import {loadPilotStone} from './gpu-assets-v65.js';
import {bindRelief,reliefAvailable} from './scenery-relief-v37.js';
export const EROSION_COLOR_GLSL=`
vec3 dmErosionTone(vec3 base,vec3 eroded,float beach,float exposed){
 float ec=eroded.r*(1.-beach),ed=eroded.g*(1.-beach);
 float effect=mix(.46,1.,exposed);
 base*=1.-.27*ec*effect+.14*ed;
 return mix(base,base*vec3(1.11,1.02,.84),ed*.63);
}
`;

export const BIOME_SCANS=Object.freeze({
 alpine:['snow','rocky-dirt'],neon:['pavers','field-soil'],vineyard:['grass','field-soil'],
 rainforest:['forest-moss','leaf-litter'],canyon:['rocky-dirt','coastal-sand'],docks:['pavers','coastal-sand'],
 zen:['grass','pavers'],autumn:['leaf-litter','forest-moss'],island:['grass','coastal-sand']
});
export const PROP_SCAN_KEYS=Object.freeze({wood:'wood',metal:'metal',brick:'brick',brickAlt:'brick-alt',stone:'stone'});
export async function loadPropScans(renderer,loader,{mobile=false}={}){
 const entries=Object.entries(PROP_SCAN_KEYS),loaded=await Promise.all(entries.map(async ([key,file])=>{
  const [diff,normal,arm]=await Promise.all(['diff','normal','arm'].map(kind=>{const p='./assets/pbr/detail-v32/'+file+'-'+kind+'.jpg';return loadPilotStone(p,()=>loader.loadAsync(p),{renderer,mobile}).catch(()=>null)}));
  for(const [t,color] of [[diff,true],[normal,false],[arm,false]])if(t){t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=!t.isCompressedTexture;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}
  return [[key,diff],[key+'Normal',normal],[key+'Arm',arm]];
 }));
 return Object.fromEntries(loaded.flat());
}
export async function loadLandMaterials(renderer,biome=null,codecOptions={}){
 const loader=new T.TextureLoader(),files=['cliff-stone-original.jpg','meadow-original.jpg','shore-sand-original.jpg'];
 const biomeFiles=BIOME_SCANS[biome];
 const propReady=biomeFiles?loadPropScans(renderer,loader,codecOptions):Promise.resolve({});
 const architecturePbr=biomeFiles?Promise.all(['plaster','roof','pavers'].flatMap(key=>[['Normal','normal'],['Arm','arm']].map(async ([suffix,kind])=>{
  const t=await loader.loadAsync('./assets/pbr/ground-v31/'+key+'-'+kind+'.jpg').catch(()=>null);
  if(t){t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}
  return [key+suffix,t];
 }))).then(Object.fromEntries):Promise.resolve({});
 const extra=biomeFiles?[...biomeFiles,"plaster","roof","pavers"]:[];
 // The packed relief files are regenerated offline and start loading with the
 // diffuse scans. Duplicate materials share one texture, including its mipmaps.
 const reliefFiles={rockRelief:'rock',grassRelief:'meadow',sandRelief:'shore',...(biomeFiles?{biomeBaseRelief:biomeFiles[0],biomeAccentRelief:biomeFiles[1],plasterRelief:'plaster',roofRelief:'roof',paversRelief:'pavers'}:{})};
 const reliefPending=new Map();
 const reliefReady=Promise.all(Object.entries(reliefFiles).map(async ([k,f])=>{
  if(!reliefPending.has(f))reliefPending.set(f,loader.loadAsync('./assets/pbr/ground-v31/'+f+'-relief.png').then(t=>{t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}).catch(()=>null));
  return [k,await reliefPending.get(f)];
 })).then(Object.fromEntries);
 const pending=new Map();
 const loadBiome=f=>{if(!pending.has(f))pending.set(f,loader.loadAsync('./assets/pbr/ground-v31/'+f+'.jpg').catch(()=>null));return pending.get(f);};
 const [rock,grass,sand,detail,erosion,...scans]=await Promise.all([...files.map(f=>loader.loadAsync('./assets/pbr/'+f)),loader.loadAsync('./assets/pbr/bloodshot-stone-v1.png').catch(()=>null),loader.loadAsync('./assets/pbr/erosion-detail-v22.png').catch(()=>null),...extra.map(loadBiome)]);
 for(const t of new Set([rock,grass,sand,...scans].filter(Boolean))){t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}
 if(detail){detail.colorSpace=T.NoColorSpace;detail.wrapS=detail.wrapT=T.RepeatWrapping;detail.generateMipmaps=true;detail.minFilter=T.LinearMipmapLinearFilter;detail.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}
 if(erosion){erosion.colorSpace=T.NoColorSpace;erosion.flipY=false;erosion.wrapS=erosion.wrapT=T.ClampToEdgeWrapping;erosion.generateMipmaps=true;erosion.minFilter=T.LinearMipmapLinearFilter;erosion.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}
 return {rock,grass,sand,detail,erosion,biomeBase:scans[0],biomeAccent:scans[1],plaster:scans[2],roof:scans[3],pavers:scans[4],...await propReady,...await reliefReady,...await architecturePbr};
}
export function naturalMaterial(m,textures,terrain){
 m.roughness=terrain?.91:.86;m.metalness=0;
 const baked=reliefAvailable(textures);
 m.onBeforeCompile=s=>{
  s.uniforms.rockTex={value:textures.rock};s.uniforms.grassTex={value:textures.grass};s.uniforms.sandTex={value:textures.sand};if(textures.detail)s.uniforms.bloodStone={value:textures.detail};if(terrain&&textures.erosion)s.uniforms.erosionDetail={value:textures.erosion};
  s.vertexShader='varying vec3 naturalWorld; varying vec3 terrainNormal;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec4 nw=vec4(position,1.0);
 #ifdef USE_INSTANCING
 nw=instanceMatrix*nw;
 #endif
 naturalWorld=(modelMatrix*nw).xyz;terrainNormal=normalize(mat3(modelMatrix)*normal);`);
  s.fragmentShader='varying vec3 naturalWorld; varying vec3 terrainNormal; uniform sampler2D rockTex; uniform sampler2D grassTex; uniform sampler2D sandTex;\n'+(textures.detail?'uniform sampler2D bloodStone;\n':'')+(terrain&&textures.erosion?'uniform sampler2D erosionDetail;\n'+EROSION_COLOR_GLSL:'')+s.fragmentShader;
  if(baked)bindRelief(s,textures);
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 vec3 faceN=normalize(cross(dFdx(naturalWorld),dFdy(naturalWorld)));
 if(faceN.y<0.)faceN=-faceN;
 vec3 smoothN=${terrain?'normalize(terrainNormal)':'faceN'};
 vec3 wn=normalize(mix(smoothN,faceN,${terrain?'.35':'1.'}));
 // Slope on the actual rendered geometric surface prevents turf projected on vertical
 // wedges even where one endpoint has an upward-facing interpolated vertex normal.
 float slopeUp=min(smoothN.y+.045,faceN.y+.07);
 vec3 tw=pow(abs(wn),vec3(4.0));tw/=max(.001,tw.x+tw.y+tw.z);
 vec3 wp=naturalWorld;
 float outcrop=.5+.5*sin(wp.x*.181+wp.z*.13+sin(wp.x*.36-wp.z*.07));
 vec3 rp=wp*vec3(.38,.49,.39)+vec3(sin(wp.z*.37)*.15,wp.x*.031+wp.z*.014+sin(wp.x*.17)*.15,cos(wp.y*.39)*.11);
 vec3 stone=texture2D(rockTex,rp.zy).rgb*tw.x+texture2D(rockTex,rp.xz).rgb*tw.y+texture2D(rockTex,rp.xy).rgb*tw.z;
 // The tiny blades are baked once into a mipmapped original tile. The second rotated
 // sample works at meadow-patch scale; no per-pixel noise loops or postprocess grain.
 vec2 meadowUV=wp.xz*.63+vec2(sin(wp.z*.42)*.12,cos(wp.x*.33)*.11);
 vec3 turf=texture2D(grassTex,meadowUV).rgb;
 vec2 largeUV=mat2(.85,-.53,.53,.85)*wp.xz*.115+vec2(.17,.41);
 vec3 broad=texture2D(grassTex,largeUV).rgb;
 float swale=clamp(dot(broad,vec3(.35,2.35,.11)),.08,.84);
 // Moss lives in rock recesses on moderately steep faces, not projected vertical blades.
 float moss=smoothstep(.48,.89,slopeUp)*(.17+.29*swale)*outcrop;
 float lithicMoss=smoothstep(.20,.72,slopeUp)*smoothstep(.60,.81,outcrop)*.28;
 vec3 meadow=turf*mix(vec3(.87,1.03,.80),vec3(1.32,1.07,.71),swale);
 float wet=1.0-smoothstep(.10,.97,wp.y);
 float slope=smoothstep(.54,.87,slopeUp+(.5-swale)*.07);
 float macro=.84+.12*outcrop+.15*swale;
 // Non-periodic levels: bedding follows a tilted geological datum shared across crags
 // and terrain. Break up each fissure with exposure/lichen instead of drawing stacked rings.
 float faults=.44*sin(wp.x*.27-wp.z*.17)+.20*sin(wp.z*.66+wp.x*.25);
 float hbed=wp.y*.83+wp.x*.12+wp.z*.063+faults;
 float angle=hbed*6.283185+1.5*sin(hbed*2.14);
 float fissure=(1.0-smoothstep(.032,.18+fwidth(angle)*.58,abs(sin(angle))))*(.45+.55*outcrop);
 float ledge=(.5+.5*cos(angle-.3));
 float exposed=(1.0-smoothstep(.49,.85,slopeUp));
 vec3 slate=stone*mix(vec3(.88,.93,.97),vec3(1.04,.96,.82),outcrop);
 slate*=1.+exposed*(.24*(ledge-.42)-.42*fissure);
 slate+=exposed*ledge*ledge*.010*vec3(1.0,.93,.84);
 ${terrain?`vec3 sand=texture2D(sandTex,wp.xz*.79).rgb;
 float beach=1.0-smoothstep(.46+swale*.44,1.85+swale*.52,wp.y);
 float ao=clamp(length(diffuseColor.rgb)*2.25,.47,1.0);
 vec3 lichen=slate*vec3(.72,1.01,.56);
 vec3 fernDust=mix(mix(slate*.85,lichen,lithicMoss),meadow*1.25+vec3(.005,.009,.002),moss);
 vec3 ground=mix(fernDust,meadow*1.45+vec3(.005,.009,.002),slope);
 diffuseColor.rgb=mix(ground,sand*.88,beach)*macro*ao*mix(1.0,.60,wet);`:`diffuseColor.rgb=mix(mix(slate*.74,slate*vec3(.67,.92,.48),lithicMoss),meadow*1.00,moss*.85)*macro*mix(1.0,.49,wet);`}
 ${textures.detail?`vec3 bsTile=texture2D(bloodStone,rp.zy*.52).rgb*tw.x+texture2D(bloodStone,rp.xz*.52).rgb*tw.y+texture2D(bloodStone,rp.xy*.52).rgb*tw.z;
 float bsWeight=exposed*(1.-moss*.8)${terrain?'*(1.-beach)*(1.-slope)':''};
 diffuseColor.rgb*=1.+(bsTile.r-.511)*bsWeight*.37;
 float bsHeight=(bsTile.g-.518)*bsWeight*.045;`:'vec3 bsTile=vec3(.511,.518,.796);float bsWeight=0.;float bsHeight=0.;'}
 ${terrain&&textures.erosion?`// Actual offline drainage map: no road/mesh displacement. RGB channels
 // are scour, sediment and protection. Texture is in authored metre coordinates.
 vec3 eroded=texture2D(erosionDetail,(wp.xz-vec2(-84.,-64.))/vec2(170.,131.)).rgb;
 float ec=eroded.r*(1.-beach),ed=eroded.g*(1.-beach);
 float effect=mix(.46,1.,exposed);
 diffuseColor.rgb=dmErosionTone(diffuseColor.rgb,eroded,beach,exposed);
 float erosionMicro=(ed*.09-ec*.11)*effect;`:'float erosionMicro=0.;'}
 float surfaceHeight=dot(diffuseColor.rgb,vec3(.299,.587,.114))+bsHeight+erosionMicro;
 ${baked?`// Same projection and blend as the albedo, with explicit baked normal XY.
 vec3 dmRockAxis=dmReliefAxis(tw);
 vec4 dmRockPack=texture2D(dmReliefRock,dmReliefUV(rp,dmRockAxis,1.));
 vec4 dmTurfPack=texture2D(dmReliefBase,meadowUV);
 vec4 dmSandPack=texture2D(dmReliefAccent,wp.xz*.79);
 float dmMacroBaked=texture2D(dmReliefBase,largeUV*.32).b;
 float dmGrassWeight=${terrain?'clamp(slope+moss*.30,0.,1.)':'clamp(moss*.85,0.,1.)'};
 float dmSandWeight=${terrain?'beach':'wet*.10'};
 vec3 dmRockNormal=dmReliefWorld(dmRockPack.rg,dmRockAxis)*smoothstep(.34,.72,max(tw.x,max(tw.y,tw.z)));
 vec3 dmBakedNormal=mix(mix(dmRockNormal,dmReliefWorld(dmTurfPack.rg,vec3(0.,1.,0.)),dmGrassWeight),dmReliefWorld(dmSandPack.rg,vec3(0.,1.,0.)),dmSandWeight);
 vec4 dmBakedFacies=mix(mix(dmRockPack,dmTurfPack,dmGrassWeight),dmSandPack,dmSandWeight);
 diffuseColor.rgb*=.89+.15*dmMacroBaked+.07*dmBakedFacies.b;
 `:''}
 `);
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 roughnessFactor=mix(roughnessFactor,.34,wet*.75);roughnessFactor=clamp(roughnessFactor+(surfaceHeight-.22)*.18+(bsTile.b-.796)*bsWeight*.20,.22,.99);
 ${baked?'roughnessFactor=clamp(mix(roughnessFactor,dmBakedFacies.a,.42*(1.-wet)),.22,.99);':''}`);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);
 vec3 grad=sign(det)*(dFdx(surfaceHeight)*r1+dFdy(surfaceHeight)*r2);
 normal=normalize(max(abs(det),.00000001)*normal-grad*mix(.075,.16,1.0-slope)*${baked?'.55':'1.'});
 ${baked?'normal=dmReliefApply(normal,dmBakedNormal,mix(.52,.74,1.-slope));':''}`);
 };
 m.customProgramCacheKey=()=>(terrain?'terrain-meadow-bed-actual-slope-v10':'stone-lichen-split-actual-slope-v10')+'-bloodshot-'+Boolean(textures.detail)+'-erosion-'+Boolean(terrain&&textures.erosion)+'-relief-v37-'+baked;m.needsUpdate=true;
}
export function replaceRockGeometry(props,variants){
 const proto=[];variants.traverse(o=>{if(o.isMesh)proto.push(o.geometry);});const remap=new Map();
 props.traverse(o=>{if(!o.isMesh||!o.material?.name?.includes('Weathered layered stone'))return;
  if(!remap.has(o.geometry)){
   const source=o.geometry;source.computeBoundingBox();const target=source.boundingBox,sz=target.getSize(new T.Vector3()),center=target.getCenter(new T.Vector3());
   const g=proto[remap.size%proto.length].clone();g.computeBoundingBox();const r=g.boundingBox,rs=r.getSize(new T.Vector3()),rc=r.getCenter(new T.Vector3());
   g.translate(-rc.x,-rc.y,-rc.z);g.scale(sz.x/rs.x,sz.y/rs.y,sz.z/rs.z);g.translate(center.x,center.y,center.z);g.computeBoundingSphere();remap.set(source,g);
  }o.geometry=remap.get(o.geometry);
 });
 return remap.size;
}
