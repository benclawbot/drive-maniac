// A route editor backed by the same centripetal spline, arc-length samples and
// theme catalog as the race renderer. Custom layouts are local to this browser.
import {CIRCUITS,makeCircuitRoute} from './circuit-catalog.js';
const KEY='drive-maniac-custom-circuits-v1';
const MAX_POINTS=32, WORLD=135;
export const CUSTOM_ROAD_LEVELS=Object.freeze([.8,8,16]);
const WEATHER=Object.freeze({sun:'Sunny',rain:'Rain & puddles',snow:'Snowfall',night:'Night race'});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f;
const themeFor=id=>CIRCUITS.find(c=>c.id===id)||CIRCUITS.find(c=>c.id==='island')||CIRCUITS[1];
const copy=v=>JSON.parse(JSON.stringify(v));
export const isCustomCircuitId=id=>typeof id==='string'&&/^custom-[a-z0-9-]{4,60}$/.test(id);
function sanitize(record){
 if(!record||!isCustomCircuitId(record.id)||!Array.isArray(record.points)||record.points.length>MAX_POINTS)return null;
 if(record.points.some(p=>!Array.isArray(p)||p.length<2||!p.slice(0,2).every(Number.isFinite)||Math.abs(p[0])>WORLD||Math.abs(p[1])>WORLD))return null;
 const base=themeFor(record.theme);
 const name=String(record.name||'Custom circuit').trim().slice(0,48)||'Custom circuit';
 return {id:record.id,name,theme:base.id,biome:base.biome==='cascade'?'island':base.biome,weather:Object.hasOwn(WEATHER,record.weather)?record.weather:base.weather,width:clamp(finite(record.width,10),8.5,12),surface:record.gravel||record.surface==='gravel'?'gravel':record.surface==='mixed'?'mixed':'asphalt',gravel:!!record.gravel||record.surface==='gravel',stuntCount:clamp(Math.round(finite(record.stuntCount??2,2)),0,5),stuntLevel:clamp(Math.round(finite(record.stuntLevel??2,2)),1,3),seed:Math.max(1,Math.floor(finite(record.seed,base.seed||325)))%1000000,points:record.points.map(([x,z,y])=>[x,z,clamp(finite(y,.8),0,32)]),description:'Custom · '+base.name+' environment'};
}
function storeRecords(storage){
 try{const records=JSON.parse(storage?.getItem(KEY)||'[]');return Array.isArray(records)?records:[];}catch{return [];}
}
const routeCache=new Map();
export function validateCustomCircuit(raw){
 if(!raw||!Array.isArray(raw.points))return {ok:false,error:'Add control points to form a circuit.'};
 if(raw.points.length>MAX_POINTS)return {ok:false,error:'Keep the circuit under 32 control points.'};
 const spec=sanitize({...raw,id:isCustomCircuitId(raw.id)?raw.id:'custom-preview'});
 if(!spec)return {ok:false,error:'Keep all control points inside the map.'};
 // Saved drafts are intentionally independent of race validation. Three
 // meaningful noncoincident positions and a finite closed loop are enough.
 if(spec.points.length<3)return {ok:false,spec,error:'Draft · add at least three control points to race.'};
 const unique=new Set(spec.points.map(p=>p.slice(0,2).map(x=>Math.round(x*20)).join(',')));
 if(unique.size<3)return {ok:false,spec,error:'Draft · move overlapping control points apart.'};
 const key=JSON.stringify(spec);if(routeCache.has(key))return routeCache.get(key);
 const cache=value=>{routeCache.set(key,value);if(routeCache.size>48)routeCache.delete(routeCache.keys().next().value);return value;};
 let route;
 try{route=makeCircuitRoute(spec);}catch{return cache({ok:false,spec,error:'Draft · the points need a distinct closed driving loop.'});}
 if(!route||route.samples.some(p=>!Number.isFinite(p.x+p.y+p.z+p.nx+p.nz)))return cache({ok:false,spec,error:'Draft · separate coincident sections to form a driving loop.'});
 if(route.length<70)return cache({ok:false,spec,route,error:'Draft · extend the loop to at least 70 m for the starting grid.'});
 if(route.bridgeComplete===false)return cache({ok:false,spec,route,error:'Draft · crossings are too densely tangled for safe bridge clearance. The track can still be saved and edited.'});
 const n=route.n,spacing=route.length/n,half=spec.width/2,look=Math.max(1,Math.round(2/spacing));let minRadius=Infinity,maxGrade=0;
 for(let i=0;i<n;i++){
  const a=route.samples[(i+n-look)%n],p=route.samples[i],b=route.samples[(i+look)%n];
  const dx=p.x-a.x,dz=p.z-a.z,ex=b.x-p.x,ez=b.z-p.z,area=Math.abs(dx*ez-dz*ex);
  const r=area<1e-8?Infinity:Math.hypot(dx,dz)*Math.hypot(ex,ez)*Math.hypot(b.x-a.x,b.z-a.z)/(2*area);
  minRadius=Math.min(minRadius,r);maxGrade=Math.max(maxGrade,Math.abs(b.y-a.y)/Math.max(.01,Math.hypot(b.x-a.x,b.z-a.z)));
 }
 const warnings=[];
 if(minRadius<half+2.3)warnings.push('Tight drift bends');
 if(maxGrade>.24)warnings.push('Steep sections');
 if(route.crossings?.length)warnings.push(route.crossings.length+' automatic flyover'+(route.crossings.length===1?'':'s'));
 return cache({ok:true,route,spec,minRadius,maxGrade,warnings});
}
export function listCustomCircuits(storage=globalThis.localStorage){
 const seen=new Set();return storeRecords(storage).map(sanitize).filter(s=>s&&!seen.has(s.id)&&seen.add(s.id));
}
export function readCustomDraft(id,storage=globalThis.localStorage){return listCustomCircuits(storage).find(s=>s.id===id)||null;}
export function readCustomCircuit(id,storage=globalThis.localStorage){
 const spec=readCustomDraft(id,storage);if(!spec)return null;
 const v=validateCustomCircuit(spec);return v.ok?v.spec:null;
}
export function listPlayableCustomCircuits(storage=globalThis.localStorage){
 return listCustomCircuits(storage).filter(spec=>validateCustomCircuit(spec).ok);
}
export function saveCustomCircuit(raw,storage=globalThis.localStorage){
 const spec=sanitize(raw);if(!spec)return {ok:false,error:'Invalid track data; keep handles within the map.'};
 const validated=validateCustomCircuit(spec),records=listCustomCircuits(storage),i=records.findIndex(c=>c.id===spec.id);
 if(i<0)records.unshift(spec);else records[i]=spec;
 try{storage.setItem(KEY,JSON.stringify(records));}catch{return {ok:false,error:'Unable to save locally. Check browser storage or free space.'};}
 return {...validated,ok:true,playable:validated.ok,spec,notice:validated.ok?'Saved: '+spec.name:'Draft saved: '+spec.name};
}
export function deleteCustomCircuit(id,storage=globalThis.localStorage){
 try{const records=listCustomCircuits(storage);storage.setItem(KEY,JSON.stringify(records.filter(r=>r.id!==id)));return true;}catch{return false;}
}
const newId=()=> 'custom-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
export const TRACK_SHARE_LIMIT=64*1024;
export function serializeCustomTrack(raw){
 const spec=sanitize(raw);if(!spec)return null;
 const {name,theme,weather,width,surface,stuntCount,stuntLevel,seed,points}=spec;
 return JSON.stringify({format:'drive-maniac-track',version:1,track:{name,theme,weather,width,surface,stuntCount,stuntLevel,seed,points}},null,2)+'\n';
}
export function importCustomTrack(text,storage=globalThis.localStorage){
 if(typeof text!=='string'||text.length>TRACK_SHARE_LIMIT)return {ok:false,error:'Track file is too large.'};
 let data;try{data=JSON.parse(text);}catch{return {ok:false,error:'Invalid track JSON.'};}
 if(!data||data.format!=='drive-maniac-track'||data.version!==1||!data.track||typeof data.track!=='object')return {ok:false,error:'This is not a supported Drive Maniac track file.'};
 const t=data.track;
 if(typeof t.name!=='string'||!CIRCUITS.some(c=>c.id===t.theme)||!Object.hasOwn(WEATHER,t.weather)||!['asphalt','gravel','mixed'].includes(t.surface)||!Array.isArray(t.points)||!t.points.every(p=>Array.isArray(p)&&p.length>=2&&p.length<=3&&p.every(Number.isFinite)))return {ok:false,error:'Track file has invalid values.'};
 const spec=sanitize({id:newId(),name:t.name,theme:t.theme,weather:t.weather,width:t.width,surface:t.surface,stuntCount:t.stuntCount,stuntLevel:t.stuntLevel,seed:t.seed,points:t.points});
 if(!spec)return {ok:false,error:'Invalid track layout.'};
 // Always allocate a fresh id; imports cannot overwrite an existing track.
 return saveCustomCircuit(spec,storage);
}
function saveTrackFile(doc,spec){
 const data=serializeCustomTrack(spec);if(!data)return false;
 const name=spec.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'circuit';
 const url=URL.createObjectURL(new Blob([data],{type:'application/json'})),link=doc.createElement('a');
 link.href=url;link.download=name+'.dmtrack.json';doc.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 return true;
}

