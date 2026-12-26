import * as T from 'three';
export async function loadFoliage(renderer){
 const t=await new T.TextureLoader().loadAsync('./assets/pbr/leaf-cluster-original.png');
 t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;
}
// Cluster the original leaf positions, not a generic sphere. Preserve gaps and canopy silhouette.
export function leafCards(source,cell,seed){
 const p=source.attributes.position,groups=new Map();source.computeBoundingBox();
 const center=source.boundingBox.getCenter(new T.Vector3()),size=source.boundingBox.getSize(new T.Vector3());
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),key=[Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell)].join(',');
  let q=groups.get(key);if(!q)groups.set(key,q=[0,0,0,0]);q[0]+=x;q[1]+=y;q[2]+=z;q[3]++;
 }
 let rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const pos=[],nor=[],uv=[],colors=[],indices=[];
 for(const [sx,sy,sz,n] of groups.values()){
  if(n<3)continue;const c=new T.Vector3(sx/n,sy/n,sz/n);
  const normal=c.clone().sub(center).divide(size).normalize();
  if(normal.lengthSq()<.01)normal.set(0,1,0);
  for(let k=0;k<2;k++){
   const a=rand()*Math.PI*2+k*Math.PI*.5,u=new T.Vector3(Math.cos(a),.14*(rand()-.5),Math.sin(a)).normalize(),vv=new T.Vector3(-u.z,1.3,u.x).normalize();
   const span=cell*(.53+Math.min(1,n/50)*.32+rand()*.17);
   const tint=.88+rand()*.12,base=pos.length/3;
   for(const [x,y,ux,uy] of [[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]]){
    const q=c.clone().addScaledVector(u,x*span).addScaledVector(vv,y*span);
    pos.push(q.x,q.y,q.z);nor.push(normal.x,normal.y,normal.z);uv.push(ux,uy);colors.push(tint*(.96+rand()*.04),tint,tint*(.91+rand()*.09));
   }indices.push(base,base+1,base+2,base,base+2,base+3);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeBoundingSphere();return g;
}
export function leafMaterial(m,texture){
 m.map=texture;m.alphaTest=.39;m.alphaToCoverage=true;m.transparent=false;m.depthWrite=true;m.vertexColors=true;m.roughness=.82;m.side=T.DoubleSide;m.color.multiplyScalar(1.75);m.emissive.copy(m.color);m.emissiveIntensity=.20;m.needsUpdate=true;
}
