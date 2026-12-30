import {mkdirSync,writeFileSync} from 'node:fs';
import {bakeGrade,GRADES,GRADE_SIZE} from '../src/color-grade-v37.js';
const out=new URL('../assets/pbr/grade-v37/',import.meta.url);
mkdirSync(out,{recursive:true});
for(const weather of Object.keys(GRADES)){
 const bytes=bakeGrade(weather);writeFileSync(new URL(weather+'.rgba',out),bytes);
 console.log(weather,GRADE_SIZE+'³ RGBA8',bytes.length);
}
