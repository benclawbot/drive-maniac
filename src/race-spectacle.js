// Shared world-space art for the HDR renderer and the compatibility view.
// Evaluate particles from race time, so a paused view and a replay seek agree.
import * as T from 'three';
import {roadQuaternion} from './vehicle-presentation.js';
import {respawnVisible} from './race-engine.js';
import {clamp} from './physics.js';

const tau=2*Math.PI;
const mix=(a,b,t)=>a+(b-a)*t;
const hash=i=>{const v=Math.sin(i*13.7183)*23412.516;return v-Math.floor(v);};
const fire=[1,.18,.018],gold=[1,.65,.085],ice=[.095,.72,1],white=[1,.94,.68],mint=[.13,1,.67],pink=[1,.05,.19];
const skyColors=[gold,ice,pink,mint,white];
const ringFace={yaw:0};
const cache={};
function art(name){
 if(cache[name])return cache[name];
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const g=canvas.getContext('2d');
 if(name==='box'){
  // Original enamel lightning crate, legible on its roof as well as the sides.
  const bg=g.createLinearGradient(0,0,0,256);
  bg.addColorStop(0,'#29ffff');bg.addColorStop(.48,'#07a3d4');bg.addColorStop(1,'#173287');
  g.fillStyle='#051631';g.fillRect(0,0,256,256);
  g.fillStyle=bg;g.fillRect(10,10,236,236);
  g.lineWidth=8;g.strokeStyle='#a2fff6';g.strokeRect(11,11,234,234);
  g.translate(128,128);g.rotate(Math.PI/4);g.fillStyle='#062344';g.fillRect(-76,-76,152,152);
  g.lineWidth=6;g.strokeStyle='#fff';g.strokeRect(-74,-74,148,148);g.rotate(-Math.PI/4);
  g.fillStyle='#ffdc41';g.beginPath();g.moveTo(16,-83);g.lineTo(-54,14);g.lineTo(-8,14);
  g.lineTo(-23,83);g.lineTo(56,-15);g.lineTo(7,-15);g.closePath();g.fill();
  g.fillStyle='#eaffff';for(const x of [-91,91])for(const y of [-91,91])g.fillRect(x-8,y-8,16,16);
 }else if(name==='oil'){
  g.translate(128,128);g.scale(1,.94);
  const stain=g.createRadialGradient(-15,8,0,-8,3,117);
  ['#03050b','#0f1532','#1f1332','#553375','#126b75','#080916','#03040b'].forEach((col,i)=>stain.addColorStop([0,.46,.57,.63,.67,.72,1][i],col));
  g.beginPath();
  for(let i=0;i<110;i++){
   const a=i*tau/110,r=103+Math.sin(7*a)*7+Math.sin(3*a+1)*9+Math.cos(12*a)*3;
   g.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  g.closePath();g.fillStyle=stain;g.fill();g.strokeStyle='#847cf6';g.lineWidth=4;g.stroke();
  for(let i=0;i<15;i++){
   const a=i*tau/15;
   g.fillStyle='#0a0a1b';g.beginPath();g.arc(120*Math.cos(a),120*Math.sin(a),2+hash(i)*5,0,tau);g.fill();
  }
  g.lineWidth=5;g.strokeStyle='#ccfaffbb';g.beginPath();g.arc(-10,5,81,3.62,4.57);g.stroke();
 }else if(name==='ring'){
  g.lineWidth=9;g.strokeStyle='#ffffff';g.beginPath();g.arc(128,128,111,0,tau);g.stroke();
 }else{
  const radial=g.createRadialGradient(128,128,0,128,128,128);
  for(const [t,a] of [[0,1],[.18,.86],[.42,.37],[.71,.095],[1,0]])radial.addColorStop(t,'rgba(255,255,255,'+a+')');
  g.fillStyle=radial;g.fillRect(0,0,256,256);
 }
 return cache[name]=canvas;
}

function jets(draw,t,p,c){
 if(c.boostTime<=0||c.finished||!respawnVisible(c,t))return;
 const fx=Math.sin(p.yaw),fz=Math.cos(p.yaw),lift=p.air?p.grade:p.surfaceGrade;
 const strength=Math.min(1,c.boostTime*5),phase=t*51+c.id*43;
 for(const side of [-.37,.37]){
  const x=p.x-fx*1.82+fz*side,z=p.z-fz*1.82-fx*side,y=p.y+.42-Math.sin(lift)*1.82;
  const length=(2.45+.34*Math.sin(phase+side*4))*strength;
  // Hot blue cores, amber tongues, low-energy halo even without post FX.
  for(let i=0;i<10;i++){
   const f=i/10,d=f*length,swirl=.115*f*Math.sin(phase+i+side*3);
   draw.glow(x-fx*d+fz*swirl,y+d*(.085-Math.sin(lift)),z-fz*d-fx*swirl,
    (.98-f*.63)*strength,i<2?ice:i<4?white:i<6?gold:fire,3.6*(1-f)+.7);
  }
  draw.glow(x-fx*.8,y+.15,z-fz*.8,3.5*strength,fire,.62);
 }
}
function crates(draw,race){
 const b=race.battle,t=race.time;
 if(!b)return;
 for(const s of b.slicks)draw.flat('oil',s,5.5,white,1);
 for(const box of b.boxes[race.cars[race.playerIndex].lap]||[]){
  if(box.takenBy!==null)continue;
  const a=t*2.35+box.slot*2,h=box.y+1.44+.17*Math.sin(a*1.8);
  draw.flat('ring',box,3.7+.24*Math.sin(a*2),mint,1.3);
  draw.crate(box.x,h,box.z,a,2.08);
  draw.glow(box.x,box.y+.22,box.z,4.4,ice,.67);
  for(let i=0;i<5;i++){
   const u=a+i*tau/5;draw.glow(box.x+1.66*Math.cos(u),h+.85*Math.cos(3*u),box.z+1.66*Math.sin(u),.33,mint,3.2);
  }
 }
}
function aerial(draw,race){
 const t=race.time;
 for(const m of race.battle?.missiles||[]){
  const fx=Math.sin(m.yaw),fz=Math.cos(m.yaw);
  draw.bar(m.x-fx*.72,m.y,m.z-fz*.72,m.x+fx*.7,m.y,m.z+fz*.7,.37,white);
  draw.bar(m.x+fx*.35,m.y,m.z+fz*.35,m.x+fx*.89,m.y,m.z+fz*.89,.39,pink);
  draw.bar(m.x-fx*.55-fz*.46,m.y,m.z-fz*.55+fx*.46,m.x-fx*.55+fz*.46,m.y,m.z-fz*.55-fx*.46,.2,pink);
  for(let i=1;i<=13;i++){
   const d=i*.4;
   draw.glow(m.x-fx*d,m.y+.035*d,m.z-fz*d,.8+d*.12,i<3?gold:fire,3/(i*.56));
   if(i>5)draw.smoke(m.x-fx*d,m.y+.1*d,m.z-fz*d,1.25);
  }
 }
 for(const e of race.effects){
  const age=t-e.time;
  if(age<0)continue;
  if(e.kind==='shot'&&age<.115){
   const u=Math.min(1,age*19+.31),v=Math.max(0,u-.64+.28*(age/.115));
   const owner=race.cars[e.id];
   draw.bar(owner.x,owner.y+1.13,owner.z,e.x,e.y,e.z,.23,[.14,.17,.2]);
   draw.glow(e.x,e.y,e.z,1.8,gold,2.8*(1-age/.115));
   draw.bar(mix(e.x,e.tx,v),mix(e.y,e.ty,v),mix(e.z,e.tz,v),mix(e.x,e.tx,u),mix(e.y,e.ty,u),mix(e.z,e.tz,u),.095,gold,5);
   if(e.target!==undefined)draw.glow(e.tx,e.ty,e.tz,1.7,fire,3);
  }
  if(e.kind==='hit'||e.kind==='pickup')burst(draw,e,age);
 }
}
function burst(draw,e,t){
 const pickup=e.kind==='pickup',oil=e.weapon==='oil',blast=!pickup&&!oil;
 const scale=pickup?.77:oil?.72:e.weapon==='missile'?1.18:.83;
 const {x,y,z}=e;
 if(t<.48){
  draw.flat('ring',{...ringFace,x,y:y+.09,z},scale*(2+t*23),pickup?mint:oil?ice:gold,3*(1-t/.48));
  draw.glow(x,y+.86,z,scale*(7+t*10),pickup?ice:oil?[.49,.14,1]:fire,1.36*(1-t/.48));
 }
 if(blast)for(let i=0;i<15;i++){
  const a=i*2.4,d=hash(i+12)*scale*(.6+4*t),h=y+.72+t*(1+hash(i+8)*4);
  const px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
  if(t<.62)draw.glow(px,h,pz,(3.5+2*hash(i))*scale*(1-t/.62),t<.12?white:i%3?fire:gold,2.35*(1-t/.62));
  if(t>.14)draw.smoke(px,h+t*.8,pz,scale*(1.3+t*3.5)*(1-t/1.21));
 }
 for(let i=0;i<(pickup?18:36);i++){
  const k=i+e.id*577,a=k*2.39996,v=(2+hash(k+71)*10)*scale,vy=1+hash(k+28)*(pickup?6:10);
  const h=y+.35+vy*t-8*t*t;if(h<y||t>.88)continue;
  const dx=Math.cos(a)*v,dz=Math.sin(a)*v,px=x+dx*t,pz=z+dz*t;
  const col=pickup?(i%2?mint:ice):oil?i%2?ice:[.27,.09,.55]:i%2?gold:fire;
  draw.bar(px,h,pz,px+dx*.05,h+(vy-16*t)*.05,pz+dz*.05,pickup?.17:.086,col,2.3);
  draw.glow(px,h,pz,.46,col,1.3);
 }
}
function finale(draw,race){
 const t=race.celebration;
 if(t===undefined)return;
 const car=race.cars[race.playerIndex];
 const fx=Math.sin(car.roadYaw),fz=Math.cos(car.roadYaw);
 // Two streams of tumbling foil and staggered starbursts flank the hero.
 for(let i=0;i<125;i++){
  const a=t*.48+hash(i+7),s=a%1,offset=9*(hash(i+34)-.5),side=(hash(i+112)-.5)*19;
  const x=car.x+offset*fx+fz*side,y=car.y+7.4-7*s,z=car.z+offset*fz-fx*side;
  const theta=t*(6+hash(i)*11)+i;
  draw.bar(x,y,z,x+.25*Math.sin(theta),y+.2*Math.cos(theta),z+.24*Math.cos(theta),.09,skyColors[i%5],1.6);
 }
 for(let i=0;i<10;i++){
  const age=t-i*.49;if(age<0||age>1.28)continue;
  const side=(i%2?1:-1)*(5.2+hash(i)*2),x=car.x+fz*side,z=car.z-fx*side;
  const y=car.y+3.5;
  if(age<.22)draw.glow(x,y,z,4,white,3*(1-age/.22));
  for(let j=0;j<45;j++){
   const a=j*2.39996,v=3+hash(j+9)*4.7,dx=v*Math.sin(a),dz=v*Math.cos(a),vy=v*Math.sin(4*a);
   const px=x+dx*age,py=y+vy*age-3.8*age*age,pz=z+dz*age;
   if(py<car.y)continue;
   const col=j%3?skyColors[i%5]:gold;
   draw.glow(px,py,pz,.55,col,3.4*(1-age/1.28));
   draw.bar(px,py,pz,px-dx*.08,py-(vy-7.6*age)*.08,pz-dz*.08,.06,col,2);
  }
 }
}
function racingArt(draw,race,poses){
 for(const p of poses)jets(draw,race.time,p,race.cars[p.id]);
 aerial(draw,race);
 finale(draw,race);
}

export function makeSpectacle3D(scene,texture=name=>new T.CanvasTexture(art(name))){
 const quad=new T.PlaneGeometry(1,1),cube=new T.BoxGeometry(1,1,1);
 const obj=new T.Object3D(),color=new T.Color(),dir=new T.Vector3(),forward=new T.Vector3(0,0,1);
 const rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
 const meshes=[];
 function batch(name,max,shape,map,glow=false,opacity=1){
  const tex=map?texture(map):null;
  if(tex)tex.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map:tex,transparent:shape===quad,opacity,
   depthWrite:shape!==quad,blending:glow?T.AdditiveBlending:T.NormalBlending,toneMapped:false});
  const mesh=new T.InstancedMesh(shape,material,max);
  mesh.count=0;mesh.frustumCulled=false;mesh.name=name;mesh.renderOrder=glow?8:4;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.setColorAt(0,color);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  meshes.push(mesh);scene.add(mesh);
  return (x,y,z,w,h,d,col,power=1)=>{
   if(mesh.count>=max)return;
   obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.updateMatrix();
   mesh.setMatrixAt(mesh.count,obj.matrix);mesh.setColorAt(mesh.count++,color.fromArray(col).multiplyScalar(power));
  };
 }
 const crate=batch('Lightning crates',3,cube,'box'),stain=batch('Oil slicks',20,quad,'oil');
 const rings=batch('Pulse rings',32,quad,'ring',true),bars=batch('Tracers and foil',640,cube);
 const glows=batch('Exhaust and firelight',900,quad,'glow',true),smoke=batch('Blast smoke',240,quad,'glow',false,.74);
 let view;
 const draw={
  flat(name,c,size,col,power){
   roadQuaternion(c,obj.quaternion).multiply(rot);
   (name==='ring'?rings:stain)(c.x,c.y+.075,c.z,size,size,1,name==='oil'?[1,1,1]:col,power);
  },
  crate(x,y,z,yaw,w){obj.rotation.set(.16,yaw,.13,'YXZ');crate(x,y,z,w,w,w,[1,1,1],1.55);},
  glow(x,y,z,w,col,power){obj.quaternion.copy(view);glows(x,y,z,w,w,1,col,power);},
  smoke(x,y,z,w){obj.quaternion.copy(view);smoke(x,y,z,w,w,1,[.075,.062,.076]);},
  bar(x,y,z,X,Y,Z,w,col,power){
   dir.set(X-x,Y-y,Z-z);const d=dir.length();if(d<.001)return;
   obj.quaternion.setFromUnitVectors(forward,dir.divideScalar(d));bars((x+X)/2,(y+Y)/2,(z+Z)/2,w,w,d,col,power);
  }
 };
 return {update(race,poses,camera){
  view=camera.quaternion;
  for(const m of meshes)m.count=0;
  crates(draw,race);racingArt(draw,race,poses);
  for(const m of meshes){
   if(!m.count)continue;
   for(const attr of [m.instanceMatrix,m.instanceColor]){
    attr.clearUpdateRanges();attr.addUpdateRange(0,m.count*attr.itemSize);attr.needsUpdate=true;
   }
  }
 }};
}

