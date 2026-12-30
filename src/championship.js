// A complete offline championship: fixed five-lap stages and a validated,
// single-use stage result. Fleet/track selection in free race is unchanged.
import {CIRCUITS} from './circuit-catalog.js';
import {driverIdentity} from './rival-personality.js';
const KEY='drive-maniac-championship-v1';
export const CHAMPIONSHIP_POINTS=Object.freeze([25,18,15,12,10,8,6,4,2,1]);
const ids=new Set(CIRCUITS.map(c=>c.id));
const trackFor=id=>CIRCUITS.find(c=>c.id===id);
const cup=(id,name,desc,tracks,unlock=0)=>Object.freeze({id,name,desc,tracks:Object.freeze(tracks),unlock});
export const CHAMPIONSHIP_CUPS=Object.freeze([
 cup('coastal','Coastal Cup','Sunlit coastlines and harbour sprints.',['cascade','island','docks']),
 cup('terrain','Wild Terrain Cup','Farm roads, canyon gravel and autumn forests.',['vineyard','canyon','autumn']),
 cup('midnight','Night & Rain Cup','City lights, rain-soaked racing and Sakura gardens.',['neon','rainforest','zen']),
 cup('masters','Stunt Masters','A harder mix of alpine snow, gravel and coastal jumps.',['alpine','canyon','cascade','zen'],1),
 cup('world','World Championship','The ultimate ten-round tour. Every circuit, every environment.',['cascade','alpine','neon','vineyard','rainforest','canyon','docks','zen','autumn','island'],2)
]);
const cupFor=id=>CHAMPIONSHIP_CUPS.find(c=>c.id===id);
const levels=['easy','normal','hard','expert'];
const sessionPattern=/^cup-[a-z0-9-]{5,80}$/;
const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const copy=v=>JSON.parse(JSON.stringify(v));
const empty=()=>({active:null,archive:[],latest:null});
const trophyFor=rank=>rank===1?'Gold':rank===2?'Silver':rank===3?'Bronze':'Finisher';