export function starterCircuit(theme='island',layout='theme'){
 const t=themeFor(theme),base=t.editorPoints||t.points?t:themeFor('island');
 const oval=[[-88,-25,.8],[-63,-60,.8],[15,-65,.8],[74,-49,.8],[89,1,.8],[61,54,.8],[-8,63,.8],[-69,46,.8]];
 const figure=[[-92,-34,.8],[-45,-59,.8],[12,-59,.8],[65,-44,.8],[91,-7,.8],[68,38,.8],[30,53,.8],[-2,25,.8],[-40,48,.8],[-83,19,.8]];
 return {id:newId(),name:'My '+t.name,theme:t.id,biome:t.biome==='cascade'?'island':t.biome,weather:t.weather,width:t.width||10,surface:t.gravel?'gravel':t.surface==='mixed'?'mixed':'asphalt',gravel:!!t.gravel,stuntCount:2,stuntLevel:2,seed:t.seed||325,points:copy(layout==='oval'?oval:layout==='technical'?figure:(base.editorPoints||base.points))};
}

const EDITOR_CSS=`
.dm-editor[hidden]{display:none!important}
.dm-editor{position:fixed;inset:0;z-index:140;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;background:linear-gradient(148deg,#081522,#112b36 45%,#0a1827);color:#f6fbff;padding:max(16px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));box-sizing:border-box;font-family:system-ui,sans-serif;font-size:14px}
.dm-editor *{box-sizing:border-box}.dm-editor button,.dm-editor input,.dm-editor select{font:inherit}.dm-editor input,.dm-editor select{max-width:100%;min-width:0;color:#edf8ff;background:#172d3a;border:1px solid #3b5868;border-radius:6px;padding:9px;min-height:38px;touch-action:manipulation}
.dm-editor button{border:1px solid #375766;background:#183646;color:#edf8ff;padding:9px 11px;border-radius:6px;min-height:40px;font-weight:700;touch-action:manipulation}.dm-editor button:disabled{opacity:.38;cursor:not-allowed}.dm-editor button[aria-pressed=true]{border-color:#5ff0d4;color:#5ff0d4;background:#214957}
.dm-editor button:focus-visible,.dm-editor input:focus-visible,.dm-editor select:focus-visible,.dm-editor canvas:focus-visible{outline:2px solid #ffcb42;outline-offset:2px}
.dm-editor .dme-header{max-width:1360px;margin:0 auto 14px;display:flex;align-items:start;justify-content:space-between;gap:12px}.dm-editor .dme-tag{font-size:11px;letter-spacing:.17em;font-weight:800;color:#5ff0d4;text-transform:uppercase}.dm-editor h2{font-size:clamp(24px,4vw,40px);letter-spacing:-.04em;margin:3px 0 4px;line-height:1}.dm-editor p{font-size:13px;color:#aec5d0;margin:0;line-height:1.45}
.dm-editor .dme-grid{margin:auto;max-width:1360px;display:grid;grid-template-columns:minmax(300px,1.65fr) minmax(280px,.8fr);gap:14px;align-items:start}
.dm-editor .dme-card{background:#101f2c;border:1px solid #314a58;border-radius:12px;padding:12px;min-width:0}
.dm-editor .dme-toolbar{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:9px}.dm-editor .dme-toolbar button{font-size:12px;min-height:34px}
.dm-editor canvas{width:100%;height:auto;display:block;border:1px solid #385563;border-radius:8px;touch-action:none;cursor:crosshair;aspect-ratio:1.15;background:#243f3b}
.dm-editor .dme-map-info{margin-top:10px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;align-items:center}.dm-editor .dme-status{font-size:13px;line-height:1.4;color:#ffd277;min-height:36px}.dm-editor .dme-status[data-valid=true]{color:#64f0cc}
.dm-editor .dme-form{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}.dm-editor label{display:flex;flex-direction:column;gap:5px;color:#c7dae0;font-size:12px;font-weight:700;min-width:0}.dm-editor label.dme-wide{grid-column:1/-1}.dm-editor label input[type=range]{width:100%;accent-color:#ffcb42;min-height:30px;padding:0;touch-action:pan-x}.dm-editor output{font-variant-numeric:tabular-nums;color:#ffcb42}
.dm-editor .dme-section{font-size:11px;text-transform:uppercase;color:#8db6c7;letter-spacing:.11em;font-weight:800;margin:13px 0 8px}.dm-editor .dme-row{display:flex;gap:7px;flex-wrap:wrap}.dm-editor .dme-row>*{flex:1}.dm-editor .dme-play{background:#ffe254;border-color:#ffe254;color:#071a23;font-weight:900}
.dm-editor .dme-hint{display:block;color:#92acb8;font-size:12px;margin:7px 0}.dm-editor .dme-map-info small{color:#92acb8}.dm-editor .dme-side-name{font-weight:850;font-size:14px;color:#7cebd2}.dm-editor .dme-notice{font-size:12px;min-height:24px;color:#ffcf77}
@media(max-width:780px){.dm-editor .dme-grid{grid-template-columns:1fr}.dm-editor canvas{aspect-ratio:1.15}.dm-editor .dme-header{align-items:center}.dm-editor .dme-card{padding:10px}.dm-editor .dme-toolbar button{min-height:40px;flex:1}.dm-editor .dme-form{gap:8px}}
`;
const PALETTES={cascade:['#1b6270','#52c088','#daae6c'],island:['#195667','#55a75b','#c9aa68'],alpine:['#52717d','#bad7de','#7690a2'],neon:['#1a1e3d','#414e72','#513783'],vineyard:['#465c37','#a5a449','#836e38'],rainforest:['#113f3e','#3e8555','#2e686b'],canyon:['#754532','#c77d42','#c59b67'],docks:['#234858','#53656d','#657d81'],zen:['#464c45','#8a9b65','#c989a0'],autumn:['#493a32','#a7804b','#c94e28']};

