// Extract a real Neon tower and its front-facing window/trim instance geometry.
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld} from '../src/circuit-world.js';
const spec=CIRCUITS.find(s=>s.biome==='neon'),scene=new T.Scene(),w=createCircuitWorld(scene,makeCircuitRoute(spec),spec,{skipLightingBake:true});
const roles={},m=new T.Matrix4(),c=new T.Color(),p=new T.Vector3(),scale=new T.Vector3(),q=new T.Quaternion();
w.group.traverse(o=>{
 if(!o.isInstancedMesh||!o.material.userData.architectureFinish)return;
 const key=o.material.userData.architectureFinish,a=roles[key]??=[];roles[key]=a;
 for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.decompose(p,q,scale);o.getColorAt(i,c);a.push({p:p.toArray(),s:scale.toArray(),c:c.toArray()});}
});
const towers=roles.tower.filter(o=>o.s[1]>6&&o.s[1]<12).sort((a,b)=>Math.abs(a.s[1]-9)-Math.abs(b.s[1]-9));
const tower=towers.find(o=>o.c[0]>.35&&o.c[1]>.18)||towers[0];
const [x,y,z]=tower.p,[W,H,D]=tower.s,front=z+D*.5;
const fits=o=>Math.abs(o.p[0]-x)<W*.54&&o.p[1]>y-H*.5-.1&&o.p[1]<y+H*.5+.5&&Math.abs(o.p[2]-front)<.88&&o.s[2]<.94;
let windows=['officeWindowDark','officeWindow','lobbyGlass'].flatMap(k=>(roles[k]||[]).filter(fits).map(o=>({...o,key:k})));
const cap=roles.towerTrim.find(o=>Math.abs(o.p[0]-x)<.001&&Math.abs(o.p[2]-z)<.001&&Math.abs(o.p[1]-y-H*.5-.2)<.015);
console.log(JSON.stringify({tower,windows,cap}));
