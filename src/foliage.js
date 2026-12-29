import * as T from 'three';
import {leafTransmission, LEAF_TRANS_GLSL} from './cinematic-lighting.js';
// Preserve alpha coverage of each leaf-atlas quadrant through minification.
// Downsample original (uncorrected) colors/alpha; never compound alpha scale.
export function coverageScale(hist,target,floor=74){
 const total=hist.reduce((a,b)=>a+b,0);if(!total||target<=0||target>=1)return 1;
 let covered=0,best=floor,err=Infinity;
 for(let i=255;i>=1;i--){covered+=hist[i];const e=Math.abs(covered/total-target);
  if(e<err-1e-9||(Math.abs(e-err)<1e-9&&Math.abs(i-floor)<Math.abs(best-floor))){best=i;err=e;}}
 return T.MathUtils.clamp((floor-.5)/best,.70,2.3);
}
function coverageMips(image){
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
 const histograms=(pixels,w,h)=>{const hist=Array.from({length:4},()=>new Uint32Array(256));for(let y=0;y<h;y++)for(let x=0;x<w;x++)hist[(x>=w/2?1:0)+(y>=h/2?2:0)][pixels[(y*w+x)*4+3]]++;return hist;};
 let raw=canvas(image.width,image.height),ctx=raw.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 const target=histograms(ctx.getImageData(0,0,raw.width,raw.height).data,raw.width,raw.height).map(h=>h.slice(74).reduce((a,b)=>a+b,0)/h.reduce((a,b)=>a+b,0));
 const out=[image];
 while(raw.width>1||raw.height>1){
  const w=Math.max(1,raw.width>>1),h=Math.max(1,raw.height>>1),next=canvas(w,h),nc=next.getContext('2d',{willReadFrequently:true});nc.imageSmoothingQuality='high';nc.drawImage(raw,0,0,w,h);raw=next;
  if(w>=16&&h>=16){const corrected=canvas(w,h),cc=corrected.getContext('2d'),d=nc.getImageData(0,0,w,h),scales=histograms(d.data,w,h).map((hist,i)=>coverageScale(hist,target[i]));
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=(y*w+x)*4+3;d.data[a]=Math.min(255,Math.round(d.data[a]*scales[(x>=w/2?1:0)+(y>=h/2?2:0)]));}cc.putImageData(d,0,0);out.push(corrected);
  }else out.push(raw);
 }return out;
}
export async function loadFoliage(renderer){
 const t=await new T.TextureLoader().loadAsync('./assets/pbr/leaf-cluster-original.png');
 t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;
 try{t.mipmaps=coverageMips(t.image);t.generateMipmaps=false;t.userData.dmCoverageMips=true;t.needsUpdate=true;}catch{t.generateMipmaps=true;}
t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;
}
// The original browned branch crowns are the placement mask. Each pair paints a local leaf
// spray, NOT two planes across the whole tree. Keep holes between branches and bright tips.
export function leafCards(source,cell,seed){
 const p=source.attributes.position,groups=new Map();source.computeBoundingBox();
 const center=source.boundingBox.getCenter(new T.Vector3()),size=source.boundingBox.getSize(new T.Vector3());size.max(new T.Vector3(.001,.001,.001));
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),key=[Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell)].join(',');
  let q=groups.get(key);if(!q)groups.set(key,q=[0,0,0,0]);q[0]+=x;q[1]+=y;q[2]+=z;q[3]++;
 }
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const pos=[],nor=[],uv=[],colors=[],indices=[];
 for(const [sx,sy,sz,n] of groups.values()){
  if(n<3)continue;const c=new T.Vector3(sx/n,sy/n,sz/n);
  const radial=c.clone().sub(center).divide(size),sky=T.MathUtils.clamp(.52+radial.y,0,1),normal=radial.clone();normal.y+=.22;normal.normalize();
  if(normal.lengthSq()<.01)normal.set(0,1,0);
  const baseHue=rand(),yaw=rand()*Math.PI*2;
  for(let k=0;k<2;k++){
   const a=yaw+k*Math.PI*(.45+.10*rand()),u=new T.Vector3(Math.cos(a),.15*(rand()-.5),Math.sin(a)).normalize(),vv=new T.Vector3(-u.z,1.0+rand()*.65,u.x).normalize();
   const span=cell*(.64+Math.min(1,n/49)*.37+.14*rand()),base=pos.length/3;
   const variant=Math.floor(rand()*4),du=(variant%2)/2,dv=Math.floor(variant/2)/2;
   // Bake local leaf-cluster occlusion into vertex pigment; irregularity at the scale of
   // a branch, not four independent sparkles at the corners of each translucent card.
   const tint=(.49+.44*sky+.14*baseHue)*(.92+.09*rand());
   const warmth=.84+.24*baseHue;
   for(const [x,y,ux,uy] of [[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]]){
    const q=c.clone().addScaledVector(u,x*span).addScaledVector(vv,y*span*(.70+.2*sky)),v=tint*(.93+.07*uy);
    pos.push(q.x,q.y,q.z);nor.push(normal.x,normal.y,normal.z);
    // Small insets avoid bleeding neighbouring sprites under anisotropic sampling.
    uv.push(du+.014+ux*.472,dv+.014+uy*.472);colors.push(v*warmth,v,v*(1.03-.15*baseHue));
   }indices.push(base,base+1,base+2,base,base+2,base+3);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeBoundingSphere();return g;
}
export function leafMaterial(m,texture){
 const species=Number(m.name.match(/(\d+)$/)?.[1]||0);
 // Retain each original species' contour and use forest, maple, amber, plum and coastal crowns.
 const pigments=[0x639242,0x93b44d,0xea621b,0xf2a532,0xb14536,0x42795b,0xa1b54b];
 m.map=texture;m.alphaTest=.29;m.alphaToCoverage=true;m.transparent=false;m.depthWrite=true;m.vertexColors=true;m.roughness=.88;m.side=T.DoubleSide;
 m.color.setHex(pigments[species]??pigments[0]);m.emissive.copy(m.color);m.emissiveIntensity=0;
 m.customProgramCacheKey=()=> 'leaf-branch-transmission-v24';
 m.onBeforeCompile=s=>{
  s.vertexShader='varying float dmPlantTone;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  dmPlantTone=0.5;
  #ifdef USE_INSTANCING
   vec2 rootXZ=instanceMatrix[3].xz;dmPlantTone=.5+.5*sin(dot(rootXZ,vec2(.349,.273)));
  #endif`);
  s.uniforms.dmLeafTransmission=leafTransmission;
  s.fragmentShader='varying float dmPlantTone;\nuniform float dmLeafTransmission;\n'+LEAF_TRANS_GLSL+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    totalEmissiveRadiance=vec3(0.);
    #if NUM_DIR_LIGHTS > 0
      totalEmissiveRadiance=diffuseColor.rgb*dmLeafBacklight(normalize(directionalLights[0].direction),normalize(vViewPosition),normal,dmLeafTransmission);
    #endif`);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
   #ifdef DOUBLE_SIDED
    // Leaves shade as a branch crown, not as two flat cardboard surfaces. gl_FrontFacing
    // should not invert its authored spherical normals on the back of each card.
    normal *= faceDirection;
   #endif`);
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   diffuseColor.rgb*=mix(vec3(.85,.94,1.04),vec3(1.16,1.02,.85),dmPlantTone);`);
 };
 m.needsUpdate=true;
}