export function mountCircuitEditor({container,onPlay,onClose=()=>{},storage=globalThis.localStorage,initialId=null}={}){
 if(!container)throw new Error('Track editor requires a container');
 const doc=container.ownerDocument;container.classList.add('dm-editor');container.hidden=true;
 const style=doc.createElement('style');style.textContent=EDITOR_CSS;container.append(style);
 const host=doc.createElement('div');host.innerHTML=`
 <header class="dme-header"><div><div class="dme-tag">Drive Maniac · Course workshop</div><h2>Design your circuit</h2><p>Shape the racing line, build the scenery, then compete on it.</p></div><button type="button" data-e="close" aria-label="Close track editor">Back to custom tracks</button></header>
 <div class="dme-grid"><section class="dme-card">
 <div class="dme-toolbar"><button data-e="move" type="button" aria-pressed="true">Move points</button><button data-e="add" type="button" aria-pressed="false">Add point</button><button data-e="remove" type="button">Delete point</button><button data-e="undo" type="button">Undo</button><button data-e="draw" type="button">Draw new</button></div>
 <canvas data-e="canvas" width="690" height="600" tabindex="0" role="application" aria-label="Track design map; drag control points or add points by tapping. Arrow keys move the selected point."></canvas>
 <div class="dme-map-info"><span class="dme-status" data-e="status" role="status" aria-live="polite"></span><small data-e="stats">0 points</small></div>
 <p><strong style="color:#56e8ff">Cyan segments</strong> · jumps · pale blue flyovers · <strong>checkered</strong> · start/finish.</p><p>Drag a numbered handle to reshape the loop. Add a point between handles to refine a corner. The checkered marker is your start line; the outline represents the full road width.</p>
 </section><section class="dme-card">
 <div class="dme-section">Garage · your circuits</div>
 <div class="dme-row"><select data-e="saved" aria-label="Saved circuits"><option value="">New circuit</option></select><button type="button" data-e="new">New</button></div>
 <div class="dme-form" style="margin-top:12px">
 <label class="dme-wide">Circuit name<input data-e="name" type="text" maxlength="48" autocomplete="off"></label>
 <label class="dme-wide">Environment tiles<select data-e="theme"></select><small data-e="themeInfo" class="dme-hint"></small></label>
 <label>Road surface<select data-e="surface"><option value="asphalt">Asphalt</option><option value="mixed">Mixed asphalt / dirt</option><option value="gravel">Gravel</option></select></label>
 <label>Weather / time<select data-e="weather"></select></label>
 <label class="dme-wide">Auto stunt ramps<select data-e="ramps"><option value="0">None · no jump ramps</option><option value="1">Up to 1 ramp</option><option value="2">Up to 2 ramps</option><option value="3">Up to 3 ramps</option><option value="4">Up to 4 ramps</option><option value="5">Up to 5 ramps</option></select><small class="dme-hint" data-e="rampInfo">Ramp locations are selected automatically on safe sections of the road.</small></label>
 <label class="dme-wide">Ramp height<select data-e="stuntLevel"><option value="1">Level 1 · gentle hop (~0.7 m)</option><option value="2">Level 2 · race jump (~1.1 m)</option><option value="3">Level 3 · high jump (~1.7 m)</option></select></label>
 <label class="dme-wide">Road width <output data-e="widthValue">10 m</output><input data-e="width" type="range" min="8.5" max="12" step=".5"></label>
 <label class="dme-wide">Selected point road level<select data-e="roadLevel"><option value="">Custom height</option><option value="1">Level 1 · ground (0.8 m)</option><option value="2">Level 2 · elevated (8 m)</option><option value="3">Level 3 · high deck (16 m)</option></select><small class="dme-hint">Select a map point, then assign its deck height. Nearby points make smooth approaches; crossing heights adjust automatically for clearance.</small></label>
 <label class="dme-wide">Selected point elevation <output data-e="heightValue">0 m</output><input data-e="height" type="range" min="0" max="32" step=".1"></label>
 </div>
 <div class="dme-section">Starter layouts</div>
 <div class="dme-row"><select data-e="template" aria-label="Starter layout"><option value="theme">Environment route</option><option value="oval">Sweeping oval</option><option value="technical">Technical loop</option></select><button type="button" data-e="apply">Apply</button></div>
 <span class="dme-hint">Applies a new route but keeps the name, scenery and weather. Undo restores the previous route.</span>
 <div class="dme-row"><button type="button" data-e="save">Save circuit / draft</button><button type="button" class="dme-play" data-e="play">Save &amp; load</button></div>
 <div class="dme-row" style="margin-top:8px"><button type="button" data-e="deleteSaved">Delete saved circuit</button></div>
 <div class="dme-notice" data-e="notice" role="status"></div>
 <p>Saved on this device/browser. The race uses the same cars, scenery materials, weather and handling as the built-in tracks.</p>
 </section></div>`;
 container.append(host);const $=key=>host.querySelector('[data-e="'+key+'"]'),canvas=$('canvas'),ctx=canvas.getContext('2d');
 const option=(el,value,label)=>{const o=doc.createElement('option');o.value=value;o.textContent=label;el.append(o);};
 for(const c of CIRCUITS)option($('theme'),c.id,c.id==='cascade'?'Cascade coastal · generated':c.name);
 for(const [key,label] of Object.entries(WEATHER))option($('weather'),key,label);
 let draft=readCustomDraft(initialId,storage)||starterCircuit('island','oval'),selected=-1,mode='move',history=[],validation=null,drag=null,deleteArmed=false,framePending=false;
 const width=canvas.width,height=canvas.height,scale=Math.min(width,height)/(WORLD*2+18),centerX=width/2,centerY=height/2;
 const px=(x,z)=>[centerX+x*scale,centerY+z*scale];
 const world=(x,y)=>[clamp((x-centerX)/scale,-WORLD,WORLD),clamp((y-centerY)/scale,-WORLD,WORLD)];
 const pointCoordinates=e=>{const rect=canvas.getBoundingClientRect();return [(e.clientX-rect.left)*width/rect.width,(e.clientY-rect.top)*height/rect.height];};
 const stateCopy=()=>({draft:copy(draft),selected,mode});
 function checkpoint(){history.push(stateCopy());if(history.length>40)history.shift();}
 function setMode(value){mode=value;$('move').setAttribute('aria-pressed',String(value==='move'));$('add').setAttribute('aria-pressed',String(value==='add'||value==='draw'));$('draw').setAttribute('aria-pressed',String(value==='draw'));}
 function syncFields(){
  $('name').value=draft.name;$('theme').value=draft.theme;$('surface').value=draft.gravel?'gravel':draft.surface==='mixed'?'mixed':'asphalt';$('weather').value=draft.weather;$('ramps').value=String(draft.stuntCount??2);$('stuntLevel').value=String(draft.stuntLevel??2);$('stuntLevel').disabled=Number(draft.stuntCount??2)===0;$('width').value=draft.width;
  $('widthValue').value=draft.width.toFixed(1).replace('.0','')+' m';$('height').disabled=selected<0;$('roadLevel').disabled=selected<0;$('remove').disabled=selected<0;
  const y=selected>=0?(draft.points[selected]?.[2]??.8):0;$('height').value=y;$('roadLevel').value=selected>=0?(CUSTOM_ROAD_LEVELS.findIndex(h=>Math.abs(h-y)<.01)+1||''):'';$('heightValue').value=y.toFixed(1)+' m'+(selected>=0?' · point '+(selected+1):' · select a point');
  $('themeInfo').textContent=themeFor(draft.theme).description;
  $('undo').disabled=!history.length;$('deleteSaved').disabled=!listCustomCircuits(storage).some(s=>s.id===draft.id);setMode(mode);
 }
 function refreshSaved(){const el=$('saved');while(el.options.length>1)el.remove(1);for(const s of listCustomCircuits(storage))option(el,s.id,s.name);el.value=listCustomCircuits(storage).some(s=>s.id===draft.id)?draft.id:'';}
 function drawMap(preview=false){
  if(!ctx)return;
  const [base,land,accent]=PALETTES[draft.theme]||PALETTES.island;
  ctx.fillStyle=base;ctx.fillRect(0,0,width,height);
  // Subtle region-colored planning grid, not a fake gameplay screenshot.
  ctx.fillStyle=land;ctx.globalAlpha=.18;for(let x=0;x<width;x+=67)for(let y=0;y<height;y+=67)if((x/67+y/67)%2===0)ctx.fillRect(x,y,67,67);ctx.globalAlpha=1;
  ctx.strokeStyle='#fff';ctx.globalAlpha=.12;ctx.lineWidth=1;ctx.beginPath();
  for(let i=-WORLD;i<=WORLD;i+=20){let [x]=px(i,0),[,y]=px(0,i);ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.moveTo(0,y);ctx.lineTo(width,y);}ctx.stroke();ctx.globalAlpha=1;
  const route=preview?null:validation?.route;
  const points=route?.samples.map(p=>[p.x,p.z])||draft.points;
  const valid=validation?.ok;
  if(points.length>1){ctx.beginPath();points.forEach(([x,z],i)=>{const p=px(x,z);i?ctx.lineTo(...p):ctx.moveTo(...p)});if(points.length>2)ctx.closePath();
   ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#09171d';ctx.lineWidth=(draft.width+3.0)*scale;ctx.stroke();
   ctx.strokeStyle=valid?'#f8e8bd':'#f08a69';ctx.lineWidth=(draft.width+1.3)*scale;ctx.stroke();
   ctx.strokeStyle=draft.gravel?'#bb8d62':draft.weather==='snow'?'#90b2c4':draft.weather==='night'?'#35445d':draft.weather==='rain'?'#405e6b':'#465159';ctx.lineWidth=draft.width*scale;ctx.stroke();
   ctx.strokeStyle=accent;ctx.globalAlpha=.7;ctx.lineWidth=1.4;ctx.setLineDash([4,6]);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
  }
  if(route){
   for(const span of route.bridgeSpans||[]){ctx.beginPath();for(let i=span.start;i<=span.end;i++){const p=route.samples[i%route.n],q=px(p.x,p.z);i===span.start?ctx.moveTo(...q):ctx.lineTo(...q);}ctx.strokeStyle='#142b40';ctx.lineWidth=(draft.width+3)*scale;ctx.stroke();ctx.strokeStyle='#b9e9f9';ctx.lineWidth=draft.width*scale;ctx.stroke();ctx.strokeStyle='#415c69';ctx.lineWidth=1.3;ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);}
   for(const stunt of route.stunts||[]){
    ctx.beginPath();for(let i=stunt.start;i<=stunt.end;i++){const s=route.samples[i%route.n];const p=px(s.x,s.z);i===stunt.start?ctx.moveTo(...p):ctx.lineTo(...p);}
    ctx.strokeStyle='#142b40';ctx.lineWidth=6;ctx.stroke();ctx.strokeStyle='#43e3ff';ctx.lineWidth=3;ctx.stroke();
    const lip=route.samples[stunt.lip%route.n],end=route.samples[(stunt.lip+1)%route.n],point=px(lip.x,lip.z);ctx.save();ctx.translate(...point);ctx.rotate(Math.atan2(end.z-lip.z,end.x-lip.x));ctx.fillStyle='#43e3ff';ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(1,-7);ctx.lineTo(1,7);ctx.closePath();ctx.fill();ctx.restore();
   }
   const s=route.samples[130],p=px(s.x,s.z);ctx.save();ctx.translate(...p);ctx.rotate(Math.atan2(s.nz,s.nx));const sq=2.2,w=draft.width*scale;for(let i=0;i<Math.ceil(w/sq);i++)for(let k=0;k<2;k++){ctx.fillStyle=(i+k)%2?'#fff':'#09171d';ctx.fillRect(-w/2+i*sq,k*sq-sq,sq,sq);}ctx.restore();}
  draft.points.forEach(([x,z,y],i)=>{const [a,b]=px(x,z),chosen=i===selected;ctx.beginPath();ctx.arc(a,b,chosen?11:9,0,2*Math.PI);ctx.fillStyle=chosen?'#ffe354':y>=12?'#6055bf':y>=4?'#27658e':'#152a38';ctx.fill();ctx.strokeStyle=chosen?'#fff':y>=12?'#d3caff':y>=4?'#82d3ff':'#9ce0d8';ctx.lineWidth=chosen?2:1.5;ctx.stroke();ctx.fillStyle=chosen?'#102a34':'#fff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i+1),a,b+.5);});
  ctx.fillStyle='#e5f5f5';ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font='12px system-ui';ctx.fillText('LAYOUT PLAN · '+(draft.gravel?'GRAVEL':'ASPHALT'),14,22);
  const bar=20*scale;ctx.fillRect(16,height-28,bar,3);ctx.fillText('20 m',16,height-10);
 }
 function validate(){validation=validateCustomCircuit(draft);drawMap();$('status').textContent=validation.ok?'Ready to race · '+(validation.warnings?.join(' · ')||'closed loop'):validation.error;$('status').dataset.valid=String(validation.ok);$('stats').textContent=(validation.route?Math.round(validation.route.length)+' m · '+(validation.route.stunts?.length??0)+' ramps · ':'')+draft.points.length+' points';const placed=validation.route?.stunts?.length??0;const requested=draft.stuntCount??2;$('rampInfo').textContent=placed<requested&&validation.ok?'Only '+placed+' of '+requested+' requested ramps fit this height on safe road sections. Lower ramp height or extend straight sections for more.':'Actual ramps appear in cyan. Automatic placement avoids sharp bends and flyovers.';$('save').disabled=false;$('play').disabled=!validation.ok;syncFields();}
 function previewMap(){if(framePending)return;framePending=true;const raf=doc.defaultView?.requestAnimationFrame?.bind(doc.defaultView)||((cb)=>setTimeout(cb,16));raf(()=>{framePending=false;if(drag)drawMap(true)});}
 function loadDraft(s){draft=copy(s);history=[];selected=-1;setMode('move');deleteArmed=false;$('notice').textContent='';refreshSaved();validate();}
 function commitSave(play){const result=saveCustomCircuit(draft,storage);$('notice').textContent=result.ok?result.notice:result.error;if(result.ok){draft=result.spec;refreshSaved();syncFields();if(play&&result.playable)onPlay?.(draft.id);}}
 function handleAt(x,y){let best=-1,d=20;for(let i=0;i<draft.points.length;i++){const p=px(...draft.points[i]),dist=Math.hypot(x-p[0],y-p[1]);if(dist<d){d=dist;best=i;}}return best;}
 function nearestSegment(point){let best=0,d=Infinity;for(let i=0;i<draft.points.length;i++){const a=draft.points[i],b=draft.points[(i+1)%draft.points.length],dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((point[0]-a[0])*dx+(point[1]-a[1])*dz)/(dx*dx+dz*dz||1),0,1),dist=Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dz);if(dist<d){best=i;d=dist;}}return best;}
 canvas.addEventListener('pointerdown',e=>{
  if(drag||e.button>0)return;e.preventDefault();e.stopPropagation();canvas.focus({preventScroll:true});
  const xy=pointCoordinates(e),target=handleAt(...xy);if(target>=0&&mode!=='draw'){selected=target;drag={id:e.pointerId,origin:xy,before:stateCopy(),moved:false};canvas.setPointerCapture?.(e.pointerId);syncFields();drawMap();return;}
  if(mode==='add'||mode==='draw'){if(draft.points.length>=MAX_POINTS){$('notice').textContent='Maximum 32 control points.';return;}checkpoint();const p=world(...xy);const last=draft.points.length-1,i=mode==='draw'||last<1?last+1:nearestSegment(p)+1;const a=draft.points[(i-1+draft.points.length)%Math.max(1,draft.points.length)],b=draft.points[i%Math.max(1,draft.points.length)];const y=mode==='draw'||!a||!b?0.8:((a[2]??.8)+(b[2]??.8))/2;draft.points.splice(i,0,[p[0],p[1],y]);selected=i;validate();return;}
  selected=-1;syncFields();drawMap();
 });
 canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();const xy=pointCoordinates(e);if(Math.hypot(xy[0]-drag.origin[0],xy[1]-drag.origin[1])>2)drag.moved=true;if(drag.moved){const p=world(...xy);draft.points[selected][0]=p[0];draft.points[selected][1]=p[1];previewMap();}});
 function endDrag(e,cancel){if(!drag||drag.id!==e.pointerId)return;if(cancel){draft=drag.before.draft;selected=drag.before.selected;}else if(drag.moved){history.push(drag.before);if(history.length>40)history.shift();}drag=null;validate();}
 canvas.addEventListener('pointerup',e=>endDrag(e,false));canvas.addEventListener('pointercancel',e=>endDrag(e,true));
 canvas.addEventListener('lostpointercapture',e=>endDrag(e,false));
 canvas.addEventListener('keydown',e=>{if(selected<0)return;const k=e.key,delta=k==='ArrowLeft'?[-1,0]:k==='ArrowRight'?[1,0]:k==='ArrowUp'?[0,-1]:k==='ArrowDown'?[0,1]:null;if(!delta)return;e.preventDefault();e.stopPropagation();checkpoint();draft.points[selected][0]=clamp(draft.points[selected][0]+delta[0]*(e.shiftKey?5:1),-WORLD,WORLD);draft.points[selected][1]=clamp(draft.points[selected][1]+delta[1]*(e.shiftKey?5:1),-WORLD,WORLD);validate();});
 host.addEventListener('keydown',e=>{if(e.target!==canvas)e.stopPropagation();});
 $('move').onclick=()=>setMode('move');$('add').onclick=()=>setMode('add');$('draw').onclick=()=>{checkpoint();draft.points=[];selected=-1;setMode('draw');validate();$('notice').textContent='Tap around the map in driving order. The loop closes automatically; select Move points when finished.';};
 $('remove').onclick=()=>{if(selected<0)return;checkpoint();draft.points.splice(selected,1);selected=-1;validate();};
 $('undo').onclick=()=>{const state=history.pop();if(!state)return;draft=state.draft;selected=state.selected;setMode(state.mode);validate();};
 $('name').oninput=e=>{draft.name=e.target.value;};
 $('theme').onchange=e=>{checkpoint();const t=themeFor(e.target.value);draft.theme=t.id;draft.biome=t.biome;draft.seed=t.seed||325;validate();};
 $('weather').onchange=e=>{checkpoint();draft.weather=e.target.value;validate();};
 $('ramps').onchange=e=>{checkpoint();draft.stuntCount=Number(e.target.value);validate();};
 $('stuntLevel').onchange=e=>{checkpoint();draft.stuntLevel=Number(e.target.value);validate();};
 $('roadLevel').onchange=e=>{if(selected<0||!e.target.value)return;checkpoint();draft.points[selected][2]=CUSTOM_ROAD_LEVELS[Number(e.target.value)-1];validate();};
 $('surface').onchange=e=>{checkpoint();draft.surface=e.target.value;draft.gravel=e.target.value==='gravel';validate();};
 $('width').onchange=e=>{checkpoint();draft.width=Number(e.target.value);validate();};
 $('width').oninput=e=>{$('widthValue').value=Number(e.target.value).toFixed(1)+' m';};
 $('height').onchange=e=>{if(selected<0)return;checkpoint();draft.points[selected][2]=Number(e.target.value);validate();};
 $('height').oninput=e=>{$('heightValue').value=Number(e.target.value).toFixed(1)+' m · point '+(selected+1);};
 $('apply').onclick=()=>{checkpoint();draft.points=starterCircuit(draft.theme,$('template').value).points;selected=-1;setMode('move');validate();};
 $('new').onclick=()=>loadDraft(starterCircuit(draft.theme,'oval'));
 $('saved').onchange=e=>{const s=readCustomDraft(e.target.value,storage);if(s)loadDraft(s);else loadDraft(starterCircuit(draft.theme,'oval'));};
 $('deleteSaved').onclick=()=>{if(!deleteArmed){deleteArmed=true;$('notice').textContent='Tap Delete saved circuit again to confirm.';return;}deleteArmed=false;if(deleteCustomCircuit(draft.id,storage)){loadDraft(starterCircuit(draft.theme,'oval'));$('notice').textContent='Circuit deleted.';}else $('notice').textContent='Unable to delete this saved circuit.';};
 $('save').onclick=()=>commitSave(false);$('play').onclick=()=>commitSave(true);
 function show(id){if(id===null)loadDraft(starterCircuit(draft.theme,'oval'));else if(id){const s=readCustomDraft(id,storage);if(s)loadDraft(s);}container.hidden=false;refreshSaved();validate();$('close').focus({preventScroll:true});}
 function hide(){container.hidden=true;deleteArmed=false;}
 $('close').onclick=()=>{hide();onClose();};
 container.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hide();onClose();}});
 refreshSaved();validate();
 return {show,hide,refresh:refreshSaved,destroy(){style.remove();host.remove();container.hidden=true;},get draft(){return copy(draft)},get validation(){return validation}};
}

