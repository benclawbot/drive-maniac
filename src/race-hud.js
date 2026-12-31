// Driver instruments layered over the 3D view: tachometer with gear, live
// minimap and short race banners. Pointer events stay with the joystick.
import {createDrivetrain,stepDrivetrain,REDLINE_RPM,IDLE_RPM,gearLabel} from './engine-model.js';
import {drawLayeredRoute} from './circuit-map.js';
const hex=n=>'#'+n.toString(16).padStart(6,'0');
export function mapTransform(samples,size,pad=9){
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(const p of samples){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z);}
 const scale=(size-pad*2)/Math.max(x1-x0,z1-z0,1),ox=(size-(x1-x0)*scale)/2-x0*scale,oz=(size-(z1-z0)*scale)/2-z0*scale;
 return (x,z)=>[ox+x*scale,oz+z*scale];
}
export function createRaceHud(document,track,colors){
 const $=id=>document.getElementById(id),root=$('dash'),map=$('minimap'),banner=$('banner'),ctx=map?.getContext('2d'),tach=$('tach'),tctx=tach?.getContext('2d');
 const drivetrain=createDrivetrain();let bg=null,project=null,bannerTimer=0,clock=0,lastThrottle=0,overrun=0,bestRank=null,rankHold=0;
 const size=300;
 if(ctx){
  map.width=map.height=size;project=mapTransform(track.samples,size,16);bg=document.createElement('canvas');bg.width=bg.height=size;const g=bg.getContext('2d');g.lineCap=g.lineJoin='round';
  drawLayeredRoute(g,track,project,{width:9,road:'#e9f4f4',center:true,dashSize:3});
 }
 function drawTach(speed,reverse){
  if(!tctx)return;const w=tach.width,cx=w/2,cy=w/2,r=w*.42,a0=Math.PI*.75,span=Math.PI*1.5,n=(drivetrain.rpm-IDLE_RPM)/(REDLINE_RPM-IDLE_RPM);
  tctx.clearRect(0,0,w,w);tctx.beginPath();tctx.arc(cx,cy,w*.49,0,Math.PI*2);tctx.fillStyle='#07182399';tctx.fill();
  const segments=30;for(let i=0;i<segments;i++){const f=i/segments;tctx.beginPath();tctx.arc(cx,cy,r,a0+span*f,a0+span*(f+1/segments*.72));tctx.lineWidth=w*.075;tctx.strokeStyle=f<n?(f>.82?'#ff4a35':f>.6?'#ffcf40':'#5ff0d4'):(f>.82?'#ff4a3544':'#ffffff22');tctx.stroke();}
  tctx.textAlign='center';tctx.textBaseline='middle';tctx.fillStyle='#fff';tctx.font=`italic 900 ${w*.29}px system-ui,sans-serif`;tctx.fillText(Math.round(speed*3.6),cx,cy-w*.04);
  tctx.font=`800 ${w*.085}px system-ui,sans-serif`;tctx.fillStyle='#b9d9df';tctx.fillText('KM/H',cx,cy+w*.15);
  tctx.font=`italic 900 ${w*.14}px system-ui,sans-serif`;tctx.fillStyle=n>.85?'#ff6a4d':'#ffce42';tctx.fillText(gearLabel(drivetrain,reverse),cx,cy+w*.33);
 }
 function show(text,tone='',seconds=1.8){if(!banner)return;banner.textContent=text;banner.className='banner '+tone;banner.hidden=false;void banner.offsetWidth;banner.classList.add('go');bannerTimer=seconds;}
 return{
  show,
  reset(){Object.assign(drivetrain,createDrivetrain());bestRank=null;bannerTimer=0;overrun=0;if(banner)banner.hidden=true;},
  setVisible(on){if(root)root.hidden=!on;if(map)map.hidden=!on;if(!on&&banner){banner.hidden=true;bannerTimer=0;}},
  event(e,race){
   if(e.kind==='lap'&&e.id===race.playerIndex&&e.lap<race.lapGoal)show(e.lap===race.lapGoal-1?'Final lap':'Lap '+(e.lap+1),e.lap===race.lapGoal-1?'hot':'');
   else if(e.kind==='jump-miss'&&e.id===race.playerIndex)show('Missed the jump','warn');
   else if(e.kind==='landing'&&e.id===race.playerIndex&&e.speed>1)show('Nice air!','cool',1.1);
  },
  // Returns the audio-like rev state so exhaust effects stay in step.
  update(dt,race,{throttle=0,brake=0,noReverse=false,countdown=0,racing=false,ghost=null}={}){
   const c=race.cars[race.playerIndex],speed=Math.hypot(c.vx,c.vz),shift=stepDrivetrain(drivetrain,{speed,throttle,neutral:countdown>0,air:c.air},dt);
   const forward=c.vx*Math.sin(c.yaw)+c.vz*Math.cos(c.yaw),side=c.vx*Math.cos(c.yaw)-c.vz*Math.sin(c.yaw);
   const reverse=!noReverse&&brake>.05&&throttle<.05&&(speed<.2||(forward<-.1&&Math.abs(side)<Math.max(1.4,-forward*.75)));
   if(lastThrottle>.6&&throttle<.2&&drivetrain.rpm>4800)overrun=.5;lastThrottle=throttle;overrun=Math.max(0,overrun-dt);
   if(bannerTimer>0){bannerTimer-=dt;if(bannerTimer<=0&&banner)banner.hidden=true;}
   if(racing&&countdown<=0&&race.time>6&&race.cars.length>1){rankHold+=dt;if(bestRank===null)bestRank=c.rank;else if(c.rank!==bestRank&&rankHold>2){if(c.rank<bestRank&&bannerTimer<=0)show(c.rank===1?'Into the lead!':'P'+c.rank,'cool',1.2);bestRank=c.rank;rankHold=0;}}
   clock+=dt;
   if(clock>1/30){clock=0;drawTach(speed,reverse);
    if(ctx&&bg){ctx.clearRect(0,0,size,size);ctx.drawImage(bg,0,0);
     for(const b of race.battle?.boxes[c.lap]||[]){
      if(b.takenBy!==null)continue;
      const [x,y]=project(b.x,b.z);ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);
      ctx.fillStyle='#042036';ctx.fillRect(-10,-10,20,20);ctx.fillStyle='#49fff9';ctx.fillRect(-7,-7,14,14);
      ctx.fillStyle='#042036';ctx.fillRect(-3,-3,6,6);ctx.restore();
     }
     if(ghost){const [x,y]=project(ghost.x,ghost.z);ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.strokeStyle='#35e6ff';ctx.lineWidth=3.5;ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);}
     const order=[...race.cars].sort((a,b)=>(a.id===race.playerIndex)-(b.id===race.playerIndex));
     for(const car of order){const me=car.id===race.playerIndex,[x,y]=project(car.x,car.z);ctx.beginPath();ctx.arc(x,y,me?11:8,0,Math.PI*2);ctx.fillStyle=hex(colors[me?0:1+(car.id-(car.id>race.playerIndex?1:0))%9]);ctx.fill();ctx.lineWidth=me?4:2.5;ctx.strokeStyle=me?'#fff':'#06131c';ctx.stroke();}}
   }
   return {shift,gear:drivetrain.gear,rpm:drivetrain.rpm,throttle,overrun:overrun>0};
  }
 };
}
