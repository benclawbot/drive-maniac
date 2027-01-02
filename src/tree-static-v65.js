import * as T from 'three';
// Static Cascade pose matrices, same authoring/LOD selection and exact Float32
// upload bytes. Only update changed visible slots; merge unconsumed ranges.
export function createStaticTreeMatrixCache(){
 const matrices=new WeakMap(),previous=new WeakMap(),dummy=new T.Object3D();
 function matrix(p){
  const h=matrices.get(p),a=p.p,b=p.s,y=p.yaw,v=h?.values;
  if(v&&v[0]===a[0]&&v[1]===a[1]&&v[2]===a[2]&&v[3]===b[0]&&v[4]===b[1]&&v[5]===b[2]&&v[6]===y)return h;
  dummy.position.set(...p.p);dummy.scale.set(...p.s);dummy.rotation.set(0,-p.yaw,0);dummy.updateMatrix();
  const next={values:[...a,...b,y],matrix:dummy.matrix.clone()};matrices.set(p,next);return next;
 }
 return {sync(poses,batches){
  if(!batches.length)return 0;
  const entries=poses.map(matrix);let writes=0;
  for(const b of batches){
   let prev=previous.get(b);if(!prev){prev=[];previous.set(b,prev);b.instanceMatrix.setUsage(T.DynamicDrawUsage);}
   let lo=Infinity,hi=0;
   b.count=poses.length;
   for(let i=0;i<entries.length;i++){
    const m=entries[i];if(prev[i]===m)continue;
    prev[i]=m;b.setMatrixAt(i,m.matrix);lo=Math.min(lo,i);hi=Math.max(hi,i+1);writes++;
   }
   // Don't erase unused tail: if the same roots reappear there, the bytes are
   // still identical; a count-only reduction needs zero GPU writes.
   if(hi>lo){lo*=16;hi*=16;
    for(const range of b.instanceMatrix.updateRanges){lo=Math.min(lo,range.start);hi=Math.max(hi,range.start+range.count);}
    b.instanceMatrix.clearUpdateRanges();b.instanceMatrix.addUpdateRange(lo,hi-lo);b.instanceMatrix.needsUpdate=true;
   }
  }
  return writes;
 }};
}
