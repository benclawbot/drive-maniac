import {LIVERY_PRESETS,garagePresetConfig,normalizeGarageConfig,drawLiverySwatch,liveryArtworkURL} from './garage-livery.js';

// A compact studio; changes persist only after applying. Preview edits are
// not applied to an already running race, replay, or championship round.
export function mountGarage({document:doc,models,getConfig,onApply,onPreview,canEdit=()=>true}){
 const $=id=>doc.getElementById(id),panel=$('garagePanel'),button=$('garageOpen');
 let draft=getConfig(),generation=0,pending=false,angle=35,previewTimer=null,running=false,queued=null;
 const cards=$('garagePresets');
 const options=models.map(m=>new Option(m.name,m.id));$('garageModel').replaceChildren(...options);
 const original={id:'original',name:'Original',description:'Factory paint'};
 const designs=[original,...LIVERY_PRESETS.filter(p=>p.id!=='original')];
 for(const p of designs){
  const el=doc.createElement('button');el.type='button';el.className='garage-card';el.dataset.preset=p.id;
  el.title=p.description||p.name;const c=doc.createElement(p.file?'img':'canvas');c.width=180;c.height=84;c.setAttribute('aria-hidden','true');
  if(p.file){c.src=liveryArtworkURL(p.id,true);c.alt='';c.loading='lazy';}else drawLiverySwatch(c,garagePresetConfig(p.id,{...getConfig()}));
  const label=doc.createElement('strong');label.textContent=p.name;el.append(c,label);
  el.onclick=()=>{draft=normalizeGarageConfig({...garagePresetConfig(p.id,draft),model:draft.model});refresh();void preview();};
  cards.append(el);
 }
 function refresh(){
  const locked=models.find(m=>m.id===draft.model)?.lockedLivery===true;
  $('garageModel').value=draft.model;
  for(const k of ['base','accent','secondary'])$('garage'+k[0].toUpperCase()+k.slice(1)).value=draft[k];
  $('garageNumber').value=draft.raceNumber??'';
  for(const k of ['garageBase','garageAccent','garageSecondary','garageNumber'])$(k).disabled=locked;
  for(const el of cards.children){el.disabled=locked&&el.dataset.preset!=='original';el.setAttribute('aria-pressed',String(draft.preset===el.dataset.preset));if(el.dataset.preset==='original'){drawLiverySwatch(el.querySelector('canvas'),garagePresetConfig('original',{model:draft.model}));}}
  $('garageAuthoredNotice').hidden=!locked;
  $('garageAngle').value=String(angle);
  $('garageApply').disabled=pending||!canEdit();
 }
 function schedule(){if(previewTimer!==null||running||!queued||panel.hidden)return;previewTimer=setTimeout(()=>{previewTimer=null;void runPreview();},90);}
 function preview(){
  const g=++generation;pending=true;refresh();$('garageStatus').textContent='Preparing car preview…';
  queued={g,config:{...draft},angle};schedule();
 }
 async function runPreview(){
  if(running||!queued||panel.hidden)return;const job=queued;queued=null;running=true;
  const current=()=>job.g===generation&&!panel.hidden,stat=$('garageStatus');
  try{const result=await onPreview(job.config,job.angle,job.g,current);if(!current())return;
   stat.textContent=result?.label||'Live model preview';$('garageApply').disabled=!canEdit()||result?.available===false;
  }catch(e){if(current()){stat.textContent='Could not load this model. Try another car.';$('garageApply').disabled=true;}}
  finally{running=false;if(current())pending=false;schedule();}
 }
 function modalInert(open){for(const sibling of panel.parentElement.children){if(sibling!==panel)sibling.inert=open;}}
 function close(){generation++;queued=null;clearTimeout(previewTimer);previewTimer=null;pending=false;panel.hidden=true;modalInert(false);button.setAttribute('aria-expanded','false');button.focus({preventScroll:true});}
 function open(){if(!canEdit())return;draft=getConfig();angle=35;panel.hidden=false;modalInert(true);button.setAttribute('aria-expanded','true');refresh();$('garageClose').focus({preventScroll:true});void preview();}
 button.onclick=open;$('garageClose').onclick=close;
 $('garageModel').onchange=e=>{const prev=models.find(m=>m.id===draft.model);const next=e.target.value;draft=prev?.lockedLivery&&next!=='supra'?garagePresetConfig('original',{model:next,raceNumber:7}):normalizeGarageConfig({...draft,model:next});refresh();void preview();};
 for(const k of ['base','accent','secondary']){
  const el=$('garage'+k[0].toUpperCase()+k.slice(1));
  el.oninput=()=>{draft=normalizeGarageConfig({...draft,[k]:el.value,preset:draft.preset==='original'?'retro':draft.preset});refresh();void preview();};
 }
 $('garageNumber').onchange=e=>{draft=normalizeGarageConfig({...draft,raceNumber:e.target.value===''?null:Number(e.target.value)});refresh();void preview();};
 $('garageAngle').oninput=e=>{angle=Number(e.target.value);void preview();};
 $('garageApply').onclick=async()=>{
  if(pending||!canEdit())return;
  $('garageApply').disabled=true;$('garageStatus').textContent='Applying your car…';
  try{await onApply(draft);close();}catch(e){$('garageStatus').textContent='Unable to apply car. Try again.';$('garageApply').disabled=false;}
 };
 $('garageReset').onclick=()=>{draft=garagePresetConfig('original',{model:'gt3',raceNumber:7});refresh();void preview();};
 return {open,close,get visible(){return !panel.hidden},refreshLabel(){const chosen=models.find(m=>m.id===getConfig().model)||models[0];$('garageSelection').textContent=chosen.name;$('garageThumb').src='./assets/runtime/garage/'+chosen.id+'-thumb.jpg';$('garageLiveryBadge').textContent=designs.find(p=>p.id===getConfig().preset)?.name||'Original paint';button.disabled=!canEdit();}};
}
