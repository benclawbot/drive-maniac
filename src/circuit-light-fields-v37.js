// Node-only diagnostics fixture. Load the exact distributed per-route atlases;
// keeping one copy avoids including all circuit fields in the browser bundle.
import {readdirSync,readFileSync} from 'node:fs';
const base=new URL('../assets/pbr/circuit-light-v37/',import.meta.url);
export const PACKED_LIGHT_FIELDS=Object.fromEntries(readdirSync(base).filter(f=>/^[a-z]+-[md]\.json$/.test(f)).sort().map(f=>{
 const {key,field}=JSON.parse(readFileSync(new URL(f,base),'utf8'));return [key,field];
}));
