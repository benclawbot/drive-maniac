// Event-driven spectacle: contact sparks, landing dust, exhaust flames and
// finish confetti. Fixed particle budgets, no allocation while racing.
import * as T from 'three';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function pool(scene,max,{additive=false,size=10,soft=true}){
 const position=new Float32Array(max*3),color=new Float32Array(max*3),look=new Float32Array(max*2),g=new T.BufferGeometry();
 const attr=[['position',position,3],['color',color,3],['look',look,2]].map(([n,a,s])=>{const b=new T.BufferAttribute(a,s).setUsage(T.DynamicDrawUsage);g.setAttribute(n,b);return b;});
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending,uniforms:{scale:{value:700}},
  vertexShader:`attribute vec3 color;attribute vec2 look;uniform float scale;varying vec3 c;varying float a;void main(){c=color;a=look.y;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=look.x*scale/max(1.,-mv.z);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`varying vec3 c;varying float a;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;float k=${soft?'smoothstep(1.,.2,d)':'step(abs(p.x),.45)*step(abs(p.y),.24)'};if(k*a<.01)discard;gl_FragColor=vec4(c,a*k);}`});
 const points=new T.Points(g,m);points.frustumCulled=false;points.renderOrder=6;scene.add(points);
 const items=Array.from({length:max},()=>({life:0}));let next=0,alive=0;
 return{
  points,
  spawn(o){const p=items[next];next=(next+1)%max;Object.assign(p,{gravity:0,drag:0,grow:0,floor:-Infinity,flutter:0},o,{age:0});},
  update(dt){
   alive=0;
   for(let i=0;i<max;i++){
    const p=items[i];if(p.life<=0){look[i*2+1]=0;look[i*2]=0;continue;}
    p.age+=dt;if(p.age>=p.life){p.life=0;look[i*2+1]=0;look[i*2]=0;continue;}
    alive++;const damp=Math.exp(-p.drag*dt);p.vx*=damp;p.vz*=damp;p.vy=p.vy*damp-p.gravity*dt;
    p.x+=(p.vx+Math.sin(p.age*7+i)*p.flutter)*dt;p.y+=p.vy*dt;p.z+=(p.vz+Math.cos(p.age*6+i)*p.flutter)*dt;
    if(p.y<p.floor){p.y=p.floor;p.vy*=-.35;p.vx*=.7;p.vz*=.7;}
    const k=p.age/p.life;position.set([p.x,p.y,p.z],i*3);color.set([p.r,p.g,p.b],i*3);look[i*2]=p.size+p.grow*k;look[i*2+1]=p.alpha*(1-k*k);
   }
   for(const b of attr)b.needsUpdate=true;
  },
  clear(){for(const p of items)p.life=0;},
  setScale(v){m.uniforms.scale.value=v;},
  get alive(){return alive;}
 };
}
export function createActionFX(scene,{mobile=false}={}){
 const sparks=pool(scene,mobile?140:260,{additive:true}),dust=pool(scene,mobile?90:160,{}),flames=pool(scene,48,{additive:true}),confetti=pool(scene,mobile?220:420,{soft:false});
 const rnd=(a=1)=>(Math.random()-.5)*2*a;
 function burstSparks(x,y,z,vx,vz,n){for(let i=0;i<n;i++)sparks.spawn({x,y:y+.35,z,vx:vx*.45+rnd(5),vy:1.5+Math.random()*4.5,vz:vz*.45+rnd(5),gravity:12,drag:1.4,floor:y+.04,life:.25+Math.random()*.45,size:.10+Math.random()*.09,alpha:1,r:6,g:2.4+Math.random()*2,b:.5});}
 function landing(c,strength,weather){
  const snow=weather==='snow',wet=weather==='rain',tone=snow?[.92,.95,1]:wet?[.55,.68,.76]:[.52,.47,.40];
  const n=Math.round(clamp(strength*7,16,54));
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2,v=2.5+Math.random()*4;dust.spawn({x:c.x+Math.cos(a)*1.1,y:c.y+.15,z:c.z+Math.sin(a)*1.6,vx:Math.cos(a)*v+c.vx*.3,vy:.4+Math.random()*1.6,vz:Math.sin(a)*v+c.vz*.3,drag:3.2,life:.5+Math.random()*.55,size:.5,grow:1.6,alpha:.55,r:tone[0],g:tone[1],b:tone[2]});}
  burstSparks(c.x,c.y,c.z,c.vx,c.vz,Math.round(n/2));
 }
 let kerbTimer=0,popTimer=0;
 return{
  event(e,race,weather){
   if(e.kind==='impact'){const a=race.cars[e.a],b=race.cars[e.b];burstSparks((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,(a.vx+b.vx)/2,(a.vz+b.vz)/2,Math.round(clamp(e.speed*4,8,34)));}
   else if(e.kind==='landing')landing(race.cars[e.id],Math.max(3,e.speed||0),weather);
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
   if(racing&&player&&!player.air){
    const speed=Math.hypot(player.vx,player.vz);kerbTimer-=dt;
    // Sparks when grinding the outer barrier.
    if(speed>9&&Math.abs(player.lateral)>halfWidth-1.02&&kerbTimer<=0){kerbTimer=.05;const s=Math.sign(player.lateral),fx=Math.sin(player.yaw),fz=Math.cos(player.yaw);burstSparks(player.x+fz*.85*s,player.y-.1,player.z-fx*.85*s,player.vx,player.vz,3);}
   }
   if(revs&&player){popTimer-=dt;if(revs.shift>0&&revs.throttle>.7&&revs.gear>=2){this.backfire(player);}else if(revs.overrun&&popTimer<=0){popTimer=.09+Math.random()*.12;this.backfire(player);}}
   for(const p of [sparks,dust,flames,confetti])p.update(dt);
  },
  clear(){for(const p of [sparks,dust,flames,confetti])p.clear();},
  get alive(){return {sparks:sparks.alive,dust:dust.alive,flames:flames.alive,confetti:confetti.alive};}
 };
}
