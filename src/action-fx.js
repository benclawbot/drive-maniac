// Event-driven spectacle: contact sparks, landing dust, exhaust flames and
// finish confetti. Fixed particle budgets, no allocation while racing.
import * as T from 'three';
import {feedbackSurface} from './race-feedback.js';
import {hazardCue} from './circuit-hazards.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function pool(scene,max,{additive=false,soft=true,contact='',name='Contact effects'}={}){
 const position=new Float32Array(max*3),color=new Float32Array(max*3),look=new Float32Array(max*2),g=contact?new T.InstancedBufferGeometry():new T.BufferGeometry(),velocity=contact==='spark'?new Float32Array(max*3):null;
 const specs=[[contact?'center':'position',position,3],['color',color,3],['look',look,2]];
 if(velocity)specs.push(['velocity',velocity,3]);
 const attr=specs.map(([n,a,s])=>{const b=(contact?new T.InstancedBufferAttribute(a,s):new T.BufferAttribute(a,s)).setUsage(T.DynamicDrawUsage);g.setAttribute(n,b);return b;});
 if(contact){g.setAttribute('position',new T.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3));g.setIndex([0,1,2,0,2,3]);g.instanceCount=0;}
 // Contact sparks use a world-metre quad rather than implementation-
 // dependent GL_POINTS. Velocity rotates the spark in camera space;
 // no sampler or extra pass. Other particles retain their V65 shader.
 const contactVS=`attribute vec3 center;attribute vec3 color;attribute vec2 look;attribute vec3 velocity;
 uniform float scale;varying vec2 vUV;varying vec3 c;varying float a;
 void main(){vUV=position.xy+.5;c=color;a=look.y;
 vec4 mv=modelViewMatrix*vec4(center,1.);
 vec2 v=(modelViewMatrix*vec4(velocity,0.)).xy;
 float speed=length(v);vec2 dir=speed>.0001?v/speed:vec2(0.,1.);
 float width=max(look.x*.36,min(.115,max(1.,-mv.z)/scale*.65));
 float span=clamp(.16+speed*.065,.16,.90);
 mv.xy+=dir*((vUV.x-1.)*span)+vec2(-dir.y,dir.x)*position.y*width*2.;
 gl_Position=projectionMatrix*mv;}`;
 const contactFS=`varying vec2 vUV;varying vec3 c;varying float a;
 void main(){
 float d=abs(vUV.y-.5)*2.;float taper=mix(.18,.9,vUV.x);
 float shape=(1.-smoothstep(taper*.34,taper,d))*smoothstep(.015,.48,vUV.x)*(1.-smoothstep(.90,1.,vUV.x));
 vec3 tone=mix(c*.68,mix(c,vec3(6.4,5.8,3.5),.60),smoothstep(.53,.88,vUV.x));
 if(a*shape<.012)discard;gl_FragColor=vec4(tone,a*shape);
 }`;
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending,uniforms:{scale:{value:700}},
  vertexShader:contact?contactVS:`attribute vec3 color;attribute vec2 look;uniform float scale;varying vec3 c;varying float a;void main(){c=color;a=look.y;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=look.x*scale/max(1.,-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:contact?contactFS:`varying vec3 c;varying float a;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;float k=${soft?'1.-smoothstep(.2,1.,d)':'step(abs(p.x),.45)*step(abs(p.y),.24)'};if(k*a<.01)discard;gl_FragColor=vec4(c,a*k);}`});
 const points=contact?new T.Mesh(g,m):new T.Points(g,m);points.name=name;points.visible=false;g.setDrawRange(0,0);points.frustumCulled=false;points.renderOrder=6;scene.add(points);
 const items=Array.from({length:max},()=>({life:0}));let next=0,alive=0;
 return{
  points,
  spawn(o){const p=items[next];next=(next+1)%max;Object.assign(p,{gravity:0,drag:0,grow:0,floor:-Infinity,flutter:0},o,{age:0});},
  update(dt){
   alive=0;
   for(let i=0;i<max;i++){
    const p=items[i];if(p.life<=0)continue;
    p.age+=dt;if(p.age>=p.life){p.life=0;continue;}
    const damp=Math.exp(-p.drag*dt);p.vx*=damp;p.vz*=damp;p.vy=p.vy*damp-p.gravity*dt;
    p.x+=(p.vx+Math.sin(p.age*7+i)*p.flutter)*dt;p.y+=p.vy*dt;p.z+=(p.vz+Math.cos(p.age*6+i)*p.flutter)*dt;
    if(p.y<p.floor){p.y=p.floor;p.vy*=-.35;p.vx*=.7;p.vz*=.7;}
    // Compact the visible vertices instead of uploading/rendering empty
    // slots; most frames need no contact/landing/confetti particles at all.
    const k=p.age/p.life,j=alive*3,q=alive*2;position[j]=p.x;position[j+1]=p.y;position[j+2]=p.z;color[j]=p.r;color[j+1]=p.g;color[j+2]=p.b;
    if(velocity){velocity[j]=p.vx;velocity[j+1]=p.vy;velocity[j+2]=p.vz;}
    look[q]=p.size+p.grow*k;look[q+1]=p.alpha*(1-k*k);alive++;
   }
   if(contact){g.instanceCount=alive;g.setDrawRange(0,alive?6:0);}else g.setDrawRange(0,alive);points.visible=alive>0;
   if(alive)for(const b of attr){b.addUpdateRange(0,alive*b.itemSize);b.needsUpdate=true;}
  },
  clear(){for(const p of items)p.life=0;alive=0;next=0;if(contact)g.instanceCount=0;g.setDrawRange(0,0);points.visible=false;},
  setScale(v){m.uniforms.scale.value=v;},
  get alive(){return alive;}
 };
}
export function createActionFX(scene,{mobile=false}={}){
 const sparks=pool(scene,mobile?140:260,{additive:true,contact:'spark',name:'Impact sparks'}),dust=pool(scene,mobile?90:160,{name:'Landing contact plume'}),flames=pool(scene,48,{additive:true,name:'Exhaust flames'}),confetti=pool(scene,mobile?220:420,{soft:false,name:'Race confetti'});
 const rnd=(a=1)=>(Math.random()-.5)*2*a;
 function burstSparks(x,y,z,vx,vz,n){for(let i=0;i<n;i++)sparks.spawn({x,y:y+.35,z,vx:vx*.45+rnd(5),vy:1.5+Math.random()*4.5,vz:vz*.45+rnd(5),gravity:12,drag:1.4,floor:y+.04,life:.25+Math.random()*.45,size:.10+Math.random()*.09,alpha:1,r:6,g:2.4+Math.random()*2,b:.5});}
 function landing(c,strength,weather,surface){
  if(!c||strength<.85)return;
  const kind=feedbackSurface(weather,false,surface),snow=kind==='snow'||kind==='ice',wet=kind==='wet'||kind==='mud',grit=kind==='gravel'||kind==='grass'||kind==='mud';
  const tone=snow?[.92,.95,1]:wet?[.52,.68,.76]:grit?[.64,.44,.25]:[.39,.39,.37];
  const strength01=clamp((strength-.85)/6,0,1),n=Math.round((snow?31:wet?24:grit?34:18)*strength01)+3;
  // Soft low-speed touchdowns have only a small tyre contact plume. Wet
  // droplets and dry dust differ, and an airborne underside is never fiery.
  const f=Math.sin(c.yaw||0),z=Math.cos(c.yaw||0);
  for(let i=0;i<n;i++){
   const side=i%2?1:-1,axle=i%4<2?1:-1,a=i/n*Math.PI*2,v=.75+strength01*3.8+Math.random()*1.6;
   dust.spawn({x:c.x+z*side*.74+f*axle*1.2,y:c.y+.12,z:c.z-f*side*.74+z*axle*1.2,vx:Math.cos(a)*v+c.vx*.26,vy:.20+Math.random()*(wet?1.3:.78)+strength01*.6,vz:Math.sin(a)*v+c.vz*.26,drag:wet?2.7:3.2,gravity:wet?6.7:.40,life:(wet?.23:.39)+Math.random()*(wet?.22:.39),floor:c.y+.025,size:wet?.11:.28,grow:wet?.56:1.2,alpha:(wet?.66:.52)*(.45+strength01*.55),r:tone[0],g:tone[1],b:tone[2]});
  }
 }
 let kerbTimer=0,popTimer=0;
 return{
  event(e,race,weather){
   if(e.kind==='impact'&&e.speed>=4.2){
    const a=race.cars[e.a],b=race.cars[e.b];if(!a||!b||Math.abs((a.y||0)-(b.y||0))>1.19)return;
    const n=Math.round(clamp((e.speed-3.6)*2.9,3,26)),x=e.point?.x??(a.x+b.x)/2,z=e.point?.z??(a.z+b.z)/2;
    burstSparks(x,(a.y+b.y)/2,z,(a.vx+b.vx)/2,(a.vz+b.vz)/2,n);
   }
   else if(e.kind==='landing'){const car=race.cars[e.id],cue=hazardCue(race.track,car,0);landing(car,e.speed||0,weather,e.surface||car?.surface||(cue?.active?cue.kind:feedbackSurface(weather,Boolean(race.track?.gravel))));}
  },
  // Twin exhaust flames on an upshift or overrun.
  backfire(c,n=1){
   const fx=Math.sin(c.yaw),fz=Math.cos(c.yaw);
   for(let k=0;k<n;k++)for(const side of [-.34,.34])for(let i=0;i<3;i++){const back=1.78+i*.17;flames.spawn({x:c.x-fx*back+fz*side,y:c.y+.42,z:c.z-fz*back-fx*side,vx:c.vx*.92-fx*2,vy:0,vz:c.vz*.92-fz*2,life:.07+Math.random()*.07,size:.34-i*.07,alpha:.95,r:i?5:3,g:i?1.6:2.6,b:i===2?.2:i?.3:4});}
  },
  celebrate(c){const colors=[[1,.82,.15],[.95,.16,.14],[.15,.75,.9],[.4,.85,.2],[1,1,.96],[.75,.3,.9]];
   for(let i=0;i<confetti.points.geometry.attributes.position.count;i++){const col=colors[i%colors.length];confetti.spawn({x:c.x+rnd(9),y:c.y+6+Math.random()*9,z:c.z+rnd(9),vx:rnd(2),vy:rnd(2),vz:rnd(2),gravity:2.6,drag:.9,flutter:1.8,floor:c.y+.05,life:3.5+Math.random()*3,size:.24+Math.random()*.14,alpha:1,r:col[0],g:col[1],b:col[2]});}},
  update(dt,{camera,height,player=null,halfWidth=Infinity,weather='sun',racing=false,revs=null}={}){
   const scale=camera&&height?height/(2*Math.tan(T.MathUtils.degToRad(camera.fov*.5))):700;
   for(const p of [sparks,dust,flames,confetti])p.setScale(scale);
   if(dt>0&&racing&&player&&!player.air){
    const speed=Math.hypot(player.vx,player.vz);kerbTimer-=dt;
    // Sparks when grinding the outer barrier.
    if(player.curbContact&&speed>13&&Math.abs(player.lateral)>halfWidth-1.13&&(Math.abs(player.slip||0)>.11)&&kerbTimer<=0){kerbTimer=.09;const s=Math.sign(player.lateral),fx=Math.sin(player.yaw),fz=Math.cos(player.yaw);burstSparks(player.x+fz*.85*s,player.y-.1,player.z-fx*.85*s,player.vx,player.vz,3);}
   }
   if(dt>0&&racing&&revs&&player){popTimer-=dt;if(revs.shift>0&&revs.throttle>.7&&revs.gear>=2){this.backfire(player);}else if(revs.overrun&&popTimer<=0){popTimer=.09+Math.random()*.12;this.backfire(player);}}
   for(const p of [sparks,dust,flames,confetti])p.update(dt);
  },
  clear(){kerbTimer=popTimer=0;for(const p of [sparks,dust,flames,confetti])p.clear();},
  get alive(){return {sparks:sparks.alive,dust:dust.alive,flames:flames.alive,confetti:confetti.alive};}
 };
}
