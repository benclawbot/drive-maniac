// Cascade Cove: season response attached to the existing materials, not duplicate
// landscape geometry. All authored content here is procedural; no external assets.
import * as THREE from 'three';

const clamp01=x=>Math.max(0,Math.min(1,x));
export const weatherNumber=w=>w==='rain'?1:w==='snow'?2:0;

export function winterSurface(object='',material=''){
  if(/scanned asphalt|paint.*gt3|windscreen|vehicle|glass/i.test(material))return null;
  if(/hero terrain vertex color/i.test(material))return 'earth';
  if(/weathered layered stone/i.test(material))return 'rock';
  if(/leaf shade/i.test(material))return 'canopy';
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
  const fallLeaves=kind==='canopy'&&!material.userData.preserveRainPigment;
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
    s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      float wxCoverage=0.;
      if(wxSeason>1.5){
        float wxDrift=.5+.22*sin(dot(wxWorld.xz,vec2(.63,.27))+.85*sin(wxWorld.z*.34))+
                            .17*sin(dot(wxWorld,vec3(1.37,.65,-.92)))+.10*sin(dot(wxWorld,vec3(3.21,.50,2.34)));
        float wxLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
        wxCoverage=smoothstep(${limits(lo)},${limits(hi)},${kind==='paintedCurb'?'abs(wxUp)':'wxUp'}+(wxDrift-.5)*.35)*${limits(gain)}*${coast};
        ${canopy?'diffuseColor.rgb=vec3(wxLuma*.44+.012,wxLuma*.45+.009,wxLuma*.42+.005);':''}
        ${kind==='canopy'?'if(wxUp<.04 && wxDrift<.55)discard;':''}
        vec3 wxSnow=mix(vec3(.51,.64,.76),vec3(.85,.90,.92),clamp(wxDrift*.78+.09+wxLuma*.25,0.,1.));
        wxSnow*=mix(.76,1.,smoothstep(.015,.29,wxLuma));
        diffuseColor.rgb=mix(diffuseColor.rgb,wxSnow,wxCoverage);
      }else if(wxSeason>.5){
        diffuseColor.rgb*=vec3(.88,.92,.94);
        ${fallLeaves?`float wxLeaf=dot(diffuseColor.rgb,vec3(.25,.61,.14));
          float wxWarm=.5+.20*sin(wxWorld.x*.39+wxWorld.z*.18)+.19*sin(wxWorld.z*.42-wxWorld.x*.23)+.11*sin(dot(wxWorld,vec3(1.12,.76,.58)));
          vec3 wxFall=mix(vec3(.86,.071,.012),vec3(1.04,.48,.022),clamp((wxWarm-.16)*1.32,0.,1.));
          diffuseColor.rgb=wxFall*clamp(.36+wxLeaf*.95,.32,1.06);`:''}
        ${kind==='earth'?'diffuseColor.rgb*=vec3(1.04,.94,.84);':''}
      }
      #include <roughnessmap_fragment>`);
    // Insert before BRDF initialization, after any additional patch which
    // modifies the stock roughness chunk. Snow is porous, never mirror-like.
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      if(wxSeason>1.5){roughnessFactor=mix(roughnessFactor,.86,wxCoverage);metalnessFactor*=1.-wxCoverage;}
      else if(wxSeason>.5){roughnessFactor=max(.27,roughnessFactor-${kind==='bark'?'.05':'.105'});}
      #include <normal_fragment_begin>`);
    s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(wxSeason>1.5)totalEmissiveRadiance*=${canopy?'.035':'1.-wxCoverage*.94'};
      ${fallLeaves?'else if(wxSeason>.5)totalEmissiveRadiance=vec3(.039,.009,.0015);':''}`);
  };
  material.customProgramCacheKey=()=>key()+'-sheltered-season-v10-'+kind+(fallLeaves?'-fall':'');material.needsUpdate=true;
}

export function createSeasonResponse(scene){
  const uniform={value:0},seen=new WeakSet();let materials=0;
  scene.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m?.isMeshStandardMaterial||seen.has(m))continue;
    const kind=winterSurface(o.name,m.name);if(!kind)continue;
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

// Weather occupies a small world-anchored volume around the car. Each layer
// wraps independently as the camera crosses a cell: no screen-locked curtain.
// The same instanced quad batch draws narrow rain streaks OR soft snowflakes.
export function createPrecipitation(scene,mobile=false){
  const count=mobile?360:690;let rand=0x35c64a93;
  const rng=()=>{rand=(Math.imul(rand,1664525)+1013904223)>>>0;return rand/4294967296;};
  const seeds=new Float32Array(count*4);for(let i=0;i<seeds.length;i++)seeds[i]=rng();
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);g.setAttribute('wxSeed',new THREE.InstancedBufferAttribute(seeds,4));g.instanceCount=count;
  const uniform={wxPlayer:{value:new THREE.Vector3()},wxTime:{value:0},wxMode:{value:0}};
  const mat=new THREE.ShaderMaterial({uniforms:uniform,transparent:true,depthTest:true,depthWrite:false,side:THREE.FrontSide,
    vertexShader:`
      attribute vec4 wxSeed;
      uniform vec3 wxPlayer;uniform float wxTime;uniform float wxMode;
      varying vec2 vUv;varying float vFade;varying float vSeed;
      void main(){
        float snow=step(1.5,wxMode),layer=wxSeed.w;
        vec3 box=vec3(mix(17.,61.,layer),mix(15.,31.,layer),mix(17.,61.,layer));
        float t=wxTime,fall=mix(mix(14.,23.,wxSeed.x),mix(1.0,2.65,wxSeed.x),snow);
        vec2 wind=mix(vec2(1.75,.24),vec2(.48,.13),snow);
        vec2 drift=wind*t+snow*vec2(sin(t*.74+wxSeed.y*41.),cos(t*.92+wxSeed.x*27.))*(wxSeed.z*.48+.055);
        vec3 volume=wxPlayer+vec3(0.,box.y*.23,0.);
        vec3 w=mod(wxSeed.xyz*box+vec3(drift.x,-t*fall,drift.y)-volume+box*.5,box)-box*.5+volume;
        vec3 p=(viewMatrix*vec4(w,1.)).xyz;
        vec2 tail=(viewMatrix*vec4(vec3(-wind.x,fall,-wind.y),0.)).xy;
        vec2 axis=tail/max(.01,length(tail)),side=vec2(axis.y,-axis.x);
        float width=mix(max(.010,-p.z*.00062),max(.015+wxSeed.z*.037,-p.z*.00074),snow);
        float lengthPx=mix((.17+wxSeed.z*.22)*max(.34,length(tail)/fall),width*(.83+wxSeed.y*.27),snow);
        p.xy+=side*position.x*width+axis*position.y*lengthPx;
        gl_Position=projectionMatrix*vec4(p,1.);
        vec3 e=abs((w-volume)/box)*2.;
        float edge=1.-smoothstep(.73,1.,max(e.x,max(e.z,e.y)));
        vFade=edge*smoothstep(.7,2.2,-p.z)*(1.-smoothstep(27.,68.,-p.z))*(.56+.44*wxSeed.w);
        vUv=position.xy;vSeed=wxSeed.z;
      }`,
    fragmentShader:`uniform float wxMode;varying vec2 vUv;varying float vFade;varying float vSeed;
      void main(){
        float snow=step(1.5,wxMode);
        float r=length(vUv*vec2(1.,1.03));float flake=(1.-smoothstep(.25,1.,r))*(.72+.22*vSeed);
        float streak=(1.-smoothstep(.12,1.,abs(vUv.x)))*(1.-smoothstep(.25,1.,abs(vUv.y-.10)))*(.27+.26*vSeed);
        float alpha=mix(streak,flake,snow)*vFade;if(alpha<.009)discard;
        gl_FragColor=vec4(mix(vec3(.52,.66,.80),vec3(.81,.90,.98),snow),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const quads=new THREE.Mesh(g,mat);quads.name='Wind-driven rain streaks / depth-layered snowflakes';quads.frustumCulled=false;quads.visible=false;quads.renderOrder=8;scene.add(quads);
  return {quads,update(dt,car,w){const mode=weatherNumber(w);quads.visible=mode>0;if(!mode)return;
    uniform.wxPlayer.value.set(car.x,car.y,car.z);uniform.wxTime.value=(uniform.wxTime.value+Math.min(.12,Math.max(0,dt)))%65536;uniform.wxMode.value=mode;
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
