import * as T from 'three';

// Static, opaque procedural architecture only. Keep every original matrix,
// color, material and triangle. Cull instances by conservative transformed
// bounds, not distance, pixel size, or a throttled visibility approximation.
// Native shadow-pass work must receive all off-camera casters it could see.
const CELL=16,EPS=.025,MIN_TRIANGLES=900,MIN_INSTANCES=32;
const fullCount=o=>o.instanceMatrix.count;
export function sceneryBatchEligible(o){
 return o.isInstancedMesh&&o.instanceMatrix.usage===T.StaticDrawUsage&&o.count===fullCount(o)&&o.count>=MIN_INSTANCES&&
  /^Circuit details |^Crafted landmark /.test(o.name)&&!Array.isArray(o.material)&&!o.material.transparent&&!o.material.displacementMap&&
  !o.morphTexture&&!o.customDepthMaterial&&!o.customDistanceMaterial&&
  (o.geometry.index?.count??o.geometry.attributes.position.count)*o.count/3>=MIN_TRIANGLES;
}
function extent(b){return [b.min.x-EPS,b.min.y-EPS,b.min.z-EPS,b.max.x+EPS,b.max.y+EPS,b.max.z+EPS];}
function intersects(b,p){
 // 0 outside, 1 intersecting, 2 wholly inside. Exact plane/AABB support
 // vertices, padded to protect the rasterization seam and rounding noise.
 let inside=true;
 for(let i=0;i<24;i+=4){
  const x=p[i],y=p[i+1],z=p[i+2],w=p[i+3];
  if(x*b[x>=0?3:0]+y*b[y>=0?4:1]+z*b[z>=0?5:2]+w<0)return 0;
  if(x*b[x>=0?0:3]+y*b[y>=0?1:4]+z*b[z>=0?2:5]+w<0)inside=false;
 }
 return inside?2:1;
}
function planes(f){const a=new Float64Array(24);for(let i=0;i<6;i++){const p=f.planes[i];a.set([p.normal.x,p.normal.y,p.normal.z,p.constant],i*4);}return a;}
function unionTest(b,views){let k=0;for(const p of views){const v=intersects(b,p);if(v===2)return 2;if(v)k=1;}return k;}
function prepare(o){
 const n=o.count,source=o.instanceMatrix.array.slice(),colors=o.instanceColor?.array.slice()||null,world=o.matrixWorld.elements.slice();
 const bounds=[],cells=new Map(),matrix=new T.Matrix4(),box=new T.Box3(),g=o.geometry;
 if(!g.boundingBox)g.computeBoundingBox();
 if(!o.boundingSphere)o.computeBoundingSphere(); // retain original full bound, including any off-camera shadow caster
 for(let i=0;i<n;i++){
  matrix.fromArray(source,i*16).premultiply(o.matrixWorld);
  box.copy(g.boundingBox).applyMatrix4(matrix);
  const b=extent(box);bounds.push(b);
  const key=Math.floor((b[0]+b[3])/(2*CELL))+','+Math.floor((b[2]+b[5])/(2*CELL));
  let c=cells.get(key);if(!c){c={ids:[],box:b.slice()};cells.set(key,c);}
  c.ids.push(i);for(let j=0;j<3;j++){c.box[j]=Math.min(c.box[j],b[j]);c.box[j+3]=Math.max(c.box[j+3],b[j+3]);}
 }
 o.instanceMatrix.setUsage(T.DynamicDrawUsage);o.instanceColor?.setUsage(T.DynamicDrawUsage);
 const mask=new Uint8Array(n),ids=Int32Array.from({length:n},(_,i)=>i);
 const t=(g.index?.count??g.attributes.position.count)/3;
 let dirtyFrom=n,dirtyTo=0;
 function write(i,id){if(ids[i]===id)return;ids[i]=id;let j=i*16,k=id*16;for(let a=0;a<16;a++)o.instanceMatrix.array[j+a]=source[k+a];
  if(colors){j=i*3;k=id*3;for(let a=0;a<3;a++)o.instanceColor.array[j+a]=colors[k+a];}
  dirtyFrom=Math.min(dirtyFrom,i);dirtyTo=Math.max(dirtyTo,i+1);
 }
 function flush(count){
  o.count=count;
  // One contiguous dirty span, only when membership changes. Never flag a
  // static batch every frame or upload the unused tail.
  if(dirtyTo>dirtyFrom){
   for(const [a,k] of [[o.instanceMatrix,16],[o.instanceColor,3]])if(a){
    // The renderer may not have consumed the previous update if a mesh was
    // culled as a whole. Merge pending ranges rather than discarding them.
    let lo=dirtyFrom*k,hi=dirtyTo*k;
    for(const r of a.updateRanges){lo=Math.min(lo,r.start);hi=Math.max(hi,r.start+r.count);}
    a.clearUpdateRanges();a.addUpdateRange(lo,hi-lo);a.needsUpdate=true;
   }
  }
  const changed=dirtyTo>dirtyFrom;dirtyFrom=n;dirtyTo=0;return changed;
 }
 return {o,n,t,ids,source,colors,world,bounds,cells:[...cells.values()],update(views){
  // This world is static. If future callers animate the group, restore the
  // full original batch and let Three's own transformed bound handle it.
  const same=world.every((v,i)=>v===o.matrixWorld.elements[i]);
  let k=0;
  if(!same||!views){for(let i=0;i<n;i++)write(k++,i);}
  else{
   mask.fill(0);
   for(const c of cells.values()){const hit=unionTest(c.box,views);if(!hit)continue;
    if(hit===2)for(const i of c.ids)mask[i]=1;
    else for(const i of c.ids)if(unionTest(bounds[i],views))mask[i]=1;
   }
   for(let i=0;i<n;i++)if(mask[i])write(k++,i);
  }
  return flush(k);
 }};
}
// Hook runs after the renderer updates scene and camera matrices, immediately
// before Three builds the render list and its optional shadow pass. There is
// no camera lag even during replay cuts, zoom, menu or rapid orbiting.
export function createStaticSceneryCulling(group,scene){
 group.updateMatrixWorld(true);
 const batches=[];group.traverse(o=>{if(sceneryBatchEligible(o))batches.push(prepare(o));});
 const pv=new T.Matrix4(),f=new T.Frustum(),state={batches:batches.length,instances:batches.reduce((n,b)=>n+b.n,0),triangles:batches.reduce((n,b)=>n+b.t*b.n,0),visibleInstances:0,visibleTriangles:0,changedBatches:0,shadowViews:0};
 function cameraPlanes(camera){return planes(f.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth));}
 function update(camera,renderer){
  // Unsupported camera/shadow types fail open. No visual compromise.
  const main=camera?.isCamera&&!camera.isArrayCamera?[cameraPlanes(camera)]:null;
  let caster=main,receiver=main,shadowViews=0;
  const sm=renderer?.shadowMap;
  if(main&&sm?.enabled&&(sm.autoUpdate||sm.needsUpdate)){
   const shadowPlanes=[];let unknown=false;
   scene.traverseVisible(light=>{
    if(!light.isLight||!light.castShadow||!light.shadow||!(light.shadow.autoUpdate||light.shadow.needsUpdate))return;
    const shadow=light.shadow;
    if(!light.layers.test(camera.layers))return;
    if(light.isPointLight||shadow.getViewportCount()!==1){unknown=true;return;}
    shadow.updateMatrices(light,camera);shadowPlanes.push(planes(shadow.getFrustum(0)));
   });
   shadowViews=shadowPlanes.length;
   caster=unknown?null:main.concat(shadowPlanes);
   if(sm.type===T.VSMShadowMap)receiver=caster;
  }
  let instances=0,triangles=0,changed=0;
  for(const b of batches){if(b.update(b.o.castShadow?caster:receiver))changed++;instances+=b.o.count;triangles+=b.o.count*b.t;}
  Object.assign(state,{visibleInstances:instances,visibleTriangles:triangles,changedBatches:changed,shadowViews});
  return state;
 }
 const prior=scene.onBeforeRender;scene.onBeforeRender=function(renderer,sc,camera,target){prior.call(this,renderer,sc,camera,target);update(camera,renderer);};
 return {update,state,batches};
}
