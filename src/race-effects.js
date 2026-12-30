import * as T from 'three';
import {projectHeroRoute} from './hero-route.js';
import {rampElevation} from './race-engine.js';
import {createPrecipitation,createSeasonResponse,createWheelFans,weatherNumber} from './weather-detail.js';
import {hazardCue} from './circuit-hazards.js';
import {feedbackSurface} from './race-feedback.js';
import {wheelDirtAt,dirtDustColor} from './circuit-surfaces.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const DRY=0,WATER=1,POWDER=2,BEAD=3,DIRT=4,MUD=5,GRIT=6;
export function contactEffects(speed,slip,weather,grounded=true){
 const w=weatherNumber(weather),s=Math.abs(slip);
 const load=grounded?clamp((speed-(w?2:5))/(w?16:18),0,1):0;
 return {load,track:load>0&&(w===2||(w===1&&speed>3.5)||s>.105),spray:load>0&&(w!==0||s>.105),kind:w};
}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

// Continuous, connected wheel ribbons. UV.x is across the tyre and UV.y is
// cumulative travelled metres, so narrow rain sheens and the textured ridges
// in packed snow do not restart at every sample. The ring has a fixed budget.
function createWheelTracks(scene,mobile){
 const max=mobile?2304:3584,vert=max*6;
 const g=new T.BufferGeometry(),pos=new Float32Array(vert*3),uv=new Float32Array(vert*2),birth=new Float32Array(vert),dirtMix=new Float32Array(vert);
 const attrs=[new T.BufferAttribute(pos,3),new T.BufferAttribute(uv,2),new T.BufferAttribute(birth,1),new T.BufferAttribute(dirtMix,1)];
 attrs.forEach(a=>a.setUsage(T.DynamicDrawUsage));g.setAttribute('position',attrs[0]);g.setAttribute('uv',attrs[1]);g.setAttribute('written',attrs[2]);g.setAttribute('dirtMix',attrs[3]);g.setDrawRange(0,0);
 const mat=new T.ShaderMaterial({uniforms:{clock:{value:0},kind:{value:0}},transparent:true,depthWrite:false,depthTest:true,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,side:T.DoubleSide,forceSinglePass:true,
   vertexShader:`attribute float written; attribute float dirtMix; uniform float clock; varying vec2 tireUv; varying float secs; varying float tireDirt;
   void main(){tireUv=uv;tireDirt=dirtMix;secs=max(0.,clock-written);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 tireUv;varying float secs;varying float tireDirt;uniform float kind;void main(){
     float jag=.045*sin(tireUv.y*17.+sin(tireUv.y*5.))*(1.-smoothstep(.08,.25,fwidth(tireUv.y)));
     float side=abs(tireUv.x*2.-1.),edge=1.-smoothstep(.57+jag,.97+jag,side);
     float tread=.5+.5*sin(tireUv.y*39.+abs(tireUv.x-.5)*10.);
     tread=mix(tread,.5,smoothstep(.035,.17,fwidth(tireUv.y)));
     float incise=1.-smoothstep(.72,.95,side);
     vec3 rgb=vec3(.011,.013,.014);float a=edge*.40;
     if(kind>1.5){rgb=mix(vec3(.16,.22,.26)*(.87+tread*.22),vec3(.71,.80,.85),1.-incise);
        a=edge*(.56+.12*tread)*exp(-secs*.018);}
     else if(kind>.5){rgb=vec3(.035,.061,.080);a=edge*.19*exp(-secs*.31);}
     if(kind<1.5){rgb=mix(rgb,vec3(.13,.068,.029)*(.76+tread*.28),tireDirt);a=mix(a,edge*(.46+.14*tread)*exp(-secs*.05),tireDirt);}
     if(a<.012)discard;gl_FragColor=vec4(rgb,a);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`});
 const mesh=new T.Mesh(g,mat);mesh.name='Contact-written parallel wheel paths';mesh.frustumCulled=false;mesh.renderOrder=2;scene.add(mesh);
 let next=0,count=0,uploads=0,pendingStart=0,pendingCount=0;
 const order=[0,1,2,2,1,3],corners=new Float32Array(12),edgevals=[0,1,0,1];
 function append(a,b,half,now){
   let dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.11||len>3.9||Math.abs(b.y-a.y)>1.3)return false;
   const sx=-dz/len*half,sz=dx/len*half,ax=a.sx??sx,az=a.sz??sz;
   b.sx=sx;b.sz=sz;b.travel=a.travel+len;
   corners[0]=a.x+ax;corners[1]=a.y;corners[2]=a.z+az;corners[3]=a.x-ax;corners[4]=a.y;corners[5]=a.z-az;
   corners[6]=b.x+sx;corners[7]=b.y;corners[8]=b.z+sz;corners[9]=b.x-sx;corners[10]=b.y;corners[11]=b.z-sz;
   const offset=next*6;
   for(let i=0;i<6;i++){let k=order[i],p=offset+i;pos[p*3]=corners[k*3];pos[p*3+1]=corners[k*3+1];pos[p*3+2]=corners[k*3+2];uv[p*2]=edgevals[k];uv[p*2+1]=k<2?a.travel:b.travel;birth[p]=now;dirtMix[p]=k<2?(a.dirt||0):(b.dirt||0);}
   if(!pendingCount)pendingStart=next;pendingCount++;next=(next+1)%max;count=Math.min(max,count+1);return true;
 }
 function flush(clock,kind){
   mat.uniforms.clock.value=clock;mat.uniforms.kind.value=kind;
   if(!pendingCount)return;
   const first=Math.min(pendingCount,max-pendingStart),second=pendingCount-first;
   for(const a of attrs){a.addUpdateRange(pendingStart*6*a.itemSize,first*6*a.itemSize);if(second)a.addUpdateRange(0,second*6*a.itemSize);a.needsUpdate=true;}
   g.setDrawRange(0,count*6);uploads+=pendingCount;pendingCount=0;
 }
 function reset(){next=count=uploads=pendingCount=0;g.setDrawRange(0,0);}
 return {append,flush,reset,get count(){return count;},get uploads(){return uploads;}};
}

