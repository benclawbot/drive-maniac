import {WEAPONS,boostReady,boostLevel,gunTarget,missileTarget} from './battle.js';

export const DRIVE_BUTTONS=Object.freeze({boost:0,fire:1,handbrake:2});
export function handbrakeInput(g){
 const b=g?.buttons?.[DRIVE_BUTTONS.handbrake];
 return b?.value??Number(!!b?.pressed);
}

function text(node,value){if(node.textContent!==value)node.textContent=value;}
function attr(node,name,value){if(node.getAttribute(name)!==String(value))node.setAttribute(name,String(value));}

// Buffer taps until a physics step consumes them. A held button must be
// released before another lap charge or another weapon can be spent.
export function createPowerHud(doc,mobile,controllable){
 const $=id=>doc.getElementById(id);
 const root=$('powerHud'),boost=$('boost'),fire=$('fire'),meter=$('boostGauge'),fill=meter.querySelector('i');
 const notice=$('combatNotice');
 const pending=new Set(),held=new Set();
 let message='',expires=0;
 function request(action){if(controllable())pending.add(action);}
 for(const button of [boost,fire]){
  button.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   e.preventDefault();request(button.id);
  });
  button.addEventListener('click',e=>{if(e.detail===0)request(button.id);});
 }
 function pad(g){
  for(const action of ['boost','fire']){
   const button=DRIVE_BUTTONS[action];
   if(!g?.buttons?.[button]?.pressed){held.delete(action);continue;}
   if(!held.has(action)){held.add(action);request(action);}
  }
  text($('boostKey'),g?'A':'Shift');text($('fireKey'),g?'B':'E');
 }
 function messageFor(s,race){message=s;expires=race.time+1.35;}
 return {
  pad,
  key(e){
   if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.code==='KeyE')request('fire');
   if(e.code==='ShiftLeft'||e.code==='ShiftRight')request('boost');
  },
  take(input){
   input.boost=pending.delete('boost');input.fire=pending.delete('fire');
  },
  clear(){pending.clear();expires=0;root.hidden=true;notice.hidden=true;},
  mode(battle,locked,cup,trial=false){
   $('raceMode').hidden=false;
   attr($('championshipButton'),'aria-pressed',!!cup);
   $('battleRules').hidden=!battle;
   for(const id of ['classicMode','battleMode','timeTrialMode']){
    $(id).disabled=!!cup;
    attr($(id),'aria-pressed',!cup&&(trial?id==='timeTrialMode':battle?id==='battleMode':id==='classicMode'));
   }
   const help=mobile?'Tap Boost once per lap.'+(battle?' Tap the weapon to fire.':''):
    'One boost per lap. Keyboard · Shift to boost'+(battle?', E to fire':'')+', Space to drift. Joypad · A to boost'+(battle?', B to fire':'')+', X for handbrake.';
   text($('powerHelp'),help+(trial?' Your fastest completed lap becomes your ghost.':''));
   $('racers').querySelector('option[value="1"]').disabled=battle;
  },
  event(e,race){
   if(e.kind==='pickup'&&e.id===race.playerIndex)messageFor(WEAPONS[e.weapon]+' acquired',race);
   if(e.kind==='hit'&&e.owner===race.playerIndex)messageFor(e.weapon==='oil'?'Rival slipped!':'Direct hit!',race);
  },
  update(race,playing,ready){
   root.hidden=!playing;
   if(!playing){notice.hidden=true;return;}
   const b=race.battle,p=race.cars[race.playerIndex],item=p.items[0],charge=boostLevel(p);
   const percent=Math.ceil(charge*100-1e-8),active=p.boostTime>0;
   attr(boost,'aria-disabled',!ready||!boostReady(p));
   attr(boost,'data-active',active);
   text($('boostInfo'),active?(Math.ceil(p.boostTime*10-1e-8)/10).toFixed(1)+'s':!charge?(p.lap===race.lapGoal-1?'Spent':'Next lap'):p.slowTime>0?'Locked':'Ready');
   attr(meter,'aria-valuenow',percent);
   fill.style.transform='scaleX('+charge+')';
   fire.hidden=!b;
   if(b){
    const count=b.boxes[p.lap]?.filter(box=>box.takenBy===null).length||0;
    const hint=item==='oil'?'Drop behind':item==='missile'?(missileTarget(race,p)?'Target locked':'No target'):
     item==='minigun'?(gunTarget(race,p)?'In range':'36 m burst'):count?count+' left this lap':'No boxes left';
    attr(fire,'aria-disabled',!ready||!item||p.fireAfter>race.time);
    attr(fire,'aria-label',item?'Use '+WEAPONS[item]:'No weapon');
    for(const k of ['crate',...Object.keys(WEAPONS)])$('icon-'+k).hidden=k!==(item||'crate');
    text($('weaponName'),WEAPONS[item]||(count?'Find a box':'Empty'));
    text($('weaponInfo'),p.items.length>1?'+'+(p.items.length-1)+' queued':hint);
   }
   const warning=p.slowTime>0?(p.hitBy==='oil'?'Oil slide':p.hitBy==='missile'?'Missile hit':'Minigun hit')+' · '+(Math.ceil(p.slowTime*10-1e-8)/10).toFixed(1)+'s':
    b?.missiles.some(m=>m.target===p.id)?'Missile incoming!':'';
   const info=warning||(expires>race.time?message:'');
   notice.hidden=!info;attr(notice,'data-danger',!!warning);
   text(notice,info);
  }
 };
}
