import * as T from 'three';
export const wearColors={edgepaint:0xc6c1af,edgegrit:0x464139,rubber_light:0x282624,rubber_dark:0x201e1d,crack:0x272421,patch:0x41403d};
export function addRoadWear(root,data,scan=null){
 const layers=[];const batches=[];
 for(const [name,verts] of Object.entries(data.layers)){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts.flat(),3));g.computeVertexNormals();
  let attrs={color:wearColors[name],roughness:.87,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1};
  if(name==='patch'&&scan){const uv=[];for(const p of verts)uv.push(p[0]/3,-p[2]/3);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));attrs={...attrs,color:0xffffff,map:scan.map,normalMap:scan.normalMap,roughnessMap:scan.roughnessMap,normalScale:new T.Vector2(.82,.82)};}
  const m=new T.MeshStandardMaterial(attrs);if(name==='patch'&&scan)m.color.setScalar(1.3);
  const o=new T.Mesh(g,m);o.name='Road wear: '+name;o.receiveShadow=true;root.add(o);layers.push(o);
 }
 const styles={gravel:[0x918578,.75,1,.45],rubber:[0x383532,.65,1,.44],leaf:[0xab7133,.6,1,.10],chip:[0x807a70,1,.7,.065]};
 const dummy=new T.Object3D();
 for(const [name,[color,x,y,z]] of Object.entries(styles)){
  const g=new T.IcosahedronGeometry(1,0);g.scale(x,z,y);
  const m=new T.MeshStandardMaterial({color,roughness:.89});
  const instances=data.instances.filter(a=>a[0]===name);
  const o=new T.InstancedMesh(g,m,instances.length);o.name='Instanced roadside '+name;o.receiveShadow=true;o.castShadow=false;
  for(let i=0;i<instances.length;i++){
   const [_,px,py,pz,s,a,b]=instances[i];
   dummy.position.set(px,py,pz);dummy.rotation.set(0,a,0);dummy.scale.set(s,s,s*b);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix);
  }
  o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();root.add(o);batches.push(o);
 }
 return {layers,batches};
}
export function roadAnisotropy(renderer,mobile=false){
 const cap=renderer?.capabilities?.getMaxAnisotropy?.();
 return renderer?Math.max(1,Math.min(mobile?8:16,Number.isFinite(cap)?cap:1)):8;
}
export async function roadScan(path='./assets/pbr/',renderer=null,mobile=false){
 const loader=new T.TextureLoader();const files=['asphalt_track_diff_2k.jpg','asphalt_track_nor_gl_2k.jpg','asphalt_track_rough_2k.jpg'];
 const [map,normalMap,roughnessMap]=await Promise.all(files.map(f=>loader.loadAsync(path+f)));
 for(const t of [map,normalMap,roughnessMap]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=roadAnisotropy(renderer,mobile);t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;}
 map.colorSpace=T.SRGBColorSpace;return {map,normalMap,roughnessMap,normalScale:new T.Vector2(.68,.68)};
}
// Reorder index ranges into exactly two material batches rather than hundreds of tiny groups.
export function batchKerbs(g,indices,count){
 const a=[],b=[];
 for(let i=0;i<count;i++)((Math.floor(i/4)%2)?b:a).push(...indices.slice(i*6,i*6+6));
 g.setIndex(a.concat(b));g.clearGroups();g.addGroup(0,a.length,0);g.addGroup(a.length,b.length,1);
}
