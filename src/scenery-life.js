// Ambient life around the island: gulls, sailing boats, a lighthouse, hot-air
// balloons and pennants. All original procedural meshes, none of it collides.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {installVertexWind,bakeWindWeights} from './nature-motion.js';
import {routePose,START_LINE,rampElevation,inJumpGap} from './race-engine.js';

const std=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.75,...extra});
const mesh=(parent,geometry,material,x=0,y=0,z=0)=>{const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;};

// Combine all small opaque fittings on each vessel or tower into one draw.
function fittings(group,name){
 const parts=[];
 function add(geo,x,y,z,tint,rot=0){
  geo.rotateY(rot);geo.translate(x,y,z);
  const g=geo.index?geo.toNonIndexed():geo,c=new T.Color(tint),colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)c.toArray(colors,i);
  g.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(g);
 }
 function rod(a,b,r,tint){
  const u=new T.Vector3(...a),v=new T.Vector3(...b),d=v.clone().sub(u);
  const geo=new T.CylinderGeometry(r,r,d.length(),6);
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));
  add(geo,...u.lerp(v,.5).toArray(),tint);
 }
 function finish(){
  const object=mesh(group,mergeGeometries(parts,false),std(0xffffff,{vertexColors:true,roughness:.57}));
  object.name=name;object.receiveShadow=true;
 }
 return {add,rod,finish};
}
function boat(color){
 const g=new T.Group(),hull=new T.Shape();hull.moveTo(0,2.6);hull.quadraticCurveTo(1.25,.7,.85,-2);hull.lineTo(-.85,-2);hull.quadraticCurveTo(-1.25,.7,0,2.6);
 const h=new T.ExtrudeGeometry(hull,{depth:.58,bevelSegments:2,bevelSize:.055,bevelThickness:.08});
 h.rotateX(Math.PI/2);mesh(g,h,std(0xf4f1e6),0,.64,0);
 const kit=fittings(g,'Sloop deck, rigging and portholes');
 kit.add(new T.BoxGeometry(1.45,.12,2.70),0,.73,-.35,0xbc885e);
 kit.add(new T.BoxGeometry(1.18,.46,1.37),0,.99,-.57,0xfff7e0);
 kit.add(new T.BoxGeometry(1.25,.09,1.5),0,1.24,-.57,color);
 kit.rod([0,.70,.15],[0,5.82,.15],.047,0x946a40);
 kit.rod([0,1.39,.15],[.29,1.39,-1.94],.044,0x684527);
 for(const s of [-1,1]){
  kit.rod([s*.78,.67,-.38],[0,5.16,.15],.013,0x52616a);
  for(let i=-1;i<=1;i++)kit.add(new T.BoxGeometry(.056,.24,.30),s*.59,1.02,-.57+.40*i,0x244757);
 }
 kit.rod([0,5.15,.15],[0,.70,2.48],.018,0x546973);kit.finish();
 // Cambered panels taper to the mast. Two reef bands follow the cloth.
 const cloth=new T.BufferGeometry(),p=[],c=[],idx=[];
 for(const side of [-1,1]){
  const start=p.length/3;
  for(let j=0;j<=12;j++)for(let k=0;k<=6;k++){
   const t=j/12,u=k/6,w=(1-t)*u;
   p.push((.32*Math.sin(u*Math.PI)+.25*u)*(1-t),1.44+t*(side<0?4.25:3.60),.15+side*(.045+w*2.05));
   const stripe=side<0?(j===3||j===4):(j!==2&&j!==3);
   c.push(...new T.Color(stripe?color:0xfffbeb).toArray());
   const a=start+j*7+k;
   if(j<12&&k<6){idx.push(a,a+1,a+7);if(j<11)idx.push(a+7,a+1,a+8);}
  }
 }
 cloth.setAttribute('position',new T.Float32BufferAttribute(p,3));cloth.setAttribute('color',new T.Float32BufferAttribute(c,3));
 cloth.setIndex(idx);cloth.computeVertexNormals();
 mesh(g,cloth,std(0xffffff,{vertexColors:true,side:T.DoubleSide,emissive:0x151411})).name='Curved mainsail and jib';
 const wake=new T.BufferGeometry(),wp=[],wc=[],wi=[];
 for(const side of [-1,1])for(let i=0;i<=12;i++){
  const t=i/12,a=wp.length/3;
  for(const j of [-1,0,1]){
   wp.push(side*(.70+t*1.8+j*(.23+t*.48)+.07*Math.sin(19*t)),0,-1.76-t*7.8);
   wc.push(.78,.94,1,j===0?.65*(1-t)**2:0);
  }
  if(i<12)for(let k=a;k<a+2;k++)wi.push(k,k+3,k+1,k+3,k+4,k+1);
 }
 wake.setAttribute('position',new T.Float32BufferAttribute(wp,3));wake.setAttribute('color',new T.Float32BufferAttribute(wc,4));wake.setIndex(wi);
 mesh(g,wake,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide}),0,.19,0).renderOrder=3;
 return g;
}
function balloon(a,b){
 const g=new T.Group(),skin=new T.SphereGeometry(3.4,24,18),p=skin.attributes.position,colors=[],c1=new T.Color(a),c2=new T.Color(b);
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(y<0){const k=1+y/3.4*.55;p.setX(i,x*k);p.setZ(i,z*k);p.setY(i,y*1.22);}const c=Math.floor((Math.atan2(z,x)+Math.PI)/(Math.PI/6))%2?c1:c2;colors.push(c.r,c.g,c.b);}
 skin.setAttribute('color',new T.Float32BufferAttribute(colors,3));skin.computeVertexNormals();
 mesh(g,skin,std(0xffffff,{vertexColors:true,roughness:.6,emissive:0x140a04}));
 mesh(g,new T.BoxGeometry(1.1,.9,1.1),std(0x8a5a32),0,-6,0);
 for(const sx of [-.45,.45])for(const sz of [-.45,.45])mesh(g,new T.CylinderGeometry(.025,.025,2.1,4),std(0x3b3128),sx,-4.6,sz);
 const flame=mesh(g,new T.SphereGeometry(.34,8,8),new T.MeshBasicMaterial({color:new T.Color(5,2.1,.45)}),0,-4.35,0);
 g.userData.flame=flame;return g;
}
function lighthouse(){
 const g=new T.Group();
 mesh(g,new T.DodecahedronGeometry(4.6,0),std(0x756d60,{roughness:.95,flatShading:true}),0,.2,0).scale.set(1.25,.55,1.1);
 for(let i=0;i<5;i++){const r0=1.75-i*.17,r1=1.75-(i+1)*.17;mesh(g,new T.CylinderGeometry(r1,r0,2,20),std(i%2?0xd8362c:0xf5f0e2),0,3.1+i*2,0);}
 const kit=fittings(g,'Lighthouse balcony, framed windows and lantern cage'),iron=0x243949;
 kit.add(new T.CylinderGeometry(1.96,2.15,.46,24),0,2.17,0,0x847b71);
 kit.add(new T.CylinderGeometry(1.58,1.13,.39,24),0,12.04,0,iron);
 for(const h of [12.59,12.98])kit.add(new T.TorusGeometry(1.46,.036,6,28).rotateX(Math.PI*.5),0,h,0,iron);
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8,x=Math.sin(a),z=Math.cos(a);
  kit.rod([x*1.46,12.20,z*1.46],[x*1.46,13,z*1.46],.028,iron);
  if(i%2===0)kit.rod([x*.78,12.20,z*.78],[x*.78,13.49,z*.78],.05,iron);
 }
 for(let j=0;j<4;j++)for(let i=0;i<3;i++){
  const a=i*Math.PI*2/3+j*.62,r=1.67-j*.17,Y=3.26+2*j;
  kit.add(new T.BoxGeometry(.66,1.08,.18),Math.sin(a)*r,Y,Math.cos(a)*r,0xf7e4bf,a);
  kit.add(new T.BoxGeometry(.48,.84,.12),Math.sin(a)*(r+.10),Y,Math.cos(a)*(r+.10),iron,a);
  kit.add(new T.BoxGeometry(.49,.055,.11),Math.sin(a)*(r+.13),Y,Math.cos(a)*(r+.13),0xe7d4a8,a);
 }
 kit.add(new T.CylinderGeometry(.98,.95,.13,18),0,13.42,0,iron);
 kit.rod([0,14.30,0],[0,14.92,0],.036,iron);
 kit.add(new T.SphereGeometry(.104,8,6),0,14.93,0,0xd99d3b);kit.finish();
 const lamp=mesh(g,new T.CylinderGeometry(.62,.62,1.1,12),new T.MeshBasicMaterial({color:0xfff2b8}),0,12.9,0);
 mesh(g,new T.ConeGeometry(1.05,.95,20),std(0xc52f27),0,13.9,0);
 const beam=new T.Group();beam.position.y=12.9;g.add(beam);
 const cone=new T.ConeGeometry(3.2,30,24,1,true);cone.translate(0,-15,0);cone.rotateX(-Math.PI/2);
 const light=new T.MeshBasicMaterial({color:0xfff0bb,transparent:true,opacity:.10,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,fog:false});
 mesh(beam,cone,light);mesh(beam,cone,light).rotation.y=Math.PI;
 g.userData={lamp,beam};return g;
}
function gullGeometry(){
 const g=new T.BufferGeometry(),p=[0,0,.32, 0,0,-.26, -.9,0,-.10, -.2,0,.06, 0,0,.32, 0,0,-.26, .9,0,-.10, .2,0,.06];
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex([0,3,1,3,2,1,4,5,7,7,5,6]);g.computeVertexNormals();return g;
}
export function createSceneryLife(scene,track,time,{mobile=false}={}){
 const root=new T.Group();root.name='Coastal ambient life';scene.add(root);
 // Gulls wheel over the surf with a shader wingbeat.
 const count=mobile?10:18,gullMat=std(0xf7f7f2,{side:T.DoubleSide,roughness:.8,emissive:0x2a2a28});
 gullMat.onBeforeCompile=s=>{s.uniforms.natureTime=time;s.vertexShader='uniform float natureTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 float beat=sin(natureTime*7.0+float(gl_InstanceID)*2.4)*.55+.45*sin(natureTime*.8+float(gl_InstanceID));
 transformed.y+=abs(position.x)*beat*.55;`);};
 gullMat.customProgramCacheKey=()=>'gull-wingbeat';
 const gulls=new T.InstancedMesh(gullGeometry(),gullMat,count);gulls.frustumCulled=false;root.add(gulls);
 const boats=[[0xe0463a,66,0],[0x2f7fd1,82,2.3],[0xf0b429,74,4.2]].map(([color,radius,phase])=>{const b=boat(color);root.add(b);return {b,radius,phase};});
 const house=lighthouse();house.position.set(-70,0,-34);root.add(house);
 const balloons=[[0xe9462f,0xffd34d,-84,19,58,0],[0x2c8ed6,0xf7f3e8,68,19,-44,2.1]].map(([a,b,x,y,z,phase])=>{const o=balloon(a,b);o.position.set(x,y,z);root.add(o);return {o,y,phase};});
 // Pennants around the start straight and the hairpins, outside the driving envelope.
 const spots=[];for(let k=-2;k<=4;k++)for(const side of [-1,1])spots.push([START_LINE+k*11,side]);
 for(const [head,side] of [[268,1],[345,-1],[700,1],[560,-1],[830,1]])for(let k=0;k<5;k++)spots.push([head+k*6,side]);
 const valid=spots.filter(([i])=>!inJumpGap(i));
 const poles=new T.InstancedMesh(new T.CylinderGeometry(.035,.045,2.2,5),std(0xd9dde0,{metalness:.5,roughness:.35}),valid.length);
 const cloth=new T.PlaneGeometry(1,.52,10,1);cloth.translate(.5,0,0);
 const flagMat=std(0xffffff,{side:T.DoubleSide,roughness:.7});
 bakeWindWeights(cloth,x=>Math.max(0,x));installVertexWind(flagMat,{gain:.22,weighted:true,cloth:true});
 const flags=new T.InstancedMesh(cloth,flagMat,valid.length),dummy=new T.Object3D(),tint=new T.Color(),palette=[0xe8322a,0xffcb2f,0x1fb7c9,0xf6f2e6];
 valid.forEach(([i,side],k)=>{
  const q=routePose(track,i,side*(track.width*.5+.95)),y=q.y+rampElevation(i);
  dummy.rotation.set(0,0,0);dummy.position.set(q.x,y+1.1,q.z);dummy.updateMatrix();poles.setMatrixAt(k,dummy.matrix);
  dummy.position.set(q.x,y+1.93,q.z);dummy.rotation.set(0,-.55,0);dummy.updateMatrix();flags.setMatrixAt(k,dummy.matrix);flags.setColorAt(k,tint.setHex(palette[k%palette.length]));
 });
 root.add(poles,flags);
 let weather='sun';
 return{
  root,
  setWeather(w){weather=w;gulls.visible=w==='sun'||w==='snow';house.userData.beam.visible=w==='night'||w==='rain';house.userData.lamp.material.color.setRGB(...(w==='night'||w==='rain'?[7,5.6,2.4]:[1,.92,.66]));for(const x of balloons){x.o.visible=w==='sun'||w==='night';}},
  update(t){
   for(let i=0;i<count;i++){
    const flock=i%3,cx=[-48,46,8][flock],cz=[26,-22,48][flock],r=6+(i%5)*2.1,a=t*(.22+(i%4)*.025)*(flock===1?-1:1)+i*1.9;
    dummy.position.set(cx+Math.cos(a)*r,23+flock*2.5+Math.sin(t*.6+i)*1.2+(i%4)*.6,cz+Math.sin(a)*r);dummy.rotation.set(0,flock===1?-a+Math.PI:-a,flock===1?.25:-.25);dummy.scale.setScalar(.85+(i%3)*.12);dummy.updateMatrix();gulls.setMatrixAt(i,dummy.matrix);
   }gulls.instanceMatrix.needsUpdate=true;
   for(const {b,radius,phase} of boats){const a=t*.018*(70/radius)+phase;b.position.set(Math.cos(a)*radius,Math.sin(t*1.3+phase)*.08-.1,Math.sin(a)*radius*.78);b.rotation.set(Math.sin(t*.9+phase)*.025,Math.atan2(-Math.sin(a),.78*Math.cos(a)),Math.sin(t*1.1+phase)*.06);}
   for(const {o,y,phase} of balloons){o.position.y=y+Math.sin(t*.23+phase)*1.6;o.rotation.y=t*.04+phase;const f=o.userData.flame;f.scale.setScalar(weather==='night'?1.3+.5*Math.sin(t*13+phase):.55+.3*Math.max(0,Math.sin(t*1.7+phase)));}
   house.userData.beam.rotation.y=t*.7;
  }
 };
}
