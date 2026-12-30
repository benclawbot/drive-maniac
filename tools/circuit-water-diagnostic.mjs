// Export the precise generated island terrain, water mask and per-circuit
// shoreline texture for the native matched-material diagnostic.
import * as T from 'three';
import {CIRCUITS,makeCircuitRoute} from '../src/circuit-catalog.js';
import {createCircuitWorld,terrainHeightSampler} from '../src/circuit-world.js';
const spec=CIRCUITS.find(s=>s.biome==='island'),track=makeCircuitRoute(spec),scene=new T.Scene(),world=createCircuitWorld(scene,track,spec,{mobile:true}),w=scene.getObjectByName('island animated water');
const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};w.material.onBeforeCompile(shader);
const u=shader.uniforms;
function mesh(o){o.updateMatrixWorld(true);const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);return {position:Array.from(g.attributes.position.array),normal:Array.from(g.attributes.normal.array),color:Array.from(g.attributes.color.array),index:Array.from(g.index.array)};}
const N=u.dmCircuitBedResolution.value,field=u.dmCircuitBed.value.image.data,min=u.dmCircuitBedMin.value,extent=u.dmCircuitBedSize.value,ground=terrainHeightSampler(world.terrain);
let best=null;
for(let j=8;j<N-8;j++)for(let i=8;i<N-8;i++){
 const k=(j*N+i)*4,ds=(field[k+1]/255-.5)*32,d=field[k]/255*8;if(ds<.10||ds>1.10||d>.75)continue;
 const x=min.x+i/(N-1)*extent.x,z=min.y+j/(N-1)*extent.y,nx=field[k+2]/255*2-1,nz=field[k+3]/255*2-1;
 const deep= w.position.y-ground(x+nx*14,z+nz*14),dry=ground(x-nx*8,z-nz*8)-w.position.y;
 const sq=track.samples.reduce((m,p)=>Math.min(m,(p.x-x)**2+(p.z-z)**2),Infinity);
 if(deep<2.3||dry<.5||sq<64||sq>950)continue;
 const score=deep+dry*.25-Math.abs(Math.sqrt(sq)-18)*.13;if(!best||score>best.score)best={x,z,nx,nz,score};
}
if(!best)throw new Error('No diagnostic camera shore');
const center=[best.x,w.position.y+.1,best.z],eye=[best.x+best.nx*29,w.position.y+17,best.z+best.nz*29];
const oldN=128,oldField=new Uint8Array(oldN*oldN*4);for(let j=0;j<oldN;j++)for(let i=0;i<oldN;i++){const k=(j*oldN+i)*4;oldField[k]=Math.round(T.MathUtils.clamp((w.position.y-ground(min.x+i/(oldN-1)*extent.x,min.y+j/(oldN-1)*extent.y))/3,0,1)*255);oldField[k+3]=255;}
console.log(JSON.stringify({terrain:mesh(world.terrain),water:mesh(w),field:Array.from(field),N,oldField:Array.from(oldField),oldN,min:min.toArray(),extent:extent.toArray(),half:u.dmWaterHalf.value.toArray(),center:u.dmWaterCenter.value.toArray(),eye,target:center,waterY:w.position.y,look:Object.fromEntries(['oceanShallow','oceanDeep','oceanFoam','oceanGlitter','oceanSun'].map(k=>[k,u[k].value.toArray()])),strength:u.oceanStrength.value,amplitude:u.dmWaterAmplitude.value}));
