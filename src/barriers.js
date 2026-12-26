import * as T from 'three';
function geom(d,curb=false){
 const g=new T.BufferGeometry(),verts=d.vertices,idx=[],a=[],b=[];
 for(let i=0;i<d.quads.length;i++){const [q,r,s,t]=d.quads[i],to=curb?(d.colors[i]?b:a):idx;to.push(q,r,s,q,s,t);}
 g.setAttribute('position',new T.Float32BufferAttribute(verts.flat(),3));
 if(curb){g.setIndex(a.concat(b));g.addGroup(0,a.length,0);g.addGroup(a.length,b.length,1);const uv=[];for(const p of verts)uv.push(p[0]*1.7,-p[2]*1.7);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));}else g.setIndex(idx);
 g.computeVertexNormals();return g;
}
export function addBarriers(root,data,{deck,red,white}){
 const steel=new T.MeshStandardMaterial({color:0x727b85,metalness:.62,roughness:.46,side:T.DoubleSide});
 const rubber=new T.MeshStandardMaterial({color:0x3a4145,roughness:.75,metalness:.1,side:T.DoubleSide});
 const post=new T.MeshStandardMaterial({color:0x687078,metalness:.55,roughness:.58});
 const reflector=new T.MeshStandardMaterial({color:0xe93812,emissive:0xc12806,emissiveIntensity:.14,roughness:.25,metalness:.12});
 const groove=new T.MeshStandardMaterial({color:0x66615a,roughness:.84});
 const items=[];
 for(const [key,d] of Object.entries(data.meshes)){const m=key==='concrete'?deck:key.startsWith('rub')?rubber:steel;const o=new T.Mesh(geom(d),m);o.name='Wide barrier '+key;o.castShadow=true;o.receiveShadow=true;root.add(o);items.push(o);}
 for(const [side,d] of Object.entries(data.curbs)){const o=new T.Mesh(geom(d,true),[red,white]);o.name='Wide painted kerb '+side;o.receiveShadow=true;root.add(o);items.push(o);}
 const detail=[];const dummy=new T.Object3D();
 for(const [key,dim,mat] of [['posts',[.72,.93,.17],post],['reflectors',[.065,.115,.20],reflector],['seams',[1.15,.012,.025],groove]]){
  const p=data[key],o=new T.InstancedMesh(new T.BoxGeometry(...dim),mat,p.length);o.name='Barrier '+key;o.castShadow=key==='posts';o.receiveShadow=true;
  for(let i=0;i<p.length;i++){let [x,y,z,yaw]=p[i];dummy.position.set(x,y,z);dummy.rotation.set(0,yaw,0);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);}
  o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();root.add(o);detail.push(o);
 }
 return {items,detail};
}