function validateRound(input,session,round){
 const c=cupFor(session.cupId),id=c.tracks[round],n=session.racerCount;
 if(!input||input.trackId!==id||input.round!==round||!Array.isArray(input.finishes)||input.finishes.length!==n)return null;
 const seen=new Set(),positions=new Set(),finishes=[];
 for(const f of input.finishes){
  if(!f||!integer(f.id,0,n-1)||!integer(f.rank,1,n)||seen.has(f.id)||positions.has(f.rank))return null;
  const time=f.time==null?null:Number(f.time);if(time!==null&&(!Number.isFinite(time)||time<=0))return null;
  if(f.id===0&&time===null)return null;
  seen.add(f.id);positions.add(f.rank);finishes.push({id:f.id,rank:f.rank,time,points:CHAMPIONSHIP_POINTS[f.rank-1]});
 }
 finishes.sort((a,b)=>a.rank-b.rank);
 const player=finishes.find(f=>f.id===0);
 return {round,trackId:id,finishes,playerRank:player.rank,playerTime:player.time};
}
function validateSession(s,completed){
 if(!s||!sessionPattern.test(s.id)||!cupFor(s.cupId)||!levels.includes(s.difficulty)||!integer(s.racerCount,3,10)||!Array.isArray(s.results))return null;
 const cup=cupFor(s.cupId);if(completed?s.results.length!==cup.tracks.length:s.results.length>=cup.tracks.length)return null;
 const session={id:s.id,cupId:s.cupId,difficulty:s.difficulty,racerCount:s.racerCount,results:[],createdAt:Number.isFinite(s.createdAt)?s.createdAt:0};
 for(let i=0;i<s.results.length;i++){const result=validateRound(s.results[i],session,i);if(!result)return null;session.results.push(result);}
 return session;
}
export function readChampionship(storage=globalThis.localStorage){
 try{
  const raw=JSON.parse(storage?.getItem(KEY)||'null');if(!raw)return empty();
  const archive=Array.isArray(raw.archive)?raw.archive.map(s=>validateSession(s,true)).filter(Boolean).slice(0,40):[];
  return {active:validateSession(raw.active,false),archive,latest:validateSession(raw.latest,true)};
 }catch{return empty();}
}
function writeState(state,storage){
 try{storage.setItem(KEY,JSON.stringify(state));return true;}catch{return false;}
}
export function championshipStandings(session){
 if(!session)return [];
 const drivers=Array.from({length:session.racerCount},(_,id)=>({id,name:id===0?'You · Scarlet GT3':driverIdentity(id,0).name,points:0,wins:0,positions:Array(10).fill(0),ranks:[],lastRank:null}));
 for(const r of session.results){for(const f of r.finishes){const d=drivers[f.id];d.points+=CHAMPIONSHIP_POINTS[f.rank-1];d.positions[f.rank-1]++;d.ranks.push(f.rank);d.lastRank=f.rank;d.wins=d.positions[0];}}
 drivers.sort((a,b)=>{
  let d=b.points-a.points;if(d)return d;
  for(let i=0;i<10;i++){d=b.positions[i]-a.positions[i];if(d)return d;}
  return (a.lastRank??Infinity)-(b.lastRank??Infinity)||a.id-b.id;
 });
 return drivers.map((d,i)=>({...d,rank:i+1}));
}
export function championshipAwards(state){
 const podiumCups=new Set(),records={};
 for(const s of state.archive){
  const player=championshipStandings(s).find(d=>d.id===0);
  if(!player)continue;if(player.rank<=3)podiumCups.add(s.cupId);
  const old=records[s.cupId];if(!old||player.rank<old.rank||player.rank===old.rank&&player.points>old.points)records[s.cupId]={rank:player.rank,points:player.points,wins:player.wins,trophy:trophyFor(player.rank),difficulty:s.difficulty};
 }
 return {podiumCups:[...podiumCups],records,unlocked:CHAMPIONSHIP_CUPS.filter(c=>c.unlock<=podiumCups.size).map(c=>c.id),
   achievements:[...(state.archive.length?['First trophy']:[]),...(state.archive.some(s=>championshipStandings(s).find(d=>d.id===0)?.wins>0)?['Race winner']:[]),...(state.archive.some(s=>championshipStandings(s).find(d=>d.id===0)?.wins===s.results.length)?['Clean sweep']:[]),...(state.archive.some(s=>s.difficulty==='expert'&&championshipStandings(s).find(d=>d.id===0)?.rank===1)?['Expert champion']:[]),...(records.world?.rank===1?['World champion']:[])]};
}
const nextStage=session=>{
 const r=session.results.length,c=cupFor(session.cupId),trackId=c.tracks[r];
 return trackId?{sessionId:session.id,round:r,trackId,cupId:c.id,cupName:c.name,totalRounds:c.tracks.length,difficulty:session.difficulty,racerCount:session.racerCount,weather:trackFor(trackId).weather,laps:5}:null;
};
const newId=()=> 'cup-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
export function startChampionship({cupId,difficulty='normal',racerCount=5,replace=false},storage=globalThis.localStorage){
 const state=readChampionship(storage),c=cupFor(cupId);
 if(!c)return {ok:false,error:'Unknown championship.'};
 if(!championshipAwards(state).unlocked.includes(cupId))return {ok:false,error:'Finish on the podium in prerequisite cups to unlock this challenge.'};
 if(!levels.includes(difficulty)||!integer(racerCount,3,10))return {ok:false,error:'Choose a difficulty and between three and ten racers.'};
 if(state.active&&!replace)return {ok:false,error:'There is an active championship. Continue it or explicitly replace it.'};
 state.active={id:newId(),cupId,difficulty,racerCount,results:[],createdAt:Date.now()};
 if(!writeState(state,storage))return {ok:false,error:'Browser storage is unavailable. Progress cannot be saved.'};
 return {ok:true,session:copy(state.active),stage:nextStage(state.active)};
}
export const resumeChampionship=(storage=globalThis.localStorage)=>{const s=readChampionship(storage).active;return s?nextStage(s):null;};
export function abandonChampionship(id,storage=globalThis.localStorage){
 const state=readChampionship(storage);if(!state.active||state.active.id!==id)return false;state.active=null;return writeState(state,storage);
}
export function readChampionshipStage({sessionId,round,trackId}={},storage=globalThis.localStorage){
 const s=readChampionship(storage).active;if(!s)return null;const stage=nextStage(s);
 if(!stage||sessionId!==stage.sessionId||round==null||String(round)!==String(stage.round)||trackId!==stage.trackId)return null;
 return stage;
}
function quality(s){const p=championshipStandings(s).find(d=>d.id===0);return [p.rank,-p.points,-p.wins,s.results.reduce((n,r)=>n+r.playerTime,0)];}
function better(a,b){const x=quality(a),y=quality(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]<y[i];return false;}
export function submitChampionshipResult(stage,race,weather,storage=globalThis.localStorage){
 const state=readChampionship(storage),s=state.active,current=s&&nextStage(s);
 if(!current||!stage||stage.sessionId!==current.sessionId||stage.round!==current.round||stage.trackId!==current.trackId)return {ok:false,error:'This round is not the current unscored championship stage.'};
 if(!race||race.track?.id!==current.trackId||race.playerIndex!==0||race.lapGoal!==5||race.difficulty!==current.difficulty||race.mixedDifficulty||weather!==current.weather||race.cars?.length!==current.racerCount)return {ok:false,error:'Championship race settings changed. Restart with the fixed stage settings.'};
 const player=race.cars.find(c=>c.id===0);
 if(!player?.finished||player.lap!==5||!Number.isFinite(player.finishTime)||player.finishTime<=0||player.distance<race.track.n*5)return {ok:false,error:'Finish all five laps before submitting the stage.'};
 // Existing racing engine freezes when the player crosses the line. Finished
 // rivals retain their finish rank; unfinished rivals are scored by the
 // official engine rank at that instant rather than inventing finish times.
 const roundResult=validateRound({round:current.round,trackId:current.trackId,finishes:race.cars.map(c=>({id:c.id,rank:c.rank,time:c.finished?c.finishTime:null}))},s,current.round);
 if(!roundResult)return {ok:false,error:'Official race positions are incomplete.'};
 const before=championshipAwards(state);s.results.push(roundResult);
 const standings=championshipStandings(s),complete=s.results.length===cupFor(s.cupId).tracks.length,playerStanding=standings.find(d=>d.id===0);
 if(complete){
  state.latest=copy(s);const i=state.archive.findIndex(a=>a.cupId===s.cupId&&a.difficulty===s.difficulty);
  if(i<0)state.archive.push(copy(s));else if(better(s,state.archive[i]))state.archive[i]=copy(s);
  state.active=null;
 }
 if(!writeState(state,storage))return {ok:false,error:'Result could not be saved. Browser storage is unavailable.'};
 const after=championshipAwards(state);
 return {ok:true,session:copy(s),roundResult,standings,nextStage:complete?null:nextStage(s),completed:complete,trophy:complete?trophyFor(playerStanding.rank):null,newlyUnlocked:after.unlocked.filter(x=>!before.unlocked.includes(x)),newAchievements:after.achievements.filter(x=>!before.achievements.includes(x))};
}
// A saved intermediate round advances once after a short readable standings window.
// A hidden tab or replay leaves the clock frozen; manual Next uses the same gate.
export function createChampionshipAdvance(result,onAdvance,seconds=8){
 let remaining=seconds,done=false;
 const stage=result?.ok&&!result.completed?result.nextStage:null;
 const advance=()=>{if(!stage||done)return false;done=true;onAdvance(stage);return true;};
 return {get pending(){return !!stage&&!done;},get remaining(){return Math.max(0,Math.ceil(remaining));},
  tick(dt,visible=true){if(!stage||done||!visible)return false;remaining=Math.max(0,remaining-Math.max(0,Number(dt)||0));return remaining===0?advance():false;},
  advance,cancel(){done=true;}};
}
export function championshipWinner(result){
 if(!result?.ok||!result.completed||!result.standings?.length)return null;
 const d=result.standings[0];return {id:d.id,name:d.id===0?'You':d.name,points:d.points};
}
export function championshipStageURL(stage,currentURL){
 const url=new URL(currentURL);url.searchParams.set('track',stage.trackId);url.searchParams.set('cup',stage.sessionId);url.searchParams.set('round',String(stage.round));
 for(const k of ['qa','drive','frames','sample','weather'])url.searchParams.delete(k);return url.href;
}

