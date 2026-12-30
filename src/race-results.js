// Compact race classification. Use the real race snapshot at the player's
// finish, never infer a finishing time or gap for a rival still on track.
import {driverIdentity} from './rival-personality.js';

export function formatResultTime(seconds){
 if(!Number.isFinite(seconds)||seconds<0)return '—';
 const tenths=Math.round(seconds*10),minutes=Math.floor(tenths/600),rest=(tenths%600/10).toFixed(1).padStart(4,'0');
 return minutes+':'+rest;
}
function formatGap(seconds){
 const tenths=Math.max(0,Math.round(seconds*10));
 return tenths<600?'+'+(tenths/10).toFixed(1)+'s':'+'+formatResultTime(tenths/10);
}
export function raceResultModel(race,{courseName='',weather='sun',difficulty='hard'}={}){
 const rows=[...race.cars].sort((a,b)=>a.rank-b.rank||a.id-b.id),goal=Math.max(1,race.lapGoal||5);
 const hasTime=c=>Number.isFinite(c.finishTime)&&c.finishTime>=0;
 const winner=rows.find(hasTime),finished=rows.filter(hasTime).length;
 const player=rows.find(c=>c.id===race.playerIndex);
 const labels={sun:'Dry',rain:'Wet',snow:'Snow',night:'Night'};
 return {
  course:courseName||race.track?.name||'Circuit',
  context:goal+' '+(goal===1?'lap':'laps')+' · '+(labels[weather]||'Dry')+' · '+(rows.length===1?'Time trial':String(difficulty).replace(/^./,v=>v.toUpperCase())+' difficulty'),
  position:rows.length===1?'SOLO':(player?.rank||'—')+' / '+rows.length,
  winner:player?.rank===1&&rows.length>1,
  time:formatResultTime(player?.finishTime),
  total:rows.length,finished,
  note:finished===rows.length?'All drivers finished.':'Standings at your finish. Remaining drivers are still on track.',
  rows:rows.map(c=>{
   const driver=driverIdentity(c.id,race.playerIndex),complete=hasTime(c),lap=Math.max(1,Math.min(goal,(c.lap||0)+1));
   return {id:c.id,rank:c.rank||'—',name:driver.name,accent:driver.accent,you:driver.isPlayer,complete,
    primary:complete?formatResultTime(c.finishTime):'Lap '+lap+'/'+goal,
    secondary:complete?(c.id===winner?.id?(rows.length===1?'Finished':'Winner'):formatGap(c.finishTime-winner.finishTime)):'On track'};
  })
 };
}
function el(doc,tag,className,text){const node=doc.createElement(tag);if(className)node.className=className;if(text!=null)node.textContent=text;return node;}
export function renderRaceResults(doc,model){
 const $=id=>doc.getElementById(id),tbody=$('raceStandings');
 if(!tbody)return;
 $('resultCourse').textContent=model.course;
 $('resultContext').textContent=model.context;
 $('place').textContent=model.position;
 $('place').classList.toggle('result-winner',model.winner);
 $('finishTime').textContent=model.time;
 $('resultCount').textContent=model.finished+'/'+model.total+' finished';
 $('resultNote').textContent=model.note;
 tbody.replaceChildren(...model.rows.map(d=>{
  const row=el(doc,'tr','standing-row'+(d.you?' you':'')+(d.complete?' finished':' active'));
  const rank=el(doc,'td','standing-rank');
  rank.append(el(doc,'span',d.rank===1?'standing-pole':'',String(d.rank)));
  const driver=el(doc,'th','standing-driver');driver.scope='row';
  const paint=el(doc,'span','standing-livery');paint.style.setProperty('--driver-accent',d.accent);paint.setAttribute('aria-hidden','true');
  driver.append(paint,el(doc,'span','standing-name',d.name));
  const timing=el(doc,'td','standing-timing');
  timing.append(el(doc,'span','standing-value',d.primary),el(doc,'span','standing-detail',d.secondary));
  row.append(rank,driver,timing);return row;
 }));
 const scroll=$('resultBody');if(scroll)scroll.scrollTop=0;
}