const css=col=>'rgb('+col.map(c=>Math.round(c*255)).join(',')+')';
export function paintSpectacle2D(g,race,poses,ox,oy,scale,underCars){
 g.save();g.translate(ox,oy);g.scale(scale,scale);
 const draw={
  flat(name,c,w,col){g.save();g.translate(c.x,c.z);g.rotate(-c.yaw);g.drawImage(art(name),-w/2,-w/2,w,w);g.restore();},
  crate(x,y,z,a,w){g.save();g.translate(x,z);g.rotate(a*.45);g.drawImage(art('box'),-1.5,-1.5,3,3);g.restore();},
  bar(x,y,z,X,Y,Z,w,col){g.strokeStyle=css(col);g.lineWidth=Math.max(w,1/scale);g.beginPath();g.moveTo(x,z);g.lineTo(X,Z);g.stroke();},
  glow(x,y,z,w,col,power){
   if(w<=0)return;
   const grad=g.createRadialGradient(x,z,0,x,z,w*.6);
   grad.addColorStop(0,css(col));grad.addColorStop(1,'transparent');
   g.save();g.globalCompositeOperation='lighter';g.globalAlpha=Math.min(1,power);g.fillStyle=grad;
   g.fillRect(x-w*.6,z-w*.6,w*1.2,w*1.2);g.restore();
  },
  smoke(x,y,z,w){g.save();g.globalAlpha=.5;g.drawImage(art('glow'),x-w/2,z-w/2,w,w);g.restore();}
 };
 if(underCars)crates(draw,race);else racingArt(draw,race,poses);
 g.restore();
}
