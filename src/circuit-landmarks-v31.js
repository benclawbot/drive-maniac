// Crafted roadside micro-scenes, shared material/geometry batches. Placements
// are conservative horizontal reservations against ALL road levels.
import * as T from 'three';
import {RELIEF_HELPERS_GLSL,reliefForTexture,installSceneryRelief} from './scenery-relief-v37.js';
import { addMiniatureLandmarkDetail } from './circuit-landmark-details-v32.js';
const TAU=Math.PI*2;
const rngFor=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mod=(i,n)=>(i%n+n)%n;
const radiusFor=b=>b==='vineyard'?8.5:b==='neon'?7.4:7.7;
const motifs={
 vineyard:['vines','farm','vines','market'],
 alpine:['chalet','snow-shelter','chalet','stone-lookout'],
 neon:['storefront','arcade','storefront','station'],
 rainforest:['lodge','trail','lodge','market'],
 canyon:['mine','strata','mine','stone-lookout'],
 docks:['warehouse','cargo-crane','warehouse','cargo-yard'],
 zen:['shrine','zen-pavilion','shrine','garden'],
 autumn:['cottage','gazebo','cottage','market'],
 island:['beach-hut','boardwalk','beach-hut','market'],
};
const fallbackNear=track=>(x,z)=>{
 let d=Infinity;
 for(let i=0;i<track.n;i++){const a=track.samples[i],b=track.samples[(i+1)%track.n],vx=b.x-a.x,vz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*vx+(z-a.z)*vz)/Math.max(1e-8,vx*vx+vz*vz)));
 d=Math.min(d,Math.hypot(x-a.x-t*vx,z-a.z-t*vz));}return {d};
};
export function planCircuitLandmarks(track,spec,{near=fallbackNear(track),ground=()=>1,mobile=false,reserved=[]}={}){
 const b=spec.biome,types=motifs[b];if(!types||!track?.samples?.length)return [];
 const result=[],n=track.n,step=track.length/n,r=radiusFor(b),half=track.width*.5,spacing=mobile?70:58,random=rngFor((spec.seed||81)^0xad3741);
 const gap=(a,b)=>Math.min(mod(a-b,n),mod(b-a,n))*step;
 for(let station=spacing*.30,seq=0;station<track.length-12;station+=spacing,seq++){
   const initial=Math.round(station/step),primary=(seq%2?1:-1);let best=null;
   // A wide bend may have an infield road passing behind it. Try the outside,
   // then nearby stations, never compromise road clearance.
   for(const shift of [0,5,-5,11,-11,17,-17]){
    const i=mod(initial+Math.round(shift/step),n),p=track.samples[i];
    if((track.crossings||[]).some(s=>i>=s.start-8&&i<=s.end+8))continue;
    for(const side of [primary,-primary])for(const off of [half+r+2.1,half+r+5.2,half+r+8.8]){
     const x=p.x+p.nx*off*side,z=p.z+p.nz*off*side;
     if(!(ground.within?.(x,z,r)??true)||near(x,z).d<half+r+1.6||reserved.some(q=>Math.hypot(x-q.x,z-q.z)<(q.r||0)+r+1.3)||result.some(q=>Math.hypot(x-q.x,z-q.z)<q.r+r+2.1||gap(i,q.station)<29))continue;
     const ys=[ground(x,z)];for(let k=0;k<12;k++){let a=k*TAU/12;ys.push(ground(x+Math.cos(a)*r*.8,z+Math.sin(a)*r*.8));}
     if(ys.some(v=>!Number.isFinite(v)||v<.025)||Math.max(...ys)-Math.min(...ys)>(b==='vineyard'?5.5:4.6))continue;
     const quality=Math.abs(shift)*.25+(off-half-r)*.17+(Math.max(...ys)-Math.min(...ys))*.42+(side===primary?0:.35);
     if(!best||quality<best.quality)best={x,z,r,station:i,side,angle:Math.atan2(p.nx*side,p.nz*side),quality,variant:Math.floor(random()*4),type:types[seq%types.length]};
    }
    if(best&&best.quality<1.9)break;
   }
   if(best){delete best.quality;result.push(best);}
 }
 return result;
}
function makeBatches(group,tex){
 const box=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(.48,.5,1,8),leaf=new T.SphereGeometry(.5,7,3),rock=new T.DodecahedronGeometry(.5,0),cone=new T.ConeGeometry(.5,1,12);
 const rp=[-.5,0,-.5,.5,0,-.5,0,.4,-.5,-.5,0,.5,.5,0,.5,0,.4,.5],ri=[0,2,1,3,4,5,0,3,5,0,5,2,1,2,5,1,5,4,0,1,4,0,4,3],roof=new T.BufferGeometry();
 roof.setAttribute('position',new T.Float32BufferAttribute(rp,3));roof.setIndex(ri);roof.computeVertexNormals();roof.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,1,0,0,1,0,.5,1],2));
 const leafP=leaf.attributes.position;for(let i=0;i<leafP.count;i++){const x=leafP.getX(i),y=leafP.getY(i),z=leafP.getZ(i),f=1+.12*Math.sin(x*17+y*19+z*23);leafP.setXYZ(i,x*f,y*f,z*f);}leaf.computeVertexNormals();
 const sharpRoof=roof.toNonIndexed();sharpRoof.computeVertexNormals();
 const geometries={box,cylinder,leaf,rock,cone,roof:sharpRoof},mats={},batches=new Map();
 const opts={stone:{map:tex?.stone||tex?.rock,roughness:.93},wood:{map:tex?.wood||tex?.sand,roughness:.82},brick:{map:tex?.brick||tex?.rock,roughness:.84},brickAlt:{map:tex?.brickAlt||tex?.brick||tex?.rock,roughness:.86},metal:{map:tex?.metal||tex?.rock,roughness:.48,metalness:.42},plaster:{map:tex?.plaster||tex?.sand,roughness:.88},paver:{map:tex?.pavers||tex?.rock,roughness:.93},foliage:{map:tex?.grass,roughness:.9},roof:{map:tex?.roof||tex?.rock,roughness:.66},glass:{roughness:.2,metalness:.3},paint:{roughness:.65},lamp:{emissive:0x525050,emissiveIntensity:.82,roughness:.45}};
 const o=new T.Object3D(),v=new T.Vector3(),up=new T.Vector3(0,1,0);
 function mat(key){if(mats[key])return mats[key];const data=opts[key]||opts.paint,map=data.map?.isTexture?data.map:null;
  const textureKey=key==='paver'?'pavers':key==='foliage'?'grass':key;
  const normalMap=map&&tex?.[textureKey+'Normal']?.isTexture?tex[textureKey+'Normal']:null,roughnessMap=map&&tex?.[textureKey+'Arm']?.isTexture?tex[textureKey+'Arm']:null;
  const packed=reliefForTexture(map,tex),macroPack=packed||tex.rockRelief;
  const m=new T.MeshStandardMaterial({...data,map,normalMap,roughnessMap,normalScale:new T.Vector2(.56,.56)});
  if(key==='foliage')m.userData.weatherSurface='canopy';
  else if(['stone','roof','paver','brick','brickAlt','wood','metal','plaster'].includes(key))m.userData.weatherSurface='trackside';
  if(map){
   // Measured visual repeat size in metres for matching albedo/normal/ARM.
   // Brick courses and timber planks keep consistent scale at all distances.
   const size=({wood:[2.8,1.8],brick:[1.9,1.5],brickAlt:[1.6,1.6],metal:[1.65,2.35],plaster:[2,2],paver:[1.65,1.65],roof:[1.7,1.7],stone:[2.4,2.4],foliage:[1.6,1.6]})[key]||[2,2];
   const uvScale='vec2('+size.map(v=>v.toFixed(3)).join(',')+')';
   m.userData.pbrRepeatMetres=size;
   // Preserve saturated miniature pigments while using scanned luminance and
   // world-scale mapping. Texture repeats never stretch over a tall wall.
   m.onBeforeCompile=s=>{if(macroPack)s.uniforms.dmLandBakedPack={value:macroPack};s.vertexShader='varying vec3 dmLandWorld;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec4 dmLandP=vec4(position,1.);
   #ifdef USE_INSTANCING
   dmLandP=instanceMatrix*dmLandP;
   #endif
   dmLandWorld=(modelMatrix*dmLandP).xyz;`);
   s.fragmentShader='varying vec3 dmLandWorld;\n'+(macroPack?'uniform sampler2D dmLandBakedPack;\n'+RELIEF_HELPERS_GLSL:'')+s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
   vec3 dmLN=normalize(cross(dFdx(dmLandWorld),dFdy(dmLandWorld)));vec3 dmLW=pow(abs(dmLN),vec3(4.));dmLW/=max(.001,dmLW.x+dmLW.y+dmLW.z);
   vec2 dmTextureUv=(dmLW.x>dmLW.y&&dmLW.x>dmLW.z?dmLandWorld.zy:dmLW.y>dmLW.z?dmLandWorld.xz:dmLandWorld.xy)/${uvScale};
   vec3 dmScan=texture2D(map,dmTextureUv).rgb;
   float dmTextureRelief=dot(dmScan,vec3(.21,.72,.07));
   diffuseColor.rgb*=clamp(.53+dmTextureRelief*1.25,.48,1.35);
   ${macroPack?`vec3 dmLandAxis=dmReliefAxis(dmLW);
   vec4 dmLandBaked=texture2D(dmLandBakedPack,dmTextureUv*${packed&&!normalMap?'1.':'0.27'});
   diffuseColor.rgb*=.90+.20*dmLandBaked.b;`:''}
   #endif`).replace('#include <roughnessmap_fragment>',`float roughnessFactor=roughness;
#ifdef USE_ROUGHNESSMAP
 vec3 dmArm=texture2D(roughnessMap,dmTextureUv).rgb;
 roughnessFactor=clamp(mix(roughness,dmArm.g,.80),.22,.99);
 diffuseColor.rgb*=mix(1.,dmArm.r,.18);
#else
 roughnessFactor*=clamp(1.07-(dmTextureRelief-.35)*.20,.83,1.17);
 ${packed?'roughnessFactor=mix(roughnessFactor,dmLandBaked.a,.58);':''}
#endif`).replace('#include <metalnessmap_fragment>',`float metalnessFactor=metalness;
#ifdef USE_ROUGHNESSMAP
 metalnessFactor*=dmArm.b;
#endif`).replace('#include <normal_fragment_maps>',`
#ifdef USE_NORMALMAP_TANGENTSPACE
 vec3 dmNormal=texture2D(normalMap,dmTextureUv).xyz*2.-1.;
 dmNormal.xy*=normalScale;
 mat3 dmTBN=getTangentFrame(-vViewPosition,normal,dmTextureUv);
 normal=normalize(dmTBN*dmNormal);
${packed&&!normalMap?`#else
 normal=dmReliefApply(normal,dmReliefWorld(dmLandBaked.rg,dmLandAxis),.58);`:''}
#endif`);};m.customProgramCacheKey=()=> 'dm32Landmark-'+key+'-baked-v37-'+Boolean(macroPack)+'-'+Boolean(packed);
  }else if(key==='paint'&&tex.plasterRelief){installSceneryRelief(m,tex,{pack:tex.plasterRelief,scale:.80,strength:.16});}mats[key]=m;return m;
 }
 function add(shape,key,x,y,z,sx,sy,sz,c,a=0){if(sx<=0||sy<=0||sz<=0)return;const id=shape+'|'+key;if(!batches.has(id))batches.set(id,{shape,key,poses:[]});o.position.set(x,y,z);o.scale.set(sx,sy,sz);if(a?.isQuaternion)o.quaternion.copy(a);else o.rotation.set(0,a,0);o.updateMatrix();batches.get(id).poses.push({m:o.matrix.clone(),c:new T.Color(c)});}
 function beam(key,a,b,w,c){v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const len=v.length();if(len<.01)return;const q=new T.Quaternion().setFromUnitVectors(up,v.normalize());add('cylinder',key,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,w,len,w,c,q);}
 function finish(){let instances=0,triangles=0,draws=0;for(const [id,b] of batches){const g=geometries[b.shape],m=mat(b.key),mesh=new T.InstancedMesh(g,m,b.poses.length);mesh.name='Crafted landmark '+id;mesh.castShadow=false;mesh.receiveShadow=true;b.poses.forEach((p,i)=>{mesh.setMatrixAt(i,p.m);mesh.setColorAt(i,p.c);});mesh.computeBoundingSphere();group.add(mesh);instances+=b.poses.length;triangles+=b.poses.length*(g.index?.count||g.attributes.position.count)/3;draws++;}return {instances,triangles,draws};}
 return {add,beam,finish};
}
const tint=(hex,f)=>new T.Color(hex).multiplyScalar(f);
export function createCircuitLandmarks(group,track,spec,{near,ground,landTextures={},mobile=false,reserved=[]}={}){
 const reservations=planCircuitLandmarks(track,spec,{near,ground,mobile,reserved}),B=makeBatches(group,landTextures),rng=rngFor((spec.seed||81)^0x123ab);
 const g=ground||(()=>1),theme=spec.biome,counts={};let details=0,detailBeams=0,detailSkipped=0;
 for(const p of reservations){
  counts[p.type]=(counts[p.type]||0)+1;const c=Math.cos(p.angle),s=Math.sin(p.angle);
  const xy=(u,v)=>[p.x+u*c+v*s,p.z-u*s+v*c],height=(u,v)=>g(...xy(u,v));
  const shape=(kind,key,u,y,v,w,h,d,col,rotation=0)=>{const [x,z]=xy(u,v);B.add(kind,key,x,y,z,w,h,d,col,p.angle+rotation);};
  const box=(key,u,y,v,w,h,d,col,a=0)=>shape('box',key,u,y,v,w,h,d,col,a);
  const cyl=(key,u,y,v,w,h,d,col)=>shape('cylinder',key,u,y,v,w,h,d,col);
  const roof=(key,u,y,v,w,h,d,col)=>shape('roof',key,u,y,v,w,h,d,col);
  const bar=(key,u,y,v,x,Y,z,w,col)=>{const a=xy(u,v),b=xy(x,z);B.beam(key,[a[0],y,a[1]],[b[0],Y,b[1]],w,col);};
  function pad(u,v,w,d){
   let low=Infinity,high=-Infinity;
   for(const a of [-.5,-.25,0,.25,.5])for(const b of [-.5,0,.5]){
    const h=height(u+w*a,v+d*b);low=Math.min(low,h);high=Math.max(high,h);
   }
   return {low:low-.18,high:high+.12};
  }
  const lookout=p.type==='stone-lookout',deckY=lookout?pad(0,1.3,8.6,5.5).high:null;
  const y=pad(0,0,6,5).high;
  const stone=theme==='alpine'?0xa8bac5:theme==='canyon'?0xaa6943:0xa99c7d,wood=0x79513b,trim=0xf3e4c7;
  // Foundation and steps connect the architecture to sampled terrain. No
  // exposed floating base or continuous flat platform over a steep hillside.
  function path(u0,v0,u1,v1,width=1.55,color=stone){
   const du=u1-u0,dv=v1-v0,len=Math.hypot(du,dv),n=Math.ceil(len/.72);
   for(let k=0;k<n;k++){
    const t=(k+.5)/n,u=u0+du*t,v=v0+dv*t,step=len/n;
    const bed=pad(u,v,du?step:width,du?width:step),top=height(u,v)+.075;
    box('paver',u,(top+bed.low)/2,v,width,top-bed.low,step+.022,tint(color,.90+rng()*.22),Math.atan2(du,dv));
   }
  }
  function stairs(first,Y,width,run){
   const count=Math.max(2,Math.min(Math.floor(run/.28),Math.ceil((Y-height(0,first-run))/.19)));
   const step=run/count,rise=(Y-height(0,first-run))/(count+1);
   for(let j=0;j<count;j++){
    const v=first-(j+.5)*step,top=Y-(j+1)*rise;
    const {low}=pad(0,v,width,step);
    if(top>low)box('stone',0,(low+top)/2,v,width,top-low,step+.018,stone);
   }
  }
  function footing(w,d,Y=y){
   // Each course of stone continues below the lowest sampled corner.
   const {low}=pad(0,0,w+.32,d+.32);
   box('stone',0,(Y+low)*.5,0,w+.18,Y-low,d+.18,stone);
   box('stone',0,Y-.10,0,w+.32,.21,d+.32,0xbeb8a1);
   for(const side of [-1,1])box('brick',side*(w*.5-.17),Y-.29,0,.48,.21,d+.26,stone);
   stairs(-d*.5-.12,Y,1.84,1.35);
  }
  function house({w=5.2,d=4.2,h=2.8,wall=0xe4c7a0,cap=0x95452d,snow=false,deck=false,canopy=false}={}){
   footing(w,d);box('plaster',0,y+h*.5,0,w,h,d,wall);
   // Base band, timber corner boards, window reveals, painted door trim.
   box('stone',0,y+.23,0,w+.1,.46,d+.1,stone);
   for(const u of [-w*.49,w*.49])for(const v of [-d*.49,d*.49])box('wood',u,y+h*.52,v,.18,h,.19,wood);
   roof('roof',0,y+h,0,w+.62,h*.95,d+.63,cap);
   box('wood',0,y+h-.04,0,w+.62,.19,d+.63,wood);
   // Eaves have actual metal gutters, ridge capping and rainwater pipes.
   const roofY=y+h+(snow?.13:0),ridgeY=roofY+h*.95*.4+.034;
   bar('roof',0,ridgeY,-d*.5-.32,0,ridgeY,d*.5+.32,.105,cap);
   for(const u of [-w*.5-.30,w*.5+.30]){
     bar('metal',u,roofY+.02,-d*.5-.35,u,roofY+.02,d*.5+.34,.10,0x69787c);
     bar('metal',u,roofY+.02,-d*.5+.12,u,Math.max(y+.17,roofY-1.0),-d*.5+.12,.09,0x69787c);
     bar('metal',u,Math.max(y+.17,roofY-1.),-d*.5+.12,u,y+.18,-d*.5+.12,.09,0x69787c);
   }
   for(const u of [-w*.49,w*.49])for(let k=0;k<3;k++)box(theme==='alpine'||theme==='canyon'?'brickAlt':'brick',u,y+.25+k*.34,-d*.5-.013,.27,.25,.13,stone);
   box('wood',0,y+h-.15,-d*.5-.045,w*.86,.11,.12,wood);

   box('stone',w*.22,y+h+.55,-d*.16,.55,1.44,.56,stone);
   box('roof',w*.22,y+h+1.30,-d*.16,.73,.13,.75,cap);
   if(snow)roof('roof',0,y+h+.14,0,w+.69,h*.96,d+.7,0xe8f4ff);
   const front=-d*.5-.035;
   for(const u of [-w*.29,w*.29]){
     box('wood',u,y+1.66,front,.95,1.14,.11,trim);box('glass',u,y+1.66,front-.067,.74,.92,.04,0x668ca1);
     box('wood',u,y+1.66,front-.098,.06,.88,.07,trim);box('wood',u,y+1.66,front-.098,.74,.06,.06,trim);
     box('wood',u,y+1.10,front-.09,1.12,.12,.31,0x804c39);
     const shutter=theme==='alpine'?0x6d8579:theme==='island'?0x397b97:[0x95564a,0x3c8277,0x667f9c,0x968348][p.variant];
     for(const side of [-1,1]){const su=u+side*.67;box('wood',su,y+1.66,front-.045,.34,1.05,.09,shutter);for(let j=0;j<4;j++)box('wood',su,y+1.29+j*.24,front-.10,.31,.055,.055,shutter);}
     box('brickAlt',u,y+2.24,front-.06,1.05,.13,.19,stone);
     if(theme!=='alpine'&&theme!=='canyon'&&theme!=='docks'){
       box('wood',u,y+.99,front-.23,.96,.25,.32,0xa85d39);
       for(let j=-1;j<=1;j++){shape('leaf','foliage',u+j*.27,y+1.21,front-.23,.29,.23,.27,0x4d9d49);shape('leaf','paint',u+j*.27,y+1.34,front-.23,.14,.12,.14,[0xdb5866,0xf6c24a,0xf08a3b][(j+1+p.variant)%3]);}
     }

   }
   box('wood',0,y+1.05,front-.03,1.0,2.1,.14,wood);for(const side of [-1,1])box('wood',side*.51,y+1.06,front-.10,.10,2.18,.14,trim);box('wood',0,y+2.14,front-.10,1.15,.13,.15,trim);box('paint',.35,y+1.06,front-.12,.09,.13,.09,0xe1b969);box('metal',0,y+2.36,front-.13,.34,.12,.34,0x526264);box('lamp',0,y+2.26,front-.24,.20,.18,.20,0xf4d192);
   // Return windows and a finished rear elevation for the orbit camera.
   const frame=snow?0xe0d7c5:theme==='docks'?0x3b525e:wood;
   for(const side of [-1,1]){
    const edge=w*.5;
    for(const z of [-d*.23,d*.23]){
     box('wood',side*(edge+.03),y+1.58,z,.14,1.28,1.22,frame);
     box('glass',side*(edge+.12),y+1.58,z,.055,1,.98,0x547483);
     box('wood',side*(edge+.16),y+1.58,z,.06,1.09,.064,trim);
     box('wood',side*(edge+.16),y+1.74,z,.06,.06,1.04,trim);
     box('stone',side*(edge+.09),y+.95,z,.37,.11,1.36,stone);
     if(snow)box('paint',side*(edge+.12),y+1.02,z,.32,.06,1.32,0xe2eefa);
    }
    const rear=d*.5;
    box('wood',side*w*.26,y+1.60,rear,1.35,1.36,.19,frame);
    box('glass',side*w*.26,y+1.60,rear+.12,1.12,1.10,.07,0x547485);
    box('wood',side*w*.26,y+1.60,rear+.16,.07,1.1,.07,trim);
    box('wood',side*w*.26,y+1.75,rear+.16,1.13,.07,.07,trim);
    box('wood',side*w*.26,y+1,rear+.14,1.44,.13,.27,frame);
    // Exposed rafters, bargeboards and a small louvered gable vent.
    const v=side*(d*.5+.34),peak=y+h+h*.38;
    for(const end of [-1,1])bar('wood',0,peak,v,end*(w*.5+.30),y+h,v,.13,frame);
    box('wood',0,y+h+.37,v,.70,.47,.09,frame);
    for(let j=-1;j<=1;j++)box('paint',0,y+h+.37+j*.105,v+side*.055,.53,.045,.04,0x322c29);
    if(!mobile)for(let j=-2;j<=2;j++)box('wood',side*(edge+.08),y+h-.18,j*d*.217,.45,.17,.13,wood);
   }
   if(theme==='docks'||theme==='canyon'||theme==='island'||theme==='rainforest'){
    const seam=theme==='island'?0xf1e0c5:theme==='rainforest'?0x405950:frame;
    for(let j=0;j<8;j++)box('wood',0,y+.56+j*(h-.7)/8,d*.50+.015,w,.047,.065,seam);
    for(const side of [-1,1])for(let j=-3;j<=3;j++){
     const z=j*d*.147;
     bar('roof',0,ridgeY,z,side*(w*.5+.33),roofY+.02,z,.068,cap);
    }
   }else{
    for(const side of [-1,1]){
     bar('wood',side*w*.46,y+.55,d*.5+.04,side*w*.06,y+h-.16,d*.5+.04,.11,wood);
     box('wood',side*w*.50,y+h-.28,0,.17,.16,d+.18,wood);
    }
   }
   if(deck||canopy){box('wood',0,y+.09,-d*.5-.87,w+.28,.19,1.65,0xa98256);for(const u of [-w*.43,w*.43])box('wood',u,y+1.31,-d*.5-1.43,.17,2.46,.17,wood);
    box('roof',0,y+2.59,-d*.5-.8,w+.46,.20,1.85,cap);
    for(const side of [-1,1]){
     const v=-d*.5-1.43,u=side*w*.43,base=height(u,v)-.22;
     if(y>base)box('stone',u,(y+base)/2,v,.36,y-base,.36,stone);
     bar('wood',u,y+1.93,v,u-side*.55,y+2.53,v,.11,wood);
     box('wood',u*.65,y+.83,v,Math.abs(u)*.70,.11,.13,wood);
     for(let j=0;j<=4;j++)box('wood',u*(.30+j*.17),y+.50,v,.07,.65,.07,trim);
    }
   }
   path(0,-d*.5-1.25,0,-6.3,1.7);
  }
  function vines(){
   // Continuous, aligned trellises with terrain-following earth beds, timber
   // stakes, horizontal wires and grape clusters, not isolated green dots.
   for(let row=0;row<5;row++){
    const u=(row-2)*2.35;
    for(let j=-4;j<=4;j++){
     const v=j*1.24,gy=height(u,v);
     box('stone',u,gy+.04,v,1.22,.16,1.28,tint(0x947452,.81+rng()*.35));
     if(j%2===0)cyl('wood',u,gy+.74,v,.15,1.55,.15,0x7e684b);
     if(j<4){const next=height(u,v+1.24);bar('wood',u,gy+1.17,v,u,next+1.17,v+1.24,.075,0x776c58);}
     for(let k=0;k<2;k++){const vv=v-.28+k*.50,yy=height(u,vv);shape('leaf','foliage',u+(rng()-.5)*.17,yy+1.13,vv,.98,.82,.88,tint(0x639533,.68+rng()*.50),rng());}
     if(j%2===0)shape('leaf','paint',u+.36,gy+.92,v,.23,.42,.29,0x694767);
    }
   }
  }
  function market(){
   for(let i=-1;i<=1;i++){const u=i*3.4,d=2.1,level=pad(u,0,2.7,d),gy=level.high;
    box('stone',u,(level.low+gy)/2,0,2.52,gy-level.low,d+.04,stone);box('wood',u,gy+.48,0,2.5,.9,d,0xa47c55);box('wood',u,gy+.99,0,2.8,.14,d+.25,0xb79262);
    for(let sx of [-1,1])for(let sz of [-1,1])box('wood',u+sx*1.18,gy+1.8,sz*.88,.16,2.05,.16,wood);
    let aw=[0xca4438,0xe4a52c,0x3d9d87][i+1];
    for(let j=-2;j<=2;j++)box('paint',u+j*.58,gy+2.75,0,.60,.16,2.46,j%2===0?aw:0xf8e6cb);
    for(let k=-2;k<=2;k++){shape('leaf','paint',u+k*.38,gy+1.18,-.3,.28,.31,.28,[0xd85c37,0xe7ba39,0x6aa844][(k+2)%3]);}
   }path(-5.8,-2.1,5.8,-2.1,1.8);
  }
  switch(p.type){
   case 'vines':vines();break;
   case 'farm':house({w:5.6,d:4.4,h:3.1,wall:0xe5cf9b});for(let i=0;i<3;i++)box('wood',-4.4,y-.2+i*.28,2.9,.8,.26,1.2,0xb08354);break;
   case 'market':market();break;
   case 'chalet':house({w:5.4,d:4.8,h:3.0,wall:0xa37c56,cap:0x6b4c44,snow:true,deck:true});break;
   case 'snow-shelter':house({w:4.8,d:3.8,h:2.7,wall:0x946e4e,cap:0x4d555b,snow:true});for(let k=0;k<8;k++){const u=k*.70-2.45;let gy=height(u,4.1);box('stone',u,gy+.56,4.1,.72,1.12,.75,tint(0xc5dfed,.91+rng()*.16));}break;
   case 'stone-lookout':{
    // One continuous timber terrace, even where the rear sits on a bank.
    const low=pad(0,1.3,8.6,5.5).low;
    box('stone',0,(low+deckY)/2,1.3,8.42,deckY-low,5.35,stone);
    for(let i=0;i<22;i++)box('wood',0,deckY+.055,-1.31+i*.247,8.52,.11,.242,i%3?0xa97950:0xb78759);
    for(const side of [-1,1]){
     const u=side*4.05;
     for(let j=0;j<4;j++)box('wood',u,deckY+.57,-1.23+j*1.7,.15,1.12,.15,wood);
     for(const h of [.53,1.07])box('wood',u,deckY+h,1.32,.14,.12,5.27,wood);
     for(const x of [1.15,3.80])box('wood',x*side,deckY+1.37,2.62,.18,2.75,.18,wood);
     box('wood',side*2.46,deckY+2.63,2.62,3.15,.18,.24,wood);
     for(let i=0;i<9;i++)box('wood',side*(1.075+.346*i),deckY+2.78,2.55,.22,.13,2.17,0x9f724d);
     bar('wood',side*3.8,deckY+2.03,2.62,side*3.19,deckY+2.60,2.62,.13,wood);
     if(theme==='alpine')box('paint',side*2.46,deckY+2.89,2.55,3.1,.11,2.1,0xe3eff4);
    }
    stairs(-1.43,deckY+.11,2.42,3.65);
    for(const side of [-1,1]){
     const u=side*1.14,Y=height(u,-5.08);
     box('wood',u,Y+.43,-5.08,.14,1.08,.14,wood);
     box('wood',u,deckY+.48,-1.38,.14,1.14,.14,wood);
     bar('wood',u,deckY+1.01,-1.38,u,Y+.93,-5.08,.10,0x895536);
     box('wood',side*2.63,deckY+.99,-1.29,2.88,.10,.14,wood);
     box('wood',side*2.63,deckY+.56,-1.29,2.88,.09,.10,wood);
    }
    break;
   }
   case 'storefront':case 'arcade':case 'station':{
    const w=7.6,d=4.9,h=p.type==='station'?4.1:5.7;footing(w,d);box('plaster',0,y+h*.5,0,w,h,d,[0x406986,0x7b4f77,0x39867d,0x9d6749][p.variant]);
    box('paint',0,y+h+.10,0,w+.22,.27,d+.22,0x444c62);box('paint',0,y+h-.24,-2.54,w+.1,.14,.23,0xabbabb);for(const u of [-w*.47,w*.47])box('plaster',u,y+h*.51,-2.56,.22,h,.23,[0xb8d3dd,0xdca9c3,0xb9e0bb,0xe8c99b][p.variant]);box('paint',0,y+2.33,-2.54,w+.12,.28,.37,0x334d68);
    // Wrap side elevations around the corner and finish the parapet.
    for(const side of [-1,1]){
     box('metal',side*(w*.5-.05),y+h+.32,0,.17,.38,d,0x56738a);
     box('metal',0,y+h+.32,side*(d*.5-.06),w,.38,.17,0x56738a);
     for(const z of [-1.42,0,1.42]){
      box('metal',side*(w*.5+.03),y+h*.5,z-.68,.14,h,.12,0x333d51);
      for(let j=0;j<(h>5?3:2);j++){
       const level=y+1.12+j*1.68;
       box('glass',side*(w*.5+.04),level,z,.11,1.25,1.16,0x243759);
       box('lamp',side*(w*.5+.11),level+.29,z,.05,.45,1.0,j%2?0xffcc8c:0x89bacc);
       box('metal',side*(w*.5+.14),level-.61,z,.25,.09,1.28,0x516681);
      }
     }
     box('metal',side*1.80,y+h+.46,0,1.66,.73,1.75,0xa9b2ba);
     for(let j=-2;j<=2;j++)box('paint',side*1.80,y+h+.84,j*.27,1.42,.04,.14,0x36495a);
    }
    for(let j=-2;j<=2;j++)for(let row=0;row<(h>5?2:1);row++){box('paint',j*1.37,y+3.25+row*1.35,-2.50,1.1,.95,.14,0x24354c);box('lamp',j*1.37,y+3.25+row*1.35,-2.59,.88,.73,.06,(j+row+p.variant)%3?0x9bd7e5:0xffbf62);}
    for(let j=-2;j<=2;j++){box('glass',j*1.42,y+1.0,-2.54,1.3,1.77,.17,0x385065);box('paint',j*1.42-.65,y+1.05,-2.64,.10,2.03,.15,0x53667b);}
    const neon=[0x42dfe5,0xec4aaa,0x7fedac,0xffc570][p.variant];box('lamp',0,y+2.57,-2.76,w+.12,.18,.14,neon);box('lamp',-w*.45,y+h*.60,-2.76,.14,h*.69,.13,neon);
    for(let j=-2;j<=2;j++){box('paint',j*1.46,y+2.15,-2.93,1.45,.19,.7,j%2===0?neon:0xddd0ae);}for(let j=-2;j<=2;j++)box('lamp',j*.34,y+2.98,-2.80,.22,.30,.12,neon);
    path(-5,-3.7,5,-3.7,2.5,0x8395a0);break;}
   case 'lodge':house({wall:0xb18a59,cap:0x52665b,deck:true,w:5.7,d:4.8});break;
   case 'trail':case 'boardwalk':{
    const walk=v=>Math.max(height(-1.5,v),height(0,v),height(1.5,v))+.20;
    for(let k=-7;k<=7;k++){
     const v=k*.72,base=walk(v);
     box('wood',0,base,v,2.93,.18,.71,tint(0xb48e62,.86+rng()*.22));
     for(const u of [-1.38,1.38]){
      const bottom=height(u,v)-.22;
      box('wood',u,(base+bottom)*.5,v,.19,base-bottom,.23,wood);
      if(k%2===0||Math.abs(k)===7){
       box('wood',u,base+.52,v,.14,1.14,.14,wood);
       if(k<7){
        const vv=Math.min(7,k+(k===-7?1:2))*.72;
        for(const h of [.61,1.02])bar('wood',u,base+h,v,u,walk(vv)+h,vv,.095,wood);
       }
      }
     }
    }
    if(p.type==='trail'){for(let u of [-2.7,2.7]){let gy=height(u,2.3);box('wood',u,gy+.96,2.3,.18,1.92,.18,wood);box('paint',u,gy+1.78,2.3,1.6,.55,.15,0xd2ad53);}}
    break;}
   case 'mine':house({w:4.2,d:3.8,h:2.7,wall:0x8c705b,cap:0x634534});for(let j=-3;j<=3;j++){let u=j*.75,gy=height(u,4.3);box('wood',u,gy+.08,4.3,.29,.12,2.8,wood);if(j<3)for(let v of [3.55,5.05])box('paint',u+.38,gy+.17,v,.80,.12,.14,0x695d59);}break;
   case 'strata':{
    for(let j=-2;j<=2;j++){let u=j*1.94,v=Math.sin(j*2)*1.45,gy=height(u,v);for(let k=0;k<3;k++)shape('rock','stone',u+(rng()-.5)*.3,gy+.7+k*1.05,v,3.1-k*.32,1.7,2.8-k*.24,tint(0xb87343,.65+k*.13+rng()*.15),rng()*TAU);}
    path(-4.5,-3.7,4.5,-3.7,1.55,0xc29b6e);break;}
   case 'warehouse':house({w:7,d:4.6,h:3.4,wall:0x899da6,cap:0x6b5651});for(let j=-2;j<=2;j++)box('paint',j*1.3,height(j*1.3,3.1)+.37,3.1,1.14,.8,.85,[0x397f96,0xc77845,0xc2a63b][(j+2)%3]);break;
   case 'cargo-crane':case 'cargo-yard':{
    for(let j=-2;j<=2;j++){const u=j*2.2,gy=height(u,1.8);box('paint',u,gy+.85,1.8,1.95,1.7,3,[0x36899e,0xb85e49,0xdfad42][(j+2)%3]);for(let k=0;k<6;k++)box('paint',u-.8+k*.32,gy+.85,.24,.065,1.57,.14,0x999a85);}
    if(p.type==='cargo-crane'){let gy=height(0,-2);for(let u of [-2.6,2.6])box('paint',u,gy+2.9,-2,.38,5.8,.45,0xd3962d);box('paint',0,gy+5.85,-2,6.6,.55,.55,0xe8b447);bar('paint',2.6,gy+5.55,-2,2.6,gy+4.35,.5,.25,0xc28c26);bar('paint',0,gy+5.55,-2,0,gy+2.3,-2,.055,0x414a52);}
    path(-4.6,-4.1,4.6,-4.1,1.9,0x89969a);break;}
   case 'shrine':case 'zen-pavilion':case 'garden':{
    if(p.type==='shrine'){footing(4.5,3.6);for(let u of [-1.85,1.85])for(let v of [-1.45,1.45])box('wood',u,y+1.6,v,.35,3.2,.36,0xbf4731);box('paint',0,y+.32,0,4.1,.63,3.1,0xd6bf99);roof('roof',0,y+3.0,0,5.7,2.35,4.8,0x305759);roof('roof',0,y+3.66,0,3.65,2.09,3.25,0x38615f);box('wood',0,y+2.6,0,3.9,.23,3.3,0xa93d29);}
    else if(p.type==='zen-pavilion'){footing(4.6,3.8);for(let u of [-1.9,1.9])for(let v of [-1.5,1.5])box('wood',u,y+1.39,v,.26,2.8,.27,0xb84b38);roof('roof',0,y+2.72,0,5.65,2.45,4.7,0x3b6d67);}
    else for(let k=0;k<5;k++){const a=k*TAU/5,u=3*Math.sin(a),v=3*Math.cos(a),gy=height(u,v);shape('rock','stone',u,gy+.25,v,1.1,.8,.95,0x8caaa0,a);}
    if(p.type!=='garden'){
     const shrine=p.type==='shrine',eave=y+(shrine?2.99:2.71);
     for(const side of [-1,1]){
      box('wood',side*1.90,eave-.09,0,.34,.24,4.19,0x812920);
      box('wood',0,eave-.11,side*1.54,4.48,.21,.28,0xbf492b);
      box('roof',side*2.76,eave,0,.22,.17,4.91,0x234340);
      box('wood',side*1.90,y+.92,0,.16,.13,3.1,0xbe4423);
      for(let i=-3;i<=3;i++)box('wood',side*1.90,y+.48,i*.4,.086,.86,.086,0x923526);
      if(shrine){
       box('paint',0,y+1.61,side*1.31,3.38,2,.10,0xffdca3);
       for(let j=-5;j<=5;j++)box('wood',j*.31,y+1.63,side*1.39,.07,2.04,.07,0x5f3327);
       for(let j=-1;j<=1;j++)box('wood',0,y+1.62+.51*j,side*1.40,3.43,.064,.08,0x5f3327);
      }
      bar('metal',side*1.28,eave-.1,-1.56,side*1.28,eave-.47,-1.56,.042,0x443021);
      shape('leaf','lamp',side*1.28,eave-.64,-1.56,.32,.48,.32,0xffad56);
     }
    }
    for(const u of [-3.6,3.6]){let gy=height(u,-2.6);cyl('stone',u,gy+.46,-2.6,.29,.92,.29,0x818f84);box('lamp',u,gy+1.06,-2.6,.55,.34,.55,0xe9c288);roof('roof',u,gy+1.25,-2.6,.89,.87,.88,0x687d75);}
    path(0,-6,0,-2.6,2.2,0xb0b6a4);break;}
   case 'cottage':house({wall:0xe9be88,cap:0x963e2c,w:5,d:4.4});break;
   case 'gazebo':footing(4.6,3.8);for(let u of [-1.9,1.9])for(let v of [-1.5,1.5])box('wood',u,y+1.34,v,.26,2.65,.26,0xa28860);roof('roof',0,y+2.6,0,5.7,2.85,4.75,0x824234);path(0,-6,0,-2.1,1.8);break;
   case 'beach-hut':house({w:4.7,d:4,h:2.6,wall:p.variant%2?0xefa64a:0x68bdac,cap:p.variant%2?0x417c99:0xe6c491,canopy:true});break;
  }
  // Keep every additional object within the deliberately reserved landmark
  // footprint, including its rotated extents. This is stricter than just
  // checking the center against the racing line.
  const fit=(u,v,w,d)=>Math.hypot(u,v)+Math.hypot(w,d)*.5<=p.r;
  const detailShape=(kind,key,u,Y,v,w,h,d,col,rot=0)=>{
   if(!fit(u,v,w,d)){detailSkipped++;return;}details++;shape(kind,key,u,Y,v,w,h,d,col,rot);
  };
  const detailBar=(key,u,Y,v,xx,YY,zz,w,col)=>{if(Math.max(Math.hypot(u,v),Math.hypot(xx,zz))+w*.5>p.r){detailSkipped++;return;}detailBeams++;bar(key,u,Y,v,xx,YY,zz,w,col);};
  addMiniatureLandmarkDetail(p,theme,{height:lookout?()=>deckY+.11:height,y,mobile,shape:detailShape,bar:detailBar,box:(...a)=>detailShape('box',...a),cyl:(...a)=>detailShape('cylinder',...a),roof:(...a)=>detailShape('roof',...a)});
 }
 const stats={...B.finish(),landmarks:reservations.length,types:counts,details,detailBeams,detailSkipped};
 return {reservations,stats,update(){}};
}
