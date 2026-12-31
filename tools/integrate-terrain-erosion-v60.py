from pathlib import Path
import json,numpy as np
B=Path('bake');data=json.loads((B/'erosion-payload.json').read_text())
for key,o in data.items():
 p=np.fromfile(B/(key+'.f32'),np.float32).reshape(-1,3);q=np.fromfile(B/(key+'.q8'),np.int8);p[:,1]=(p[:,1].astype(np.float64)+q.astype(np.float64)*.02).astype(np.float32)
 h=2166136261
 for x in p.tobytes():h=(h^x)*16777619&0xffffffff
 o['after']=f'{h:08x}'
code="""// Deterministic release-only hydraulic, aeolian and thermal residual fields.
// Source: exact generated V59 terrain. Seven natural terrains change; developed
// city/docks carry intentionally zero relief. Custom and Cascade never match.
const BAKES=Object.freeze(PAYLOAD);
function fingerprint(p){
 const a=p instanceof Float32Array?p:Float32Array.from(p),bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
 let h=2166136261;for(const x of bytes)h=Math.imul(h^x,16777619);
 return (h>>>0).toString(16).padStart(8,'0');
}
export function terrainErosionLightingKey(id,positions=null){
 const row=BAKES[id];if(!row)return '';
 return 'erosion60-'+(positions?fingerprint(positions):row.after);
}
export function applyCircuitTerrainErosion(p,id){
 const row=BAKES[id];if(!row||!row.changed||p.length!==133*133*3||fingerprint(p)!==row.hash)return false;
 const packed=Uint8Array.from(atob(row.b64),c=>c.charCodeAt(0)),out=new Int8Array(133*133);let k=0;
 for(let i=0;i<packed.length&&k<out.length;){const cmd=packed[i++],n=(cmd&127)+1;if(k+n>out.length)throw Error('Invalid circuit erosion bake length');if(cmd&128)k+=n;else{if(i+n>packed.length)throw Error('Truncated circuit erosion bake');for(let j=0;j<n;j++)out[k++]=packed[i++];}}
 if(k!==out.length)throw Error('Incomplete circuit erosion bake');
 for(let i=0;i<out.length;i++)if(out[i])p[i*3+1]=Math.fround(p[i*3+1])+out[i]*.02;
 if(fingerprint(p)!==row.after)throw Error('Circuit erosion output mismatch');return true;
}
""".replace('PAYLOAD',json.dumps(data,separators=(',',':')))
Path('src/circuit-terrain-erosion-v60.js').write_text(code)
def edit(file,a,b):
 p=Path(file);s=p.read_text();assert s.count(a)==1,(file,a,s.count(a));p.write_text(s.replace(a,b))
edit('src/circuit-world.js',"import {customEdgeTrack,roadCoversPoint,exposedCircuitEdge} from './circuit-edge.js';","import {customEdgeTrack,roadCoversPoint,exposedCircuitEdge} from './circuit-edge.js';\nimport {applyCircuitTerrainErosion} from './circuit-terrain-erosion-v60.js';")
edit('src/circuit-world.js',' if(ridgeBlend)softenRidges(p,ridgeBlend,N);',' if(ridgeBlend)softenRidges(p,ridgeBlend,N);\n // Apply the guarded signed offline residual to the final actual terrain.\n applyCircuitTerrainErosion(p,spec.id);')
edit('src/circuit-baked-light.js',"import {assetURL} from './asset-revisions.js';","import {assetURL} from './asset-revisions.js';\nimport {terrainErosionLightingKey} from './circuit-terrain-erosion-v60.js';")
edit('src/circuit-baked-light.js','export function routeLightingKey(track,mobile){','export function routeLightingKey(track,mobile,terrain=null){')
edit('src/circuit-baked-light.js'," return track.id+':'+(mobile?'m':'d')+':'+(h>>>0).toString(16)+':'+track.width;"," const terrainKey=terrainErosionLightingKey(track.id,terrain?.geometry?.attributes?.position?.array);\n return track.id+':'+(mobile?'m':'d')+':'+(h>>>0).toString(16)+':'+track.width+(terrainKey?':'+terrainKey:'');")
edit('src/circuit-baked-light.js','function packedFor(track,mobile){\n const key=routeLightingKey(track,mobile),','function packedFor(track,mobile,terrain){\n const key=routeLightingKey(track,mobile,terrain),')
edit('src/circuit-baked-light.js'," let data=packedFor(track,mobile),source='offline';"," let data=packedFor(track,mobile,terrain),source='offline';")
