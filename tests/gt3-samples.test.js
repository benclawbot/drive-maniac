import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gt3Weights,gt3Rates,GT3_BANK,createGT3Bank} from '../src/gt3-samples.js';
import {createDrivetrain,stepDrivetrain,IDLE_RPM,REDLINE_RPM} from '../src/engine-model.js';
test('all three actual GT3-derived loop files are verified, short, and continuous',()=>{
 const data=JSON.parse(readFileSync(new URL('../assets/audio/gt3/loops.json',import.meta.url)));
 assert.equal(data.length,3);for(const d of data){
  const bytes=readFileSync(new URL('../assets/audio/gt3/'+d.file,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),d.sha256);
  assert.ok(d.rms>.075&&d.rms<=.20&&d.join_delta<.12);assert.ok(d.seconds>.2&&d.seconds<2);
 }
 for(let r=IDLE_RPM;r<=REDLINE_RPM;r+=5){const w=gt3Weights(r);assert.ok(w.every(v=>v>=0&&v<=1));assert.ok(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-9);assert.ok(gt3Rates(r).every(v=>v>=.28&&v<=2.5));}
});
test('the sampled engine uses an asynchronous shared bank and gentle RPM layer blending',async()=>{
 let fetches=0,sources=0;const values=[];const param=()=>({value:0,setTargetAtTime(v){values.push(v)}}),node=()=>({gain:param(),connect(){}});const ctx={currentTime:1,decodeAudioData:async x=>x,createBufferSource(){sources++;return {playbackRate:param(),connect(){},start(){}};},createGain:node};
 const bank=createGT3Bank(ctx,{fetcher:async()=>{fetches++;return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};}});
 const a=bank.voice(node()),b=bank.voice(node());assert.equal(a.update(4000,.5),false);assert.ok(await bank.preload());await bank.preload();assert.equal(fetches,GT3_BANK.length);
 assert.ok(a.update(4000,.5));assert.ok(b.update(7800,.5));assert.equal(sources,6);assert.ok(values.every(Number.isFinite));
});
test('aggressive sequential gearbox has a sharp upshift, short torque cut and downshift RPM blip',()=>{
 const d=createDrivetrain();let up=0,drop=0,down=0,blip=0;
 for(let i=0;i<600;i++){const before=d.rpm,s=stepDrivetrain(d,{speed:24*i/599,throttle:1});if(s===1){up++;drop=Math.max(drop,before-d.rpm);assert.ok(d.cut>0&&d.cut<=.075);}}
 for(let i=599;i>=0;i--){const before=d.rpm,s=stepDrivetrain(d,{speed:24*i/599,throttle:0});if(s===-1){down++;blip=Math.max(blip,d.rpm-before);assert.ok(d.cut>0&&d.cut<=.065);}}
 assert.equal(up,5);assert.equal(down,5);assert.ok(drop>1000&&blip>600);
});
