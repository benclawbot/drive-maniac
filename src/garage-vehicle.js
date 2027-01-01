import * as T from 'three';
import {waitForGpu} from './render-warmup.js';
import {tuneCarFinish,releaseCarFinish,createCarWeatherBinding} from './car-finish.js';
import {createGarageLiveryController,drawLiverySwatch} from './garage-livery.js';
export const FACTORY_GT3={id:'gt3',name:'Porsche 911 GT3',file:'gt3-high.glb',dimensions:[1.96,1.3,4.45]};

export function garageParts(root,controller,{imported=false,paintMaterials=[],atlasPaintMaterials=[],paintUVBounds=null,paintMask=null}={}){
 root.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(root),parts=[];
 const weatherBinding=createCarWeatherBinding(1);parts.weatherBinding=weatherBinding;
 const rootInv=root.matrixWorld.clone().invert(),bodyNames=new Set(['body','front-left','front-right','rear-left','rear-right']);
 const paintNames=new Set(paintMaterials),atlasNames=new Set(atlasPaintMaterials);
 const visit=(node,name)=>{
  const pivot=node.position.clone(),inv=node.matrixWorld.clone().invert();
  node.traverse(o=>{
   if(!o.isMesh)return;
   const local=inv.clone().multiply(o.matrixWorld),localToCar=rootInv.clone().multiply(o.matrixWorld);
   const originals=Array.isArray(o.material)?o.material:[o.material];
   const materials=originals.map(m=>m.clone());
   const bindings=[];
   // Clone only paint geometry, because the activation attribute is exclusive
   // to each studio/vehicle instance. Nonpaint geometry is shared.
   let geometry=o.geometry,ownsGeometry=false;
   for(const material of materials){
    const isAtlas=imported&&atlasNames.has(material.name)&&!material.name.includes('headlamp');const mask=isAtlas?paintUVBounds:null,safeMask=isAtlas?paintMask:null;
    // The source Supra exposes an explicit PAINTMAIN slot even though its
    // authored livery remains locked; weather only, never recolor that slot.
    const exterior=imported&&['paintmain'].includes(material.name.toLowerCase());
    const paint=tuneCarFinish(material,{paint:imported&&paintNames.has(material.name),preserveOriginal:imported,weatherOnly:!!(mask||safeMask)||exterior,maskedWeather:!!(mask||safeMask),weatherBinding,localToCar,bounds});
    if(paint||mask||safeMask){if(!ownsGeometry){geometry=geometry.clone();ownsGeometry=true;}
     bindings.push(controller.bindMaterial(material,{geometry,localToCar,bounds,capacity:1,paintUVBounds:mask,paintMask:safeMask}));}
   }
   const batch=new T.InstancedMesh(geometry,Array.isArray(o.material)?materials:materials[0],1);
   batch.frustumCulled=false;batch.castShadow=false;batch.receiveShadow=true;batch.count=0;batch.name='Garage '+name;
   batch.setColorAt(0,new T.Color(imported?0xffffff:0xe91d20));
   for(const binding of bindings)binding.setPlayerIndex(0);
   parts.push({batch,name,pivot,local,bindings,materials,ownsGeometry});
  });
 };
 if(root.children.length&&root.children.every(node=>bodyNames.has(node.name.replace(/-far$/,'')))){
  for(const node of root.children)visit(node,node.name.replace(/-far$/,''));
 }else{
  const group=new T.Group();group.add(root);group.updateMatrixWorld(true);visit(group,'body');group.remove(root);
 }
 return {parts,bounds};
}
export function releaseGarageParts(parts){for(const p of parts){p.batch.removeFromParent();p.batch.dispose();if(p.ownsGeometry)p.batch.geometry.dispose();for(const m of p.materials){releaseCarFinish(m);m.dispose();}}}
export async function drawGaragePreview(renderer,environment,root,model,config,angle,canvas,artwork=null,valid=()=>true){
 const controller=createGarageLiveryController(config);controller.setArtwork(artwork);
 const {parts,bounds}=garageParts(root,controller,{imported:model.id!=='gt3',paintMaterials:model.paintMaterials,atlasPaintMaterials:model.atlasPaintMaterials,paintUVBounds:model.paintUVBounds,paintMask:root.userData.garagePaintMask});
 const scene=new T.Scene();scene.environment=environment;scene.background=new T.Color(0x142c42);
 const hemi=new T.HemisphereLight(0xe6efff,0x506378,2.0),key=new T.DirectionalLight(0xfff3df,3);
 key.position.set(-4,9,6);scene.add(hemi,key);
 const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3()),m=new T.Matrix4(),offset=new T.Matrix4();
 for(const p of parts){p.batch.count=1;p.batch.setMatrixAt(0,m.copy(offset.makeTranslation(p.pivot.x,p.pivot.y,p.pivot.z)).multiply(p.local));p.batch.instanceMatrix.needsUpdate=true;scene.add(p.batch);}
 const base=new T.Mesh(new T.CylinderGeometry(Math.max(size.x,size.z)*.65,Math.max(size.x,size.z)*.70,.12,64),new T.MeshStandardMaterial({color:0x385264,metalness:.2,roughness:.59}));
 base.position.set(center.x,bounds.min.y-.06,center.z);scene.add(base);
 const w=canvas.width,h=canvas.height,camera=new T.PerspectiveCamera(34,w/h,.05,100);
 const a=angle*Math.PI/180,dist=Math.max(size.z,size.x)*1.74;
 camera.position.set(center.x+Math.sin(a)*dist,center.y+dist*.64,center.z+Math.cos(a)*dist);camera.lookAt(center.x,center.y-.04,center.z);
 const rt=new T.WebGLRenderTarget(w,h,{type:T.UnsignedByteType,depthBuffer:true});
 rt.texture.colorSpace=T.SRGBColorSpace;
 const old=renderer.getRenderTarget(),oldExposure=renderer.toneMappingExposure,oldAuto=renderer.shadowMap.autoUpdate;
 try{
  renderer.toneMappingExposure=1.08;renderer.shadowMap.autoUpdate=false;
  try{renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,camera);}
  finally{renderer.setRenderTarget(old);renderer.toneMappingExposure=oldExposure;renderer.shadowMap.autoUpdate=oldAuto;}
  // Restore the game render state before yielding. Do not read pixels
  // until a non-blocking fence confirms this preview draw has completed.
  renderer.setRenderTarget(old);renderer.toneMappingExposure=oldExposure;renderer.shadowMap.autoUpdate=oldAuto;
  const status=await waitForGpu(renderer.getContext?.(),{timeoutMs:2000});
  if(!valid())return false;if(status!=='ready')throw Error('Garage GPU readback '+status);
  const rgba=new Uint8Array(w*h*4);renderer.readRenderTargetPixels(rt,0,0,w,h,rgba);
  if(!valid())return false;
  const ctx=canvas.getContext('2d'),im=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)im.data.set(rgba.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);ctx.putImageData(im,0,0);return true;
 }finally{rt.dispose();base.geometry.dispose();base.material.dispose();releaseGarageParts(parts);}
}
export async function drawGarageFallback(canvas,config,model,valid=()=>true,artwork=null){
 const img=new Image();img.src='./assets/runtime/garage/'+model.id+'-thumb.jpg';try{await img.decode();}catch{}
 if(!valid())return false;
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;g.fillStyle='#182e40';g.fillRect(0,0,w,h);
 if(img.naturalWidth){const dh=h*.70,dw=dh*img.naturalWidth/img.naturalHeight;g.drawImage(img,(w-dw)/2,0,dw,dh);}
 const swatch=document.createElement('canvas');swatch.width=w;swatch.height=Math.round(h*.26);drawLiverySwatch(swatch,config,artwork?.image);
 g.drawImage(swatch,0,Math.round(h*.70),w,Math.round(h*.26));
 g.fillStyle='rgba(8,20,31,.9)';g.fillRect(0,h-29,w,29);g.fillStyle='#fff';g.font='bold 15px sans-serif';g.textAlign='left';g.textBaseline='middle';g.fillText('Original model reference  /  Selected paint sample',10,h-15);
 return true;
}

export function disposeGarageRoot(root){
 if(!root)return;root.userData.garagePaintMask?.dispose();const geometries=new Set(),materials=new Set(),textures=new Set();
 root.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}});
 for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
}