export function createRaceEffects(scene,track,softTexture,{mobile=false}={}){
 // Contiguous active indices + recycle pool: no full upload/empty particle draw.
 const count=mobile?520:920,positions=new Float32Array(count*3),colors=new Float32Array(count*3),alpha=new Float32Array(count),sizes=new Float32Array(count),types=new Float32Array(count),g=new T.BufferGeometry();
 for(const [name,ar,n] of [['position',positions,3],['color',colors,3],['aLife',alpha,1],['aSize',sizes,1],['aKind',types,1]])g.setAttribute(name,new T.BufferAttribute(ar,n).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);
 const m=new T.PointsMaterial({size:.32,map:softTexture,transparent:true,depthWrite:false,vertexColors:true,sizeAttenuation:true});
 m.onBeforeCompile=s=>{
  s.vertexShader='attribute float aLife; attribute float aSize; attribute float aKind; varying float vLife; varying float vKind;\n'+s.vertexShader;
  s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLife=aLife;vKind=aKind;').replace('gl_PointSize = size;','gl_PointSize = size * aSize;');
  s.fragmentShader='varying float vLife; varying float vKind;\n'+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    if(vKind>2.5&&vKind<3.5){vec2 bead=(gl_PointCoord-vec2(.5))*vec2(2.,1.18);diffuseColor.a*=1.-smoothstep(.25,1.,length(bead));}
    diffuseColor.a*=vLife;if(diffuseColor.a<.004)discard;`);};
 m.customProgramCacheKey=()=> 'fine-contact-plumes-v29';
 const points=new T.Points(g,m);points.name='Wheel-origin spray, snow powder, beads and dry slip';points.frustumCulled=false;points.renderOrder=6;scene.add(points);
 const particles=Array.from({length:count},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:0,type:0,initial:0,size:1}));
 const active=new Int32Array(count),free=new Int32Array(count);let used=0,freeCount=count;
 for(let i=0;i<count;i++)free[i]=count-1-i;
 const rnd=rng(8173),tracks=createWheelTracks(scene,mobile),fans=createWheelFans(scene),dustTint=dirtDustColor(track);
 const leafGeo=new T.BufferGeometry();leafGeo.setAttribute('position',new T.Float32BufferAttribute([0,0,-.6,-.37,0,0,0,.05,.64,.37,0,0],3));leafGeo.setIndex([0,1,2,0,2,3]);leafGeo.computeVertexNormals();
 const flyingLeaves=new T.InstancedMesh(leafGeo,new T.MeshStandardMaterial({color:0xffffff,roughness:.9,side:T.DoubleSide}),72);flyingLeaves.count=0;flyingLeaves.frustumCulled=false;scene.add(flyingLeaves);const fl=Array.from({length:72},()=>({life:0})),leafDummy=new T.Object3D(),leafColors=[0xc65e12,0xf0b72a,0xba3817,0x845223,0xfacbdc,0xf28cae].map(v=>new T.Color(v));let leafHead=0;
 const previous=Array.from({length:20},()=>[null,null]);let clock=0,bucket=0,lastW=-1,written=0,beads=0,fanCount=0,dirtEmissions=0;
 function emit(x,y,z,c,sign,type,load,speed){
   if(!freeCount)return;const slot=free[--freeCount],p=particles[slot];active[used++]=slot;
   const side=(type===BEAD?.52:type===WATER?.30:type===MUD?.22:type===GRIT?.35:.15)+load*(type===BEAD?1.75:type===WATER?1.23:type===GRIT?1.55:.85);
   const lateral=sign*side*(.45+rnd()),carry=type===BEAD?.17+rnd()*.19:type===WATER?.12+rnd()*.13:.16;
   p.type=type;p.x=x;p.y=y;p.z=z;p.vx=c.vx*carry+Math.cos(c.yaw)*lateral;p.vz=c.vz*carry-Math.sin(c.yaw)*lateral;
   p.vy=type===BEAD?.8+rnd()*2.1+load*1.1:type===WATER?.23+rnd()*.49+load*.48:type===MUD||type===GRIT?.35+rnd()*1.35+load*.62:.45+rnd()*.85+load*.35;
   p.age=0;p.life=type===BEAD?.23+rnd()*.30:type===WATER?.48+rnd()*.42:type===MUD||type===GRIT?.28+rnd()*.39:type===POWDER?.49+rnd()*.44:type===DIRT?1.0+rnd()*.62:.78+rnd()*.46;
   p.initial=(type===BEAD?.56:type===WATER?.34:type===MUD?.58:type===GRIT?.65:type===POWDER?.40:type===DIRT?.49:.33)*(.58+.42*load)*(.72+.28*rnd());
   p.size=(type===BEAD?.32:type===WATER?.86:type===MUD?.40:type===GRIT?.18:type===POWDER?.65:type===DIRT?.83:.7)*(.8+rnd()*.38);if(type===BEAD)beads++;if(type===DIRT||type===MUD||type===GRIT)dirtEmissions++;
 }
 function scatterLeaf(x,y,z,vx,vz,petal=false){const a=fl[leafHead];leafHead=(leafHead+1)%fl.length;Object.assign(a,{x,y,z,vx:vx*.24+(rnd()-.5)*1.4,vz:vz*.24+(rnd()-.5)*1.4,vy:1.2+rnd()*1.4,life:1.2+rnd()*.8,phase:rnd()*6.28,size:.10+rnd()*.11,color:petal?4+Math.floor(rnd()*2):Math.floor(rnd()*4)});}
 function clearBeds(){used=0;freeCount=count;for(let i=0;i<count;i++)free[i]=count-1-i;tracks.reset();for(const p of previous)p[0]=p[1]=null;g.setDrawRange(0,0);written=beads=dirtEmissions=0;}
 function update(dt,cars,weather,playing){
   dt=clamp(dt,0,.14);clock+=dt;bucket+=dt;const w=weatherNumber(weather);
   if(w!==lastW){clearBeds();lastW=w;}
   const tick=bucket>=.040;if(tick)bucket%=.040;
   for(const c of cars){
     const speed=Math.hypot(c.vx,c.vz),zone=hazardCue(track,c,0),override=zone?.active?zone.kind:null,grounded=playing&&!c.finished&&!c.air;
     const policy=contactEffects(speed,c.slip,weather,grounded),sin=Math.sin(c.yaw),cos=Math.cos(c.yaw);
     for(let k=0;k<2;k++){
       const side=k?1:-1,x=c.x+cos*side*.70-sin*1.02,z=c.z-sin*side*.70-cos*1.02;
       // Independently sample the two visible rear contact patches. A wheel
       // still on tarmac emits no dust while its opposite wheel has entered
       // the sector. Changes depend on rolling distance, not frame timing.
       const dirt=wheelDirtAt(track,c,-1.02,side*.70);
       const kind=feedbackSurface(weather,dirt>=.5,override);
       const localWet=kind==='wet'||kind==='mud',localSnow=kind==='snow',localDirt=kind==='gravel'||kind==='mud',localLeaves=kind==='grass';
       const contactWeather=localWet?'rain':localSnow?'snow':weather==='night'?'night':'sun';
       const plume=contactEffects(speed,c.slip,contactWeather,grounded),load=plume.load;
       if(policy.track||grounded&&speed>4&&dirt>.025){
         const a=previous[c.id][k],dist=a?Math.hypot(x-a.x,z-a.z):100;
         if(!a||dist>=(w===2?.19:.25)){
           const q=projectHeroRoute(track,x,z,{previousIndex:c.progress,altitude:c.y,window:9});
           const b={x,z,y:q.height+rampElevation(q.progress,track)+.065,travel:a?.travel||0,dirt};
           if(a&&tracks.append(a,b,w===2?.128:.095,clock))written++;previous[c.id][k]=b;
         }
       }else previous[c.id][k]=null;
       if(!tick||load<=0)continue;
       // Soil and dust are distinct from tyre smoke. At full dirt, rolling
       // with zero slip still throws a dust wake, stronger under slide/load.
       const effectiveDirt=override?(localDirt?1:0):dirt;
       let emittedDirt=false;
       if(w!==2&&load>.06&&effectiveDirt>0&&rnd()<effectiveDirt){
         const wetSoil=weather==='rain'||kind==='mud',dustType=wetSoil?MUD:DIRT;
         emit(x,c.y+.115,z,c,side,dustType,load,speed);emittedDirt=true;
         if(rnd()<load*(.20+.48*Math.min(1,Math.abs(c.slip||0)*3))*effectiveDirt)emit(x,c.y+.11,z,c,side,wetSoil?MUD:GRIT,load,speed);
         if(!wetSoil&&rnd()<load*.38*effectiveDirt)emit(x,c.y+.15,z,c,side,DIRT,load,speed);
       }
       if(!emittedDirt&&(plume.spray||localLeaves&&load>.12)){
         const type=localWet?WATER:localSnow?POWDER:DRY;
         if(!localLeaves||Math.abs(c.slip||0)>.105)emit(x,c.y+.115,z,c,side,type,load,speed);
         if(localWet){if(load>.31&&rnd()<.70)emit(x,c.y+.12,z,c,side,WATER,load,speed);emit(x,c.y+.11,z,c,side,BEAD,load,speed);if(load>.48)emit(x,c.y+.115,z,c,side,BEAD,load,speed);}
         if(localLeaves&&rnd()<.35)scatterLeaf(x,c.y+.12,z,c.vx,c.vz,zone?.kind==='petals');
         else if(!localWet&&!localSnow&&!localDirt&&!localLeaves&&rnd()<.07)scatterLeaf(x,c.y+.12,z,c.vx,c.vz);
       }
     }
   }
   let n=0;
   for(let i=used-1;i>=0;i--){
     const slot=active[i],p=particles[slot];p.age+=dt;
     if(p.age>=p.life){active[i]=active[--used];free[freeCount++]=slot;continue;}
     p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
     p.vy+=(p.type===BEAD?-9.5:p.type===WATER?-2.8:p.type===POWDER?-1.2:p.type===DIRT?-.48:p.type===MUD||p.type===GRIT?-8.4:.09)*dt;
     p.vx*=Math.max(0,1-dt*.87);p.vz*=Math.max(0,1-dt*.87);
     const t=p.age/p.life,j=n*3;positions[j]=p.x;positions[j+1]=p.y;positions[j+2]=p.z;
     const bright=p.type===BEAD?.86:p.type===POWDER?.80:p.type===WATER?.46:p.type===DIRT?.65:.70;
     if(p.type===DIRT||p.type===MUD||p.type===GRIT){const k=p.type===MUD?.62:p.type===GRIT?.88:.94;colors[j]=dustTint[0]*k;colors[j+1]=dustTint[1]*k;colors[j+2]=dustTint[2]*k;}else{colors[j]=bright;colors[j+1]=bright*(p.type===DRY?.97:1.10);colors[j+2]=bright*(p.type===DRY?.93:1.17);}
     alpha[n]=p.initial*(1-t)*(1-t*.45);sizes[n]=p.size+(p.type===BEAD?.15:p.type===WATER?2.8:p.type===POWDER?2.75:p.type===DIRT?3.05:p.type===MUD||p.type===GRIT?.10:3.8)*t;types[n]=p.type;n++;
   }
   g.setDrawRange(0,n);points.visible=n>0;for(const a of Object.values(g.attributes)){if(n){a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true;}}
   tracks.flush(clock,w);fanCount=fans.update(cars,w,playing,clock);
  let leafCount=0;for(const a of fl){if(a.life<=0)continue;a.life-=dt;a.x+=a.vx*dt;a.z+=a.vz*dt;a.y+=a.vy*dt;a.vy-=3.1*dt;a.phase+=dt*5;leafDummy.position.set(a.x,a.y,a.z);leafDummy.rotation.set(a.phase*.95,a.phase*.64,a.phase*1.31);leafDummy.scale.setScalar(a.size*Math.min(1,a.life*3));leafDummy.updateMatrix();flyingLeaves.setMatrixAt(leafCount,leafDummy.matrix);flyingLeaves.setColorAt(leafCount,leafColors[a.color]);leafCount++;}flyingLeaves.count=leafCount;flyingLeaves.instanceMatrix.needsUpdate=true;if(flyingLeaves.instanceColor)flyingLeaves.instanceColor.needsUpdate=true;
 }
 function reset(){for(const a of fl)a.life=0;flyingLeaves.count=0;clearBeds();bucket=fanCount=0;fans.fans.visible=false;}
 return {update,reset,get stats(){return {liveParticles:used,trackSegments:tracks.count,written,beads,fanCount,dirtEmissions};}};
}
export function createWeatherParticles(scene,mobile){
 const season=createSeasonResponse(scene),precip=createPrecipitation(scene,mobile);let current=null;
 function setWeather(w){if(w===current)return;current=w;season.setWeather(w);}
 return {setWeather,update(dt,player,w){setWeather(w);precip.update(dt,player,w);},
   get stats(){return {season:current,weatherMaterials:season.materials,precipitation:precip.quads.visible?precip.quads.geometry.instanceCount:0};}};
}