// The library surfaces all saved records, including in-progress drafts.
// Preview and launch are derived from exactly the same validation/runtime
// route; deleting one record never removes or mutates any other record.
export function mountCustomTrackLibrary({container,onEdit,onPlay,onClose=()=>{},onChange=()=>{},storage=globalThis.localStorage}={}){
 const doc=container.ownerDocument;let armed=null;
 container.classList.add('custom-track-library');
 const node=(tag,text,cls)=>{const el=doc.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
 const button=(text,fn,cls)=>{const b=node('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;};
 const hide=()=>{container.hidden=true;armed=null;};
 const close=()=>{hide();onClose();};
 const preview=(spec,route)=>{
  const canvas=node('canvas');canvas.width=200;canvas.height=140;canvas.setAttribute('aria-label',spec.name+' layout');const ctx=canvas.getContext('2d');if(!ctx)return canvas;
  const points=route?.samples||spec.points.map(([x,z])=>({x,z}));ctx.fillStyle='#0d2536';ctx.fillRect(0,0,200,140);
  if(points.length<2)return canvas;
  const x0=Math.min(...points.map(p=>p.x)),x1=Math.max(...points.map(p=>p.x)),z0=Math.min(...points.map(p=>p.z)),z1=Math.max(...points.map(p=>p.z)),scale=Math.min(166/Math.max(1,x1-x0),106/Math.max(1,z1-z0));
  const pos=p=>[100+(p.x-(x0+x1)/2)*scale,70+(p.z-(z0+z1)/2)*scale];
  const stroke=(pts,w,color,loop=false)=>{ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...pos(p)):ctx.moveTo(...pos(p)));if(loop)ctx.closePath();ctx.lineWidth=w;ctx.strokeStyle=color;ctx.lineJoin=ctx.lineCap='round';ctx.stroke();};
  stroke(points,8,'#050f1a',points.length>2);stroke(points,5,route?'#bce9df':'#e6ac62',points.length>2);
  for(const span of route?.bridgeSpans||[]){const pts=[];for(let i=span.start;i<=span.end;i++)pts.push(route.samples[i%route.n]);stroke(pts,8,'#050f1a');stroke(pts,5,'#d8f4ff');}
  for(const stunt of route?.stunts||[]){stroke(route.samples.slice(stunt.start,stunt.end+1),2,'#43e3ff');}
  if(route){const xy=pos(route.samples[130]);ctx.fillStyle='#ff5449';ctx.beginPath();ctx.arc(...xy,3.5,0,Math.PI*2);ctx.fill();}
  return canvas;
 };
 function refresh(focusId=null){
  const records=listCustomCircuits(storage);container.replaceChildren();
  const head=node('header',null,'ctl-head'),title=node('div');title.append(node('div','DRIVE MANIAC · TRACK WORKSHOP','ctl-kicker'),node('h2','Custom tracks'),node('p',records.length+' saved · '+records.filter(s=>validateCustomCircuit(s).ok).length+' race-ready'));
  const buttons=node('div',null,'ctl-actions');const back=button('Main Menu',close);back.dataset.libraryBack='true';
  const importInput=node('input');importInput.type='file';importInput.accept='.json,application/json';importInput.hidden=true;
  const notice=node('p',null,'ctl-note');notice.setAttribute('role','status');notice.hidden=true;
  importInput.addEventListener('change',async()=>{const file=importInput.files?.[0];importInput.value='';if(!file)return;let result;
   try{result=file.size>TRACK_SHARE_LIMIT?{ok:false,error:'Track file is too large.'}:importCustomTrack(await file.text(),storage);}catch{result={ok:false,error:'Unable to read track file.'};}
   if(result.ok){onChange(result.spec.id);refresh();return;}notice.textContent=result.error;notice.hidden=false;});
  buttons.append(button('New track',()=>{hide();onEdit?.(null);},'ctl-primary'),button('Import track',()=>importInput.click()),back,importInput);head.append(title,buttons);container.append(head,notice);
  const list=node('div',null,'ctl-grid');container.append(list);
  if(!records.length){const empty=node('section',null,'ctl-empty');empty.append(node('h3','Your tracks will appear here'),node('p','Create a circuit, save it at any stage, then edit or race it.'));empty.append(button('Create a track',()=>{hide();onEdit?.(null);},'ctl-primary'));list.append(empty);}
  for(const spec of records){
   const v=validateCustomCircuit(spec),card=node('article',null,'ctl-card');card.dataset.trackId=spec.id;card.append(preview(spec,v.route));
   const info=node('div',null,'ctl-info');info.append(node('h3',spec.name),node('span',v.ok?'RACE READY':'DRAFT',v.ok?'ctl-ready':'ctl-draft'),node('p',themeFor(spec.theme).name+' · '+WEATHER[spec.weather]+' · '+spec.points.length+' points'+(v.route?' · '+Math.round(v.route.length)+' m · '+(v.route.stunts?.length??0)+' ramps':'')));
   if(!v.ok)info.append(node('p',v.error.replace(/^Draft · /,''),'ctl-note'));
   const actions=node('div',null,'ctl-card-actions'),play=button('Race',()=>{hide();onPlay?.(spec.id);},'ctl-primary');play.disabled=!v.ok;
   const edit=button('Edit',()=>{hide();onEdit?.(spec.id);});edit.dataset.editId=spec.id;
   const remove=button(armed===spec.id?'Confirm delete':'Delete',()=>{if(armed!==spec.id){armed=spec.id;refresh(spec.id);return;}armed=null;if(deleteCustomCircuit(spec.id,storage)){onChange(spec.id);refresh();}else{remove.textContent='Storage error';}},armed===spec.id?'ctl-danger':'');
   remove.dataset.deleteId=spec.id;actions.append(play,edit,button('Export',()=>saveTrackFile(doc,spec)),remove);info.append(actions);card.append(info);list.append(card);
  }
  if(focusId){Array.from(container.querySelectorAll('[data-delete-id]')).find(b=>b.dataset.deleteId===focusId)?.focus({preventScroll:true});}
 }
 function show(){armed=null;container.hidden=false;refresh();container.querySelector('button')?.focus({preventScroll:true});}
 container.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
 return {show,hide,refresh};
}