const CSS=`
.dm-cup[hidden]{display:none!important}.dm-cup{position:fixed;inset:0;z-index:145;overflow:auto;overscroll-behavior:contain;background:radial-gradient(ellipse at 85% 0,#244357,#0a1724 50%,#07131c);color:#f1f9fb;padding:max(16px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));font:14px/1.45 system-ui,sans-serif;touch-action:pan-y}.dm-cup *,.dm-cup-results *{box-sizing:border-box}
.dm-cup .cup-head{display:flex;justify-content:space-between;align-items:start;gap:10px;max-width:1150px;margin:0 auto 18px}.dm-cup h2{font-size:clamp(28px,5vw,46px);line-height:1;margin:4px 0;letter-spacing:-.045em}.dm-cup h3{margin:8px 0 3px;font-size:19px}.dm-cup h4{margin:12px 0 6px}
.dm-cup .cup-brand,.dm-cup-results .cup-brand{font-weight:900;letter-spacing:.15em;color:#63efce;text-transform:uppercase;font-size:11px}.dm-cup p{color:#b7d1dc;margin:5px 0;font-size:13px}
.dm-cup .cup-body{max-width:1150px;margin:auto;display:grid;grid-template-columns:minmax(0,1.55fr) minmax(280px,1fr);gap:14px;align-items:start}
.dm-cup .cup-list{display:grid;gap:9px}.dm-cup .cup-card,.dm-cup .cup-panel{border:1px solid #38505e;border-radius:10px;padding:14px;background:#142632}.dm-cup .cup-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center}.dm-cup .cup-card[data-locked=true]{opacity:.67}.dm-cup .cup-card h3{margin:0}.dm-cup .cup-card .cup-meta{color:#f5c64f;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}.dm-cup .cup-track-list{color:#c1d5dc;font-size:12px;margin:7px 0 0;line-height:1.55}
.dm-cup button,.dm-cup-results button,.dm-cup select{font:inherit;font-weight:750;background:#1d3a48;color:#f5fcff;border:1px solid #496a77;border-radius:7px;padding:10px 12px;min-height:42px;touch-action:manipulation}.dm-cup button:disabled,.dm-cup-results button:disabled{opacity:.4;cursor:not-allowed}.dm-cup .cup-primary,.dm-cup-results .cup-primary{background:#ffe05b;color:#10232b;border-color:#ffe05b;font-weight:900}.dm-cup select{width:100%;margin:5px 0 9px}.dm-cup label{display:block;font-size:12px;font-weight:700;color:#d2e4e9}
.dm-cup .cup-actions,.dm-cup-results .cup-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}.dm-cup .cup-actions>* ,.dm-cup-results .cup-actions>*{flex:1;min-width:115px}.dm-cup .cup-pill,.dm-cup-results .cup-pill{display:inline-block;font-size:11px;color:#ffce54;border:1px solid #655b3b;border-radius:6px;padding:3px 7px;margin:3px 4px 0 0;font-weight:850}.dm-cup .cup-hint{color:#f3c56a;font-size:12px;min-height:1.5em;margin:8px 0}
.dm-cup .cup-progress,.dm-cup-results .cup-progress{display:flex;gap:3px;margin:9px 0}.dm-cup .cup-progress span,.dm-cup-results .cup-progress span{flex:1;min-height:5px;border-radius:3px;background:#34505f}.dm-cup .cup-progress .done,.dm-cup-results .cup-progress .done{background:#5ce4bf}
.dm-cup table,.dm-cup-results table{width:100%;border-collapse:collapse;font-size:12px;margin:6px 0 8px;text-align:left;font-variant-numeric:tabular-nums}.dm-cup td,.dm-cup th,.dm-cup-results td,.dm-cup-results th{padding:6px 4px;border-bottom:1px solid #2c4552}.dm-cup th,.dm-cup-results th{color:#91afbf;font-size:10px;letter-spacing:.06em;text-transform:uppercase}.dm-cup td:last-child,.dm-cup th:last-child,.dm-cup-results td:last-child,.dm-cup-results th:last-child{text-align:right}.dm-cup tr[data-player=true],.dm-cup-results tr[data-player=true]{color:#fbe37b;font-weight:850;background:#e4c75212}
.dm-cup-results{color:#e6f4f7;text-align:left;font:13px/1.4 system-ui,sans-serif;width:100%;max-height:63vh;overflow:auto;overscroll-behavior:contain;padding:6px 0;touch-action:pan-y}.dm-cup-results h3{font-size:20px;margin:3px 0}.dm-cup-results p{font-size:13px;color:#dfedf0;margin:5px 0}.dm-cup-results .cup-result-head{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center}.dm-cup-results .cup-result-points{color:#ffe05b;font:900 32px/1 system-ui,sans-serif}.dm-cup-results .cup-win{color:#77eaca;margin:8px 0;font-weight:800}
@media(max-width:720px){.dm-cup .cup-body{grid-template-columns:1fr}.dm-cup .cup-body>:last-child{grid-row:1}.dm-cup .cup-head{align-items:center}.dm-cup .cup-card{padding:12px}.dm-cup .cup-card button{font-size:12px;padding:8px}.dm-cup .cup-panel{padding:12px}}
`;
function node(doc,tag,text,cls){const e=doc.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function injectCSS(doc){if(doc.getElementById('dmCupStyle'))return;const s=node(doc,'style',CSS);s.id='dmCupStyle';doc.head.append(s);}
function btn(doc,text,handler,primary=false){const b=node(doc,'button',text,primary?'cup-primary':null);b.type='button';b.addEventListener('click',handler);return b;}
function progress(doc,session){const p=node(doc,'div',null,'cup-progress');p.setAttribute('aria-label',session.results.length+' of '+cupFor(session.cupId).tracks.length+' rounds complete');for(let i=0;i<cupFor(session.cupId).tracks.length;i++)p.append(node(doc,'span',null,i<session.results.length?'done':''));return p;}
function standingsTable(doc,standings,round=null){
 const table=node(doc,'table'),head=node(doc,'thead'),row=node(doc,'tr');for(const col of ['Pos','Driver','Wins',round?'Round points':'Last','Total points'])row.append(node(doc,'th',col));head.append(row);table.append(head);
 const body=node(doc,'tbody');for(const d of standings){const tr=node(doc,'tr');if(d.id===0)tr.dataset.player='true';const finish=round?.finishes.find(f=>f.id===d.id);for(const val of [String(d.rank),d.name,String(d.wins),finish?'P'+finish.rank+' · +'+finish.points:(d.lastRank?'P'+d.lastRank:'—'),String(d.points)])tr.append(node(doc,'td',val));body.append(tr);}table.append(body);return table;
}
function appendSetupSelect(doc,parent,title,options,value){
 const label=node(doc,'label',title),select=node(doc,'select');for(const [val,txt] of options){const o=node(doc,'option',txt);o.value=val;select.append(o);}select.value=String(value);label.append(select);parent.append(label);return select;
}
export function mountChampionship({container,onLoad,onClose=()=>{},storage=globalThis.localStorage}={}){
 if(!container)throw Error('Championship container required');const doc=container.ownerDocument;
 injectCSS(doc);container.classList.add('dm-cup');container.hidden=true;
 let difficulty='normal',racerCount=5,armed=null,notice='';
 function hide(){container.hidden=true;armed=null;notice='';}
 function show(){container.hidden=false;refresh();container.querySelector('button')?.focus({preventScroll:true});}
 function refresh(){
  const state=readChampionship(storage),awards=championshipAwards(state);container.replaceChildren();
  const h=node(doc,'header',null,'cup-head'),heading=node(doc,'div');
  heading.append(node(doc,'div','Drive Maniac · Racing season','cup-brand'),node(doc,'h2','Championships'));
  h.append(heading,btn(doc,'Back to race',()=>{hide();onClose();}));container.append(h);
  const body=node(doc,'div',null,'cup-body'),list=node(doc,'section',null,'cup-list'),side=node(doc,'div',null,'cup-panel');body.append(list,side);container.append(body);
  const stateNote=node(doc,'div',notice,'cup-hint');stateNote.setAttribute('role','status');
  if(state.active){
   const s=state.active,stage=nextStage(s);side.append(node(doc,'div','Season in progress','cup-brand'),node(doc,'h3',cupFor(s.cupId).name),node(doc,'p','Round '+(stage.round+1)+' / '+stage.totalRounds+' · '+s.difficulty.toUpperCase()+' · '+s.racerCount+' racers'),progress(doc,s),node(doc,'p','Next: '+trackFor(stage.trackId).name));
   if(s.results.length)side.append(standingsTable(doc,championshipStandings(s)));
   side.append(btn(doc,'Continue championship',()=>onLoad?.(stage),true));
  }
  side.append(node(doc,'h4','New season setup'));
  const d=appendSetupSelect(doc,side,'Opponent difficulty',levels.map(x=>[x,x.charAt(0).toUpperCase()+x.slice(1)]),difficulty);d.onchange=()=>{difficulty=d.value;armed=null;notice='';refresh();};
  const n=appendSetupSelect(doc,side,'Racers',Array.from({length:8},(_,i)=>[i+3,String(i+3)+' racers']),racerCount);n.onchange=()=>{racerCount=Number(n.value);armed=null;notice='';refresh();};
  side.append(stateNote,node(doc,'h4','Scoring'),node(doc,'p','25 · 18 · 15 · 12 · 10 · 8 · 6 · 4 · 2 · 1 points. Ties use finish countback then latest round position. Unfinished rivals are scored by their position when you finish.'));
  side.append(node(doc,'h4','Trophy cabinet'));
  if(!state.archive.length)side.append(node(doc,'p','Your medals and milestones will appear here.'));
  else{for(const a of awards.achievements)side.append(node(doc,'span',a,'cup-pill'));if(state.latest){side.append(node(doc,'p','Latest: '+cupFor(state.latest.cupId).name),standingsTable(doc,championshipStandings(state.latest)));}}
  for(const c of CHAMPIONSHIP_CUPS){
   const unlocked=awards.unlocked.includes(c.id),r=awards.records[c.id],card=node(doc,'article',null,'cup-card'),text=node(doc,'div');card.dataset.locked=String(!unlocked);
   text.append(node(doc,'div',c.tracks.length+' rounds · '+(unlocked?(r?r.trophy+' trophy · '+r.points+' pts':'Open series'):'Challenge locked'),'cup-meta'),node(doc,'h3',c.name),node(doc,'div',c.tracks.map(id=>trackFor(id).name).join('  ·  '),'cup-track-list'));
   if(!unlocked)text.append(node(doc,'p','Earn a podium in '+c.unlock+' different cup'+(c.unlock===1?'':'s')+' to unlock.'));
   const action=btn(doc,armed===c.id?'Confirm replace':unlocked?'Enter cup':'Locked',()=>{
    if(state.active&&armed!==c.id){armed=c.id;notice='Starting a new cup replaces the active championship. Tap Confirm replace to proceed.';refresh();return;}
    const result=startChampionship({cupId:c.id,difficulty,racerCount,replace:armed===c.id},storage);
    if(!result.ok){notice=result.error;refresh();return;}armed=null;notice='';onLoad?.(result.stage);
   },unlocked);action.disabled=!unlocked;card.append(text,action);list.append(card);
  }
 }
 container.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();hide();onClose();}});
 refresh();return {show,hide,refresh};
}

