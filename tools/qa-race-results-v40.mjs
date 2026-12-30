// Generate disposable, local-only responsive result-panel QA pages.
// Usage: node tools/qa-race-results-v40.mjs /path/to/preview/dist
// The production CSS, result markup and renderer are reused verbatim.
import fs from 'node:fs';
import path from 'node:path';
import {createRace,stepRace} from '../src/race-engine.js';
import {getCircuit,makeCircuitRoute} from '../src/circuit-catalog.js';
import {raceResultModel} from '../src/race-results.js';
const out=process.argv[2];if(!out||!fs.existsSync(out))throw Error('Supply a separate preview dist directory');
const html=fs.readFileSync(path.join(out,'index.html'),'utf8'),style=html.match(/<style>[\s\S]*?<\/style>/)[0],a=html.indexOf('<div class="screen" id="result"'),end=html.indexOf('</section>\n</div>',a)+('</section>\n</div>').length;
const markup=html.slice(a,end).replace('id="result" hidden','id="result"');
const cases=[{n:5,w:390,h:780,title:'Phone portrait · 5 drivers'},{n:10,w:320,h:568,title:'Compact phone · 10 drivers'},{n:5,w:620,h:360,title:'Phone landscape · 5 drivers'}];
for(let i=0;i<cases.length;i++){
 const c=cases[i],t=makeCircuitRoute(getCircuit('autumn')),race=createRace(t,{count:c.n});for(let j=0;j<48000&&!race.cars[race.playerIndex].finished;j++)stepRace(race,{},1/60,{autopilot:true});
 if(!race.cars[race.playerIndex].finished)throw Error('QA race did not finish');
 const model=raceResultModel(race,{courseName:'Maple Ridge',weather:'sun',difficulty:'hard'});
 fs.writeFileSync(path.join(out,'results-qa-'+i+'.html'),`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${style}</head><body data-handheld="true">${markup}<script type="module">
 import {renderRaceResults} from './race-results.js';
 renderRaceResults(document,${JSON.stringify(model)});
 const rec=document.getElementById('record');rec.textContent='New personal best';rec.classList.add('new-best');
 const button=document.createElement('button');button.className='replay-entry';button.textContent='Watch replay';document.querySelector('.result-actions').append(button);
 </script></body></html>`);
}
fs.writeFileSync(path.join(out,'results-qa.html'),`<!DOCTYPE html><meta name="viewport" content="width=device-width"><title>Drive Maniac V40 · Results layout QA</title><style>html{color-scheme:dark;background:#172833;color:#fff;font:14px system-ui}body{margin:12px}h1{font-size:19px;margin:0 0 10px}.grid{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}figure{margin:0}figcaption{margin:0 0 8px;font-weight:750}iframe{display:block;border:1px solid #496473;border-radius:8px;max-width:100%}</style><h1>V40 result panel · actual simulated races, responsive QA</h1><div class="grid">${cases.map((c,i)=>`<figure><figcaption>${c.title}</figcaption><iframe title="${c.title}" src="results-qa-${i}.html" width="${c.w}" height="${c.h}"></iframe></figure>`).join('')}</div>`);
