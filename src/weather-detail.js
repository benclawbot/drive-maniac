// All circuits: season response attached to the existing materials, not duplicate
// landscape geometry. All authored content here is procedural; no external assets.
import * as THREE from 'three';

const clamp01=x=>Math.max(0,Math.min(1,x));
export const weatherNumber=w=>w==='rain'?1:w==='snow'?2:0;

export function winterSurface(object='',material='',role=null){
  if(/scanned asphalt|paint.*gt3|gt3.*paint|windscreen|vehicle|glass/i.test(material))return null;
  if(Object.hasOwn(slopeBands,role))return role;
  if(/hero terrain vertex color|layered terrain vertex color/i.test(material))return 'earth';
  if(/weathered layered stone/i.test(material))return 'rock';
  if(/leaf shade|far real botanical silhouettes/i.test(material))return 'canopy';
  if(/grass tuft|grounded meadow grass|daisy|meadow flower|wildflower|magenta bloom/i.test(material)||/grounded meadow grass/i.test(object))return 'meadow';
  if(/bark brown/i.test(material))return 'bark';
  if(/curb red|curb ivory/i.test(material))return 'paintedCurb';
  if(/rounded graphite impact barrier|cast grey slab|sleepers distressed|textured tread and bead rubber/i.test(material)||/wide (?:barrier|painted kerb)|protective tyre bundles|barrier posts/i.test(object))return 'trackside';
  if(/autumn debris along road/i.test(object))return 'leafLitter';
  return null;
}

// Different accumulation by exposure. Mud/water at the coast should still read;
// a small amount of windblown powder clings to trunks but not their entire side.
const slopeBands={earth:[.12,.60,.96],rock:[.28,.80,.94],canopy:[-.12,.63,.87],
  meadow:[-.25,.43,.95],paintedCurb:[.35,.79,.945],bark:[.56,.97,.42],trackside:[.30,.73,.96],leafLitter:[-.20,.30,.97]};
