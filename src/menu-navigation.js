// One controller can operate every menu without a mouse. Gamepad input is
// sampled independently from vehicle input; a held driving button never
// activates a new screen. Native selects are represented by a real option list
// because opening the browser picker requires a trusted pointer/key gesture.
export const firstGamepad=pads=>Array.from(pads||[]).find(p=>p&&p.connected!==false&&p.mapping==='standard')||Array.from(pads||[]).find(p=>p&&p.connected!==false)||null;
const pressed=(g,i)=>!!(g?.buttons?.[i]?.pressed||g?.buttons?.[i]?.value>.5);
const direction=(g,last='')=>{
 const left=pressed(g,14),right=pressed(g,15),up=pressed(g,12),down=pressed(g,13);
 if(left!==right)return left?'left':'right';if(up!==down)return up?'up':'down';
 const x=Number(g?.axes?.[0])||0,y=Number(g?.axes?.[1])||0,threshold=['left','right','up','down'].includes(last)? .28:.43;
 if(Math.max(Math.abs(x),Math.abs(y))<threshold)return '';
 return Math.abs(x)>Math.abs(y)?(x<0?'left':'right'):(y<0?'up':'down');
};
export function nextSpatialControl(items,from,dir){
 if(!items.length)return null;if(!items.includes(from))return items[0];
 const a=from.getBoundingClientRect(),horizontal=dir==='left'||dir==='right',sign=dir==='left'||dir==='up'?-1:1,cx=r=>(r.left+r.right)/2,cy=r=>(r.top+r.bottom)/2;
 let best=null,score=Infinity;
 for(const el of items){
  if(el===from)continue;const b=el.getBoundingClientRect(),dx=cx(b)-cx(a),dy=cy(b)-cy(a),forward=sign*(horizontal?dx:dy),cross=Math.abs(horizontal?dy:dx);
  if(forward<2)continue;
  const overlap=horizontal?Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top):Math.min(a.right,b.right)-Math.max(a.left,b.left);
  // Prefer the next control in the same visual row/column; use diagonal
  // neighbors when grids have unlike widths, instead of getting trapped.
  const gap=Math.max(0,horizontal?(sign>0?b.left-a.right:a.left-b.right):(sign>0?b.top-a.bottom:a.top-b.bottom));
  const cost=gap+forward*.20+cross*(overlap>0?.35:2.8)+(overlap>0?0:50);
  if(cost<score){score=cost;best=el;}
 }
 return best;
}
const CONTROLS='button,select,input:not([type=hidden]),summary,a[href]';
function available(el){
 if(!el||el.disabled||el.getAttribute?.('aria-disabled')==='true'||el.closest?.('[hidden],[inert]'))return false;
 const r=el.getBoundingClientRect();return r.width>0&&r.height>0;
}
const candidates=root=>Array.from(root.querySelectorAll(CONTROLS)).filter(available);
const isRange=el=>el?.tagName==='INPUT'&&el.type==='range';
const isSelect=el=>el?.tagName==='SELECT';
export function createMenuNavigation(doc,{onGesture=()=>{}}={}){
 let root=null,pad=null,armed=false,last='',held=0,nextRepeat=.36,focus=null,edit=null,picker=null,wasStart=false;
 const focusEl=el=>{if(!available(el))return;focus?.removeAttribute?.('data-pad-focus');focus=el;el.setAttribute('data-pad-focus','true');el.focus({preventScroll:true});el.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'});};
 const clearFocus=()=>{focus?.removeAttribute?.('data-pad-focus');focus=null;};
 const endRange=cancel=>{
  if(!edit)return;const {el,original}=edit;edit=null;el.removeAttribute('data-pad-edit');
  if(cancel&&el.isConnected){el.value=original;emit(el,'input');emit(el,'change');}
 };
 const emit=(el,type)=>el.dispatchEvent(new (doc.defaultView?.Event||Event)(type,{bubbles:true}));
 const closePicker=(confirm=false)=>{
  if(!picker)return;const p=picker;picker=null;p.dialog.remove();
  if(confirm&&p.el.isConnected&&p.el.selectedIndex!==p.indices[p.index]){p.el.selectedIndex=p.indices[p.index];emit(p.el,'input');emit(p.el,'change');}
  if(p.el.isConnected&&available(p.el))focusEl(p.el);
 };
 function openPicker(el){
  const indices=Array.from(el.options).map((o,i)=>!o.disabled&&!o.parentElement?.disabled?i:-1).filter(i=>i>=0);
  if(!indices.length)return;
  const dialog=doc.createElement('div');dialog.className='pad-picker-backdrop';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  const panel=doc.createElement('section');panel.className='pad-picker';const title=doc.createElement('h2');title.textContent=el.getAttribute('aria-label')||el.labels?.[0]?.firstChild?.textContent?.trim()||'Choose option';panel.append(title);dialog.setAttribute('aria-label',title.textContent);
  const list=doc.createElement('div');list.className='pad-picker-options';list.setAttribute('role','listbox');list.setAttribute('aria-label',title.textContent);
  const buttons=indices.map((i,index)=>{const b=doc.createElement('button');b.type='button';b.textContent=el.options[i].textContent;b.setAttribute('role','option');b.onclick=()=>{if(picker){picker.index=index;closePicker(true);}};list.append(b);return b;});
  const footer=doc.createElement('div');footer.className='pad-picker-hint';footer.textContent='Left stick / D-pad · A select · B back';panel.append(list,footer);dialog.append(panel);doc.body.append(dialog);
  picker={el,indices,buttons,dialog,index:Math.max(0,indices.indexOf(el.selectedIndex))};
  dialog.addEventListener('keydown',e=>{if(e.code==='Escape'){e.preventDefault();e.stopPropagation();closePicker();}else if(['ArrowUp','ArrowDown'].includes(e.code)){e.preventDefault();e.stopPropagation();movePicker(e.code==='ArrowUp'?-1:1);}});
  updatePicker();
 }
 function updatePicker(){if(!picker)return;picker.buttons.forEach((b,i)=>b.setAttribute('aria-selected',String(i===picker.index)));focusEl(picker.buttons[picker.index]);}
 function movePicker(delta){if(!picker)return;picker.index=(picker.index+delta+picker.buttons.length)%picker.buttons.length;updatePicker();}
 function adjustRange(dir){
  if(!edit)return;const el=edit.el,delta=dir==='left'||dir==='down'?-1:1;
  try{delta>0?el.stepUp():el.stepDown();}catch{el.value=String(Math.min(Number(el.max||100),Math.max(Number(el.min||0),Number(el.value)+delta*(Number(el.step)||1))));}
  emit(el,'input');emit(el,'change');
 }
 function setScope(scope,g){
  const next=scope?.root||null;
  if(next===root&&g?.index===pad)return false;
  // A new route/overlay may have been opened by selecting an action.
  if(picker)closePicker();if(edit)endRange(false);clearFocus();root=next;pad=g?.index;armed=false;last='';held=0;nextRepeat=.36;
  return true;
 }
 function chooseDefault(scope){
  const list=candidates(root),active=doc.activeElement,preferred=scope.defaultSelector&&root.querySelector(scope.defaultSelector);
  const el=list.includes(active)?active:list.includes(preferred)?preferred:list[0];
  if(el)focusEl(el);
  return el;
 }
 function poll(g,dt,scope){
  const start=pressed(g,9),startEdge=start&&!wasStart;wasStart=start;
  setScope(scope,g);
  if(!g||!root||doc.hidden){if(!root||!g){if(picker)closePicker();if(edit)endRange(false);clearFocus();}armed=false;last='';return {startEdge};}
  const dir=direction(g,last),command=pressed(g,1)?'back':pressed(g,0)?'accept':dir;
  if(!command){armed=true;last='';held=0;nextRepeat=.36;return {startEdge};}
  if(!armed)return {startEdge:false};
  const repeat=command===last&&!!dir&&command===dir;
  if(command===last){if(!repeat)return {startEdge:false};held+=Math.min(Math.max(dt,0),.2);if(held<nextRepeat)return {startEdge:false};nextRepeat+=.135;}
  else{last=command;held=0;nextRepeat=.36;}
  onGesture();doc.body.dataset.controller='true';
  if(picker){if(command==='accept')closePicker(true);else if(command==='back')closePicker(false);else movePicker(command==='left'||command==='up'?-1:1);return {startEdge:false};}
  if(edit){if(command==='accept')endRange(false);else if(command==='back')endRange(true);else adjustRange(command);return {startEdge:false};}
  const items=candidates(root),current=items.includes(doc.activeElement)?doc.activeElement:items.includes(focus)?focus:chooseDefault(scope);
  if(command==='back'){scope.onBack?.();return {startEdge:false};}
  if(!current)return {startEdge:false};
  if(command==='accept'){
   if(isSelect(current))openPicker(current);
   else if(isRange(current)){focusEl(current);edit={el:current,original:current.value};current.setAttribute('data-pad-edit','true');}
   else if(current.tagName==='INPUT'&&!['checkbox','radio','button','submit'].includes(current.type)){focusEl(current);}
   else current.click();
  }else{const next=nextSpatialControl(items,current,dir);if(next)focusEl(next);else focusEl(current);}
  return {startEdge:false};
 }
 function pointer(){if(picker)return;if(edit)endRange(false);clearFocus();delete doc.body.dataset.controller;}
 doc.addEventListener('pointerdown',pointer,{capture:true});
 return {poll,get editing(){return !!picker||!!edit;},get focus(){return focus;},get picker(){return picker;}};
}