export function mountChampionshipResult({container,result,onLoad,onClose=()=>{}}={}){
 if(!container)throw Error('Championship result container required');
 const doc=container.ownerDocument;injectCSS(doc);container.classList.add('dm-cup-results');container.replaceChildren();container.hidden=false;
 if(!result?.ok){container.append(node(doc,'p',result?.error||'Championship result could not be saved.'));return;}
 const session=result.session,c=cupFor(session.cupId),p=result.roundResult,driver=result.standings.find(d=>d.id===0),head=node(doc,'div',null,'cup-result-head'),txt=node(doc,'div');
 txt.append(node(doc,'div',c.name,'cup-brand'),node(doc,'h3',result.completed?'Final standings · P'+driver.rank:'Round '+(p.round+1)+' / '+c.tracks.length+' complete'));
 head.append(txt,node(doc,'div','+'+CHAMPIONSHIP_POINTS[p.playerRank-1]+' pts','cup-result-points'));container.append(head,progress(doc,session));
 const winner=championshipWinner(result);if(winner){const win=node(doc,'div',winner.id===0?'YOU WON THE CUP':winner.name+' wins the cup','cup-champion');win.append(node(doc,'small',winner.points+' points · Your result: P'+driver.rank+' · '+driver.points+' points'+(driver.rank<=3?' · '+result.trophy+' trophy':'')));container.append(win);}
 container.append(node(doc,'p',trackFor(p.trackId).name+' · Race P'+p.playerRank+' · Championship P'+driver.rank+' · '+driver.points+' total points'),standingsTable(doc,result.standings,p));
 if(result.newlyUnlocked.length)container.append(node(doc,'div','Unlocked: '+result.newlyUnlocked.map(id=>cupFor(id).name).join(' · '),'cup-win'));
 if(result.newAchievements.length)container.append(node(doc,'div','Milestones: '+result.newAchievements.join(' · '),'cup-win'));
 if(result.nextStage){const actions=node(doc,'div',null,'cup-actions');actions.append(btn(doc,'Next: '+trackFor(result.nextStage.trackId).name,()=>onLoad?.(result.nextStage),true));container.append(actions);}
}