export function approximateSnowCap(kind,up,altitude,exposure=.5){
  const [a,b,gain]=slopeBands[kind];let x=clamp01(((kind==='paintedCurb'?Math.abs(up):up)+(exposure-.5)*.35-a)/(b-a));
  const coast=['earth','rock'].includes(kind)?clamp01((altitude-.38)/.78):1;
  return x*x*(3-2*x)*gain*coast;
}
function installSeason(material,kind,uniform){
  const old=material.onBeforeCompile,key=material.customProgramCacheKey.bind(material);
  const [lo,hi,gain]=slopeBands[kind],limits=x=>Number(x).toFixed(3);
  material.onBeforeCompile=function(s,renderer){
    old.call(this,s,renderer);s.uniforms.wxSeason=uniform;
    s.vertexShader='varying vec3 wxWorld; varying float wxUp;\n'+s.vertexShader;
    // Use the fully transformed normal. Correct for glTF transforms, instancing,
    // non-uniform tree scales, and original non-flat leaf normals.
    s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 wxP=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wxP=instanceMatrix*wxP;
      #endif
      wxWorld=(modelMatrix*wxP).xyz;
      wxUp=dot(normalize(transformedNormal),viewMatrix[1].xyz);`);
    s.fragmentShader='varying vec3 wxWorld; varying float wxUp; uniform float wxSeason;\n'+s.fragmentShader;
    // After the land shader's textures and AO have run. Preserve authored
    // crevice contrast below the snow; leave track markings and shadows legible.
    const coast=(kind==='earth'||kind==='rock')?'smoothstep(.38,1.16,wxWorld.y)':'1.';
    const canopy=kind==='canopy'||kind==='meadow'||kind==='leafLitter';
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      float wxCoverage=0.;
      if(wxSeason>1.5){
        float wxDrift=.5+.22*sin(dot(wxWorld.xz,vec2(.63,.27))+.85*sin(wxWorld.z*.34))+
                            .17*sin(dot(wxWorld,vec3(1.37,.65,-.92)))+.10*sin(dot(wxWorld,vec3(3.21,.50,2.34)));
        float wxLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        wxCoverage=smoothstep(${limits(lo)},${limits(hi)},${kind==='paintedCurb'?'abs(wxUp)':'wxUp'}+(wxDrift-.5)*.35)*${limits(gain)}*${coast};
        ${canopy?'diffuseColor.rgb=vec3(wxLuma*.44+.012,wxLuma*.45+.009,wxLuma*.42+.005);':''}
        // Preserve the alpha-tested geometry and silhouette. Snow is a material
        // change, not deletion of entire authored branches.
        vec3 wxSnow=mix(vec3(.51,.64,.76),vec3(.85,.90,.92),clamp(wxDrift*.78+.09+wxLuma*.25,0.,1.));
        wxSnow*=mix(.76,1.,smoothstep(.015,.29,wxLuma));
        diffuseColor.rgb=mix(diffuseColor.rgb,wxSnow,wxCoverage);
      }else if(wxSeason>.5){
        // Rain wets existing biome pigment; autumn comes from the authored biome.
        diffuseColor.rgb*=${kind==='earth'||kind==='rock'?'vec3(.78,.82,.85)':'vec3(.84,.90,.93)'};
      }
      #include <normal_fragment_begin>`);
    // Insert before BRDF initialization, after any additional patch which
    // modifies the stock roughness chunk. Snow is porous, never mirror-like.
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      if(wxSeason>1.5){roughnessFactor=mix(roughnessFactor,.86,wxCoverage);metalnessFactor*=1.-wxCoverage;}
      else if(wxSeason>.5){roughnessFactor=max(.27,roughnessFactor-${kind==='bark'?'.05':'.105'});}
      #include <normal_fragment_begin>`);
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(wxSeason>1.5)totalEmissiveRadiance*=${canopy?'.035':'1.-wxCoverage*.94'};
`);
  };
  material.customProgramCacheKey=()=>key()+'-all-circuit-season-v60-'+kind;material.needsUpdate=true;
}

export function createSeasonResponse(scene){
  const uniform={value:0},seen=new WeakSet();let materials=0;
  scene.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m?.isMeshStandardMaterial||seen.has(m))continue;
    const kind=winterSurface(o.name,m.name,m.userData?.weatherSurface);if(!kind)continue;
    installSeason(m,kind,uniform);seen.add(m);materials++;
  }});
  let hemi=null;scene.traverse(o=>{if(!hemi&&o.isHemisphereLight)hemi=o;});
  const sky=hemi?.color.clone(),ground=hemi?.groundColor.clone(),intensity=hemi?.intensity;
  return {uniform,materials,setWeather(w){
    uniform.value=weatherNumber(w);
    if(hemi){if(w==='rain'){hemi.color.setHex(0xc5d8f1);hemi.groundColor.setHex(0x3e4349);hemi.intensity=intensity*1.05;}
      else if(w==='snow'){hemi.color.setHex(0xd0e6ff);hemi.groundColor.setHex(0x94a7bc);hemi.intensity=intensity*1.10;}
      else if(w==='night'){hemi.color.setHex(0x93b4e7);hemi.groundColor.setHex(0x253249);hemi.intensity=intensity*.235;}
      else{hemi.color.copy(sky);hemi.groundColor.copy(ground);hemi.intensity=intensity;}}
  }};
}

// Physical rain and snow: one persistent typed-array world-space particle
// pool, one existing instanced batch, no scene copies, textures, or new pass.
// Three's world Y is up. Diameter-based air drag sets real terminal velocity;
// the field is recycled only at faded boundaries, never dragged by the car.
export function rainTerminalSpeed(diameterMM){
  return Math.max(.75,9.65-10.3*Math.exp(-.60*diameterMM));
}
const wxRamp=(a,b,x)=>{const q=clamp01((x-a)/(b-a));return q*q*(3-2*q);};
export function createWeatherParticlePool(count){
  const centers=new Float32Array(count*4),motion=new Float32Array(count*4),phase=new Float32Array(count),size=new Float32Array(count),span=new Float32Array(count),height=new Float32Array(count),fall=new Float32Array(count);
  let seed=0x35c64a93,mode=0,px=0,py=0,pz=0,t=0,ground=0;
  const stats={frames:0,localGroundRecycles:0,boundaryWraps:0,meanFall:0};
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  function reset(x,y,z,weather){
    seed=0x35c64a93;mode=weather;t=0;ground=y;stats.frames=stats.localGroundRecycles=stats.boundaryWraps=0;
    for(let i=0;i<count;i++){
      const j=i*4,near=random()<.72,r=random(),p=random(),s=span[i]=near?23:61,h=height[i]=near?17:31;
      phase[i]=p;size[i]=mode===1?.65+3.15*Math.pow(r,1.9):.018+.047*r;
      fall[i]=mode===1?rainTerminalSpeed(size[i]):.48+1.05*r;
      centers[j]=x+(random()-.5)*s;centers[j+1]=ground-.10+random()*h;centers[j+2]=z+(random()-.5)*s;
      centers[j+3]=size[i];
      motion[j]=mode===1?1.75:.48;motion[j+1]=-fall[i];motion[j+2]=mode===1?.24:.13;motion[j+3]=0;
    }
  }
  function update(dt,car,newMode){
    if(newMode===0){mode=0;return false;}
    if(![car.x,car.y,car.z].every(Number.isFinite))return false;
    let x=car.x,y=car.y,z=car.z,cut=mode!==newMode||Math.hypot(x-px,y-py,z-pz)>85;
    if(cut)reset(x,y,z,newMode);
    let step=cut?0:Math.max(0,Math.min(.10,Number(dt)||0)),snow=mode===2;
    t+=step;px=x;py=y;pz=z;stats.frames++;
    // In a jump retain the local road anchor, not the jumping body. Settled
    // drops recycle at this nearby road plane. Existing scene depth occludes
    // terrain/bridges/buildings; no costly per-particle terrain ray casts.
    if(!car.air)ground=y;
    const response=1-Math.exp(-step*(snow?1.9:3.6)),wx=snow?.48:1.75,wz=snow?.13:.24;
    let mean=0;
    for(let i=0;i<count;i++){
      const j=i*4,s=span[i],h=height[i],p=phase[i],vt=fall[i],floor=ground-.16,top=floor+h;
      // Gravity and quadratic air drag balance at the measured terminal
      // velocity. Snow's terminal speed is lower, with flutter from turbulence.
      const down=-motion[j+1],g=(snow?2.4:9.81)*(1-down*Math.abs(down)/(vt*vt));
      motion[j+1]=-Math.max(vt*.65,Math.min(vt*1.35,down+g*step));
      const coherent=.34*Math.sin(t*.78-centers[j]*.045-centers[j+2]*.032);
      const sway=Math.sin(t*(snow?1.60:1.13)+p*6.283+centers[j+1]*.09);
      motion[j]+=(wx+coherent+(snow?.46:.18)*sway-motion[j])*response;
      motion[j+2]+=(wz+coherent*.49+(snow?.34:.14)*Math.cos(t*.91+p*6.283)-motion[j+2])*response;
      centers[j]+=motion[j]*step;centers[j+1]+=motion[j+1]*step;centers[j+2]+=motion[j+2]*step;
      const dx=centers[j]-x,dz=centers[j+2]-z;
      if(Math.abs(dx)>s*.5){centers[j]-=Math.floor(dx/s+.5)*s;stats.boundaryWraps++;}
      if(Math.abs(dz)>s*.5){centers[j+2]-=Math.floor(dz/s+.5)*s;stats.boundaryWraps++;}
      if(centers[j+1]<floor){centers[j+1]+=h*Math.ceil((floor-centers[j+1])/h);stats.localGroundRecycles++;}
      else if(centers[j+1]>top)centers[j+1]-=h*Math.ceil((centers[j+1]-top)/h);
      const edge=1-wxRamp(s*.37,s*.50,Math.max(Math.abs(centers[j]-x),Math.abs(centers[j+2]-z)));
      motion[j+3]=edge*wxRamp(floor,floor+.62,centers[j+1])*(1-wxRamp(top-1.15,top,centers[j+1]));
      mean+=-motion[j+1];
    }
    stats.meanFall=mean/count;
    return true;
  }
  return {centers,motion,phase,update,stats};
}
export function createPrecipitation(scene,mobile=false){
  const count=mobile?360:690,particles=createWeatherParticlePool(count);
  const g=new THREE.InstancedBufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  const centers=new THREE.InstancedBufferAttribute(particles.centers,4).setUsage(THREE.DynamicDrawUsage);
  const motion=new THREE.InstancedBufferAttribute(particles.motion,4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('wxPosition',centers);g.setAttribute('wxVelocity',motion);g.setAttribute('wxSeed',new THREE.InstancedBufferAttribute(particles.phase,1));g.instanceCount=count;
  const uniform={wxMode:{value:0},wxEyeVelocity:{value:new THREE.Vector3()},wxViewport:{value:new THREE.Vector2(1600,900)}};
  const mat=new THREE.ShaderMaterial({uniforms:uniform,transparent:true,depthTest:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec4 wxPosition,wxVelocity;
      attribute float wxSeed;
      uniform float wxMode;uniform vec3 wxEyeVelocity;uniform vec2 wxViewport;
      varying vec2 vUv;varying float vFade;varying float vSeed;
      vec2 pixel(vec4 p){return p.xy/max(.001,p.w)*wxViewport*.5;}
      void main(){
        float snow=step(1.5,wxMode);
        vec3 w=wxPosition.xyz;
        vec4 eye=viewMatrix*vec4(w,1.);
        vec4 h=projectionMatrix*eye;
        float distance=-eye.z,unit=clamp(wxViewport.y/720.,.65,1.6);
        vUv=position.xy;vSeed=wxSeed;
        float rangeFade=smoothstep(.65,2.5,distance)*(1.-smoothstep(75.,135.,distance));
        vFade=rangeFade*wxVelocity.w;
        if(distance<.15||vFade<.001){gl_Position=vec4(2.,2.,2.,1.);vFade=0.;return;}
        if(snow>.5){
          // Existing soft, depth-scaled snowflake art, advected by the same
          // real world pool. Flakes remain round, not rain-like streaks.
          float width=max(wxPosition.w,-eye.z*.00074);
          eye.xy+=position.xy*vec2(width,width*(.83+wxSeed*.27));
          gl_Position=projectionMatrix*eye;return;
        }
        // Actual start/end projection through the camera. Relative eye
        // translation includes acceleration, turning and vertical motion.
        // Rotation alone does not rotate a world-space rainfall curtain.
        vec3 relative=wxVelocity.xyz-wxEyeVelocity;
        float shutter=mix(.023,.032,wxSeed);
        vec4 tail=projectionMatrix*(viewMatrix*vec4(w-relative*shutter,1.));
        if(tail.w<.15){gl_Position=vec4(2.,2.,2.,1.);vFade=0.;return;}
        vec2 from=pixel(h),delta=pixel(tail)-from;
        float travel=length(delta),keep=min(1.,wxViewport.y*.085/max(.001,travel));
        vec2 axis=travel>.0001?delta/travel:vec2(0.,1.),side=vec2(axis.y,-axis.x);
        vec4 p=mix(h,mix(h,tail,keep),position.y*.5+.5);
        float focal=projectionMatrix[1][1]*wxViewport.y*.5;
        float dia=wxPosition.w*.001*focal/max(.15,p.w);
        float width=max(.58*unit,min(1.18*unit,.5*dia+.22*unit));
        vec2 px=pixel(p)+side*position.x*width+axis*position.y*.42*unit;
        gl_Position=vec4(px*2./wxViewport*p.w,p.z,p.w);
        // Subpixel coverage conserves brightness; near groups are visible
        // without giant opaque white streaks when zooming out.
        vFade*=clamp(dia/(width*2.)+.51,.42,1.)*mix(.68,1.,smoothstep(0.,6.*unit,travel));
      }`,
    fragmentShader:`uniform float wxMode;varying vec2 vUv;varying float vFade;varying float vSeed;
      void main(){
        float snow=step(1.5,wxMode);
        float r=length(vUv*vec2(1.,1.03));float flake=(1.-smoothstep(.25,1.,r))*(.72+.22*vSeed);
        float rim=(1.-smoothstep(.03,1.,abs(vUv.x)));
        float tip=smoothstep(-1.,-.75,vUv.y)*(1.-smoothstep(.48,1.,vUv.y));
        float streak=rim*tip*mix(1.,.42,smoothstep(-.65,.95,vUv.y))*(.48+.38*vSeed);
        float alpha=mix(streak,flake,snow)*vFade;if(alpha<.009)discard;
        gl_FragColor=vec4(mix(mix(vec3(.56,.66,.75),vec3(.80,.87,.91),vSeed),vec3(.81,.90,.98),snow),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const quads=new THREE.Mesh(g,mat);quads.name='Wind-driven rain streaks / depth-layered snowflakes';quads.frustumCulled=false;quads.visible=false;quads.renderOrder=8;scene.add(quads);
  let dt=0,serial=0,drawn=-1,previousMode=0,reset=true;
  const lastEye=new THREE.Vector3(),eye=new THREE.Vector3(),viewport=new THREE.Vector4();
  // Use the actual presenting camera, after main.js has set its position.
  // Multiple internal passes of one presentation must not advance time.
  quads.onBeforeRender=(renderer,sc,camera)=>{
    if(drawn===serial)return;drawn=serial;eye.setFromMatrixPosition(camera.matrixWorld);
    if(renderer.getCurrentViewport){
      renderer.getCurrentViewport(viewport);uniform.wxViewport.value.set(Math.max(1,viewport.z),Math.max(1,viewport.w));
    }
    if(reset||dt<.001||lastEye.distanceTo(eye)>Math.max(6,dt*100)){
      uniform.wxEyeVelocity.value.set(0,0,0);reset=false;
    }else{
      uniform.wxEyeVelocity.value.copy(eye).sub(lastEye).divideScalar(dt);
      if(uniform.wxEyeVelocity.value.length()>80)uniform.wxEyeVelocity.value.setLength(80);
    }
    lastEye.copy(eye);
  };
  return {quads,particles,get stats(){return {...particles.stats,uploadedBytes:quads.visible?count*32:0};},update(delta,car,w){
    const mode=weatherNumber(w);quads.visible=mode>0;uniform.wxMode.value=mode;
    if(mode!==previousMode)reset=true;previousMode=mode;
    if(!mode){particles.update(0,car,0);return;}
    dt=Math.max(0,Math.min(.10,Number(delta)||0));serial++;
    if(particles.update(dt,car,mode)){centers.needsUpdate=true;motion.needsUpdate=true;}
  }};
}

// A thin sheet kicked up by each rotating rear tyre, paired with true ballistic
// droplets in race-effects. This is not fog or a camera-facing smoke billboard:
// the tread steers the root, momentum steers the tail, and the ribbon follows
// the road grade. Fixed world-space size makes it readable at both zoom levels.
export function createWheelFans(scene){
 const maxFans=20,sections=6,N=maxFans*sections*2,positions=new Float32Array(N*3),uv=new Float32Array(N*2),ink=new Float32Array(N),indices=[];
 for(let j=0;j<maxFans;j++)for(let i=0;i<sections;i++){const k=(j*sections+i)*2,u=i/(sections-1);uv.set([-1,u,1,u],k*2);if(i<sections-1)indices.push(k,k+2,k+1,k+1,k+2,k+3);}
 const geo=new THREE.BufferGeometry(),pos=new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage),opacity=new THREE.BufferAttribute(ink,1).setUsage(THREE.DynamicDrawUsage);
 geo.setAttribute('position',pos);geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setAttribute('wash',opacity);geo.setIndex(indices);geo.setDrawRange(0,0);
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,forceSinglePass:true,uniforms:{now:{value:0},season:{value:0}},
   vertexShader:`attribute float wash;varying vec2 vFan;varying float density;void main(){vFan=uv;density=wash;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 vFan;varying float density;uniform float now;uniform float season;
     void main(){
       float x=vFan.x,y=vFan.y;
       float wave=sin(y*14.5-now*8.+x*1.7)*.085+sin(y*22.-now*5.)*.04;
       float edges=1.-smoothstep(.33,1.04,abs(x+wave));
       float breakup=.61+.15*sin(12.*x+6.*y-now*3.)+.14*sin(25.*y-13.*x-now*7.)+.08*sin(23.*x+34.*y-now*9.);
       float alpha=density*edges*breakup*smoothstep(.0,.115,y)*(1.-smoothstep(.22,1.,y));
       if(alpha<.008)discard;vec3 col=mix(vec3(.67,.77,.81),vec3(.82,.89,.92),step(1.5,season));
       gl_FragColor=vec4(col,alpha);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`});
 const fans=new THREE.Mesh(geo,mat);fans.name='Fine sheets rising from each driven tyre';fans.renderOrder=5;fans.frustumCulled=false;fans.visible=false;scene.add(fans);
 function update(cars,w,play,t){let count=0;
  if(w&&play)for(const c of cars){const speed=Math.hypot(c.vx,c.vz);if(c.air||c.finished||speed<4||count+2>maxFans)continue;
   const load=clamp01((speed-4)/14),tx=Math.sin(c.yaw),tz=Math.cos(c.yaw),nx=tz,nz=-tx;
   const bx=-c.vx/speed*.73-tx*.27,bz=-c.vz/speed*.73-tz*.27,len=.65+load*(w===1?4.35:2.75),grade=Math.tan(c.grade||0),bank=c.bank||0;
   for(const side of [-1,1]){const rootX=c.x-tx*1.07+nx*side*.70,rootZ=c.z-tz*1.07+nz*side*.70;
    for(let k=0;k<sections;k++){const u=k/(sections-1),splay=side*(.02+u*(.17+load*.72)),half=.042+Math.pow(u,.67)*(.27+load*.36);
     const x=rootX+bx*len*u+nx*splay,z=rootZ+bz*len*u+nz*splay;
     const y=c.y+.13+(side*.70+splay)*bank-grade*(1.07+len*u)+Math.sin(u*2.18)*(.16+load*.43);
     for(let j=0;j<2;j++){const i=(count*sections+k)*2+j,s=j?1:-1;positions[i*3]=x+nx*half*s;positions[i*3+1]=y+half*s*bank;positions[i*3+2]=z+nz*half*s;ink[i]=(.23+.34*load)*(w===1?1.:.63);}
    }count++;
   }
  }
  fans.visible=count>0;geo.setDrawRange(0,count*(sections-1)*6);mat.uniforms.now.value=t;mat.uniforms.season.value=w;
  if(count){pos.addUpdateRange(0,count*sections*2*3);opacity.addUpdateRange(0,count*sections*2);pos.needsUpdate=opacity.needsUpdate=true;}
  return count;
 }
 return {update,fans};
}
