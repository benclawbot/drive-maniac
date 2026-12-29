// Ambient life around the island: gulls, sailing boats, a lighthouse, hot-air
// balloons and pennants. All original procedural meshes, none of it collides.
import * as T from 'three';
import {routePose,START_LINE,rampElevation,inJumpGap} from './race-engine.js';

const std=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.75,...extra});
const mesh=(parent,geometry,material,x=0,y=0,z=0)=>{const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;};

function boat(color){
 const g=new T.Group(),hull=new T.Shape();hull.moveTo(0,2.6);hull.quadraticCurveTo(1.25,.7,.85,-2);hull.lineTo(-.85,-2);hull.quadraticCurveTo(-1.25,.7,0,2.6);
 const h=new T.ExtrudeGeometry(hull,{depth:.55,bevelEnabled:false});h.rotateX(Math.PI/2);mesh(g,h,std(0xf4f1e6),0,.72,0);
 mesh(g,new T.BoxGeometry(1.45,.14,2.8),std(color),0,.74,-.35);
 mesh(g,new T.CylinderGeometry(.05,.07,5.2,6),std(0x6b4a32),0,3.2,.15);
 const sail=(a,b,c,mat)=>{const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c],3));geo.computeVertexNormals();return mesh(g,geo,mat);};
 const cloth=std(0xfffaf0,{side:T.DoubleSide,emissive:0x1c1a16});
 sail([0,5.7,.15],[0,1.35,.15],[.35,1.35,-2.0],cloth);sail([0,5.0,.2],[0,1.35,2.4],[-.28,1.35,.35],std(color,{side:T.DoubleSide}));
 // Foam wake fading behind the stern.
 const wake=new T.BufferGeometry();wake.setAttribute('position',new T.Float32BufferAttribute([-.6,0,-1.8,.6,0,-1.8,2.4,0,-10,-2.4,0,-10],3));wake.setAttribute('color',new T.Float32BufferAttribute([1,1,1,.55,1,1,1,.55,1,1,1,0,1,1,1,0],4));wake.setIndex([0,2,1,0,3,2]);
 mesh(g,wake,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide}),0,.34,0).renderOrder=3;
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
 mesh(g,new T.CylinderGeometry(1.25,1.25,.25,20),std(0x222c33),0,12.2,0);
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
 flagMat.onBeforeCompile=s=>{s.uniforms.natureTime=time;s.vertexShader='uniform float natureTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 transformed.z+=sin(position.x*7.0-natureTime*7.5+float(gl_InstanceID)*1.7)*.16*position.x;
 transformed.y*=1.0-position.x*.55;`);};
 flagMat.customProgramCacheKey=()=>'pennant-wave';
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
   for(const {b,radius,phase} of boats){const a=t*.018*(70/radius)+phase;b.position.set(Math.cos(a)*radius,Math.sin(t*1.3+phase)*.08-.1,Math.sin(a)*radius*.78);b.rotation.set(Math.sin(t*.9+phase)*.025,-a,Math.sin(t*1.1+phase)*.06);}
   for(const {o,y,phase} of balloons){o.position.y=y+Math.sin(t*.23+phase)*1.6;o.rotation.y=t*.04+phase;const f=o.userData.flame;f.scale.setScalar(weather==='night'?1.3+.5*Math.sin(t*13+phase):.55+.3*Math.max(0,Math.sin(t*1.7+phase)));}
   house.userData.beam.rotation.y=t*.7;
  }
 };
}
