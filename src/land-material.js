import * as T from 'three';
export async function loadLandMaterials(renderer){
 const loader=new T.TextureLoader(),files=['cliff-stone-original.jpg','meadow-original.jpg','shore-sand-original.jpg'];
 const [rock,grass,sand]=await Promise.all(files.map(f=>loader.loadAsync('./assets/pbr/'+f)));
 for(const t of [rock,grass,sand]){t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}
 return {rock,grass,sand};
}
export function naturalMaterial(m,textures,terrain){
 m.roughness=terrain?.91:.86;m.metalness=0;
 m.onBeforeCompile=s=>{
  s.uniforms.rockTex={value:textures.rock};s.uniforms.grassTex={value:textures.grass};s.uniforms.sandTex={value:textures.sand};
  s.vertexShader='varying vec3 naturalWorld; varying vec3 terrainNormal;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec4 nw=vec4(position,1.0);
 #ifdef USE_INSTANCING
 nw=instanceMatrix*nw;
 #endif
 naturalWorld=(modelMatrix*nw).xyz;terrainNormal=normalize(mat3(modelMatrix)*normal);`);
  s.fragmentShader='varying vec3 naturalWorld; varying vec3 terrainNormal; uniform sampler2D rockTex; uniform sampler2D grassTex; uniform sampler2D sandTex;\n'+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 vec3 wn=${terrain?'normalize(terrainNormal)':'normalize(cross(dFdx(naturalWorld),dFdy(naturalWorld)))'};
 vec3 tw=pow(abs(wn),vec3(4.0));tw/=max(.001,tw.x+tw.y+tw.z);
 vec3 rp=naturalWorld*.51+vec3(sin(naturalWorld.z*.37)*.11,sin(naturalWorld.x*.41)*.11,cos(naturalWorld.y*.39)*.11);
 vec3 stone=texture2D(rockTex,rp.zy).rgb*tw.x+texture2D(rockTex,rp.xz).rgb*tw.y+texture2D(rockTex,rp.xy).rgb*tw.z;
 vec3 meadow=texture2D(grassTex,naturalWorld.xz*.72).rgb;
 float slope=smoothstep(.25,.74,wn.y);
 float macro=.86+.14*sin(naturalWorld.x*.6+sin(naturalWorld.z*.51))*sin(naturalWorld.z*.37);
 float wet=1.0-smoothstep(.08,.84,naturalWorld.y);
 vec3 moss=mix(stone,meadow*1.05,slope*.72*macro);
 ${terrain?`vec3 sand=texture2D(sandTex,naturalWorld.xz*.83).rgb;float beach=1.0-smoothstep(.38,1.9,naturalWorld.y);float ao=clamp(length(diffuseColor.rgb)*2.15,.44,1.0);float mossPatch=smoothstep(.1,.45,macro-.7)*smoothstep(.12,.52,wn.y)*.35;vec3 ground=mix(stone*.76,meadow*1.55+vec3(.022,.035,.007),clamp(slope+mossPatch,0.0,1.0));diffuseColor.rgb=mix(ground,sand*.86,beach)*macro*ao*mix(1.0,.58,wet);`:`diffuseColor.rgb=moss*.63*macro*mix(1.0,.53,wet);`}
 float surfaceHeight=dot(diffuseColor.rgb,vec3(.299,.587,.114));
 `);
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 roughnessFactor=mix(roughnessFactor,.34,wet*.75);roughnessFactor=clamp(roughnessFactor+(surfaceHeight-.22)*.18,.22,.99);`);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);
 vec3 grad=sign(det)*(dFdx(surfaceHeight)*r1+dFdy(surfaceHeight)*r2);
 normal=normalize(abs(det)*normal-grad*.085);`);
 };
 m.customProgramCacheKey=()=>terrain?'terrain-triplanar-ao-v1':'stone-triplanar-moss-v1';m.needsUpdate=true;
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
