// Responsive viewport, never lock display orientation. Native fullscreen is
// optional on browsers that permit it, including handhelds with root support.
export function isHandheld(nav={},coarse=false){
 return !!(coarse||nav.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent||'')||
  (nav.platform==='MacIntel'&&nav.maxTouchPoints>1));
}
export function releaseOrientation(screen){
 try{screen?.orientation?.unlock?.();}catch{}
 for(const key of ['unlockOrientation','mozUnlockOrientation','msUnlockOrientation']){
  try{if(typeof screen?.[key]==='function')screen[key]();}catch{}
 }
}
export function supportsFullscreen(doc){
 const root=doc?.documentElement;
 return !!((typeof root?.requestFullscreen==='function'&&doc.fullscreenEnabled!==false)||
  (typeof root?.webkitRequestFullscreen==='function'&&doc.webkitFullscreenEnabled!==false));
}
export async function enforceFullscreenPolicy(doc,screen,handheld,request=false){
 releaseOrientation(screen);
 // Legacy callers may request only with their own trusted transient activation.
 // Resize, rotation and startup call this purely to unlock natural orientation.
 if(request&&!handheld&&supportsFullscreen(doc)&&!doc.fullscreenElement&&!doc.webkitFullscreenElement){
  try{const root=doc.documentElement;if(root.requestFullscreen&&doc.fullscreenEnabled!==false)await root.requestFullscreen({navigationUI:'hide'});else await root.webkitRequestFullscreen();}catch{}
 }
 releaseOrientation(screen);
}
const FULLSCREEN_KEY='drive-maniac-fullscreen-preference-v55';
// Native fullscreen ends when a page navigates. Preserve intent per tab,
// re-arm on the next track page's trusted gesture, not on a timer or fake click.
export function createFullscreenController(doc,win,handheld,{autoHandheld=false}={}){
 const autoEntry=!handheld||autoHandheld;
 const events=['pointerdown','pointerup','keydown','click'],changes=['fullscreenchange','webkitfullscreenchange'];
 let storage;try{storage=win.sessionStorage;}catch{}
 let preferred=true;try{preferred=storage?.getItem(FULLSCREEN_KEY)!=='off';}catch{}
 let attempted=false,closed=false,pending=null,navigating=false;
 const supported=supportsFullscreen(doc),listeners=new Set(),inputDocuments=new Set([doc]);
 const isFull=()=>!!(doc.fullscreenElement||doc.webkitFullscreenElement);
 let wasFull=isFull();
 const persist=flag=>{preferred=flag;try{storage?.setItem(FULLSCREEN_KEY,flag?'on':'off');}catch{}};
 const snapshot=()=>({fullscreen:isFull(),supported,preferred,attempted,pending:!!pending});
 const notify=()=>{const state=snapshot();for(const listener of listeners)listener(state);};
 const disarm=()=>{for(const input of inputDocuments)for(const name of events)input.removeEventListener?.(name,onGesture,true);};
 const arm=input=>{if(supported&&preferred&&autoEntry&&!attempted&&!isFull())for(const name of events)input.addEventListener?.(name,onGesture,{capture:true,passive:true});};
 function onChange(){
  const full=isFull();
  // Escape or browser fullscreen exit while the game is visible is respected.
  // A known track navigation is not an explicit player choice to exit.
  if(wasFull&&!full&&!navigating&&!doc.hidden){persist(false);attempted=true;disarm();}
  wasFull=full;releaseOrientation(win.screen);notify();
 }
 function request(){
  if(closed||!supported)return Promise.resolve(false);
  persist(true);attempted=true;disarm();
  if(isFull()){wasFull=true;notify();return Promise.resolve(true);}
  if(pending)return pending;
  // Keep this call synchronous to its originating gesture.
  const enter=async()=>{
   releaseOrientation(win.screen);
   try{
    const root=doc.documentElement;
    if(typeof root?.requestFullscreen==='function'&&doc.fullscreenEnabled!==false)await root.requestFullscreen({navigationUI:'hide'});
    else if(typeof root?.webkitRequestFullscreen==='function')await root.webkitRequestFullscreen();
    return isFull();
   }catch{return false;}
   finally{releaseOrientation(win.screen);}
  };
  pending=enter().finally(()=>{pending=null;wasFull=isFull();notify();});notify();
  return pending;
 }
 async function exit(){
  if(closed)return false;
  persist(false);attempted=true;disarm();
  if(pending)await pending;
  try{if(isFull()){if(typeof doc.exitFullscreen==='function')await doc.exitFullscreen();else await doc.webkitExitFullscreen?.();}}catch{}
  wasFull=isFull();releaseOrientation(win.screen);notify();return !wasFull;
 }
 function toggle(){return isFull()?exit():request();}
 function onGesture(e){
  if(closed||attempted||!autoEntry||!preferred||e.isTrusted!==true)return;
  // An explicit toggle is handled by its own click/KeyF. Automatically entering
  // on its earlier pointer event would turn the same click into an exit.
  if(e.target?.closest?.('[data-fullscreen-toggle]')||(e.type==='keydown'&&e.code==='KeyF'))return;
  if(e.type==='pointerdown'&&e.pointerType&&e.pointerType!=='mouse')return;
  if((e.type==='pointerdown'||e.type==='pointerup'||e.type==='click')&&Number.isFinite(e.button)&&e.button!==0)return;
  if(e.type==='keydown'&&(e.repeat||['Escape','Tab','Shift','Control','Alt','Meta'].includes(e.key)||e.ctrlKey||e.metaKey||e.altKey))return;
  if(win.navigator?.userActivation?.isActive===false)return;
  void request();
 }
 if(supported&&preferred&&autoEntry&&!isFull())arm(doc);
 else attempted=true;
 for(const name of changes)doc.addEventListener?.(name,onChange,{capture:true,passive:true});
 return {request,exit,toggle,subscribe(listener){listeners.add(listener);listener(snapshot());return()=>listeners.delete(listener);},
  // The persistent shell owns fullscreen; child documents only supply trusted gestures.
  connectDocument(input){inputDocuments.add(input);arm(input);return()=>{for(const name of events)input.removeEventListener?.(name,onGesture,true);inputDocuments.delete(input);};},
  prepareNavigation(){navigating=true;},
  dispose(){closed=true;disarm();for(const name of changes)doc.removeEventListener?.(name,onChange,true);listeners.clear();},
  get attempted(){return attempted;},get supported(){return supported;},get preferred(){return preferred;},get fullscreen(){return isFull();}};
}
export function viewportSize(win,doc){
 // Body is explicitly sized to 100dvh. Its actual layout box, not a possibly
 // stale physical screen orientation or window size, is the source of truth.
 const box=doc.body?.getBoundingClientRect?.();
 const width=Math.max(1,Math.round(box?.width||doc.documentElement?.clientWidth||win.innerWidth||1));
 const height=Math.max(1,Math.round(box?.height||doc.documentElement?.clientHeight||win.innerHeight||1));
 return {width,height,aspect:width/height,portrait:height>=width};
}
export function changedOrientation(a,b){return a.portrait!==b.portrait;}
export function observeViewport(win,doc,onChange,handheld){
 let raf=0,timer=0,closed=false;
 const sync=()=>{raf=0;if(!closed)onChange(viewportSize(win,doc));};
 const queue=()=>{if(!raf&&!closed)raf=win.requestAnimationFrame(sync);};
 const settle=()=>{queue();win.clearTimeout(timer);timer=win.setTimeout(queue,250);};
 const unlock=()=>{void enforceFullscreenPolicy(doc,win.screen,handheld);settle();};
 const listeners=[
  [win,'resize',queue],[win,'orientationchange',unlock],[win,'pageshow',unlock],[win,'focus',unlock],
  [win.visualViewport,'resize',queue],[win.screen?.orientation,'change',unlock],
  [doc,'fullscreenchange',unlock],[doc,'visibilitychange',()=>{if(!doc.hidden)unlock();}]
 ];
 for(const [target,name,fn] of listeners)target?.addEventListener?.(name,fn);
 const observer=win.ResizeObserver?new win.ResizeObserver(queue):null;
 if(doc.body)observer?.observe(doc.body);
 // Unlock at startup, before the menu can enter any legacy fullscreen state.
 unlock();
 return ()=>{closed=true;for(const [target,name,fn] of listeners)target?.removeEventListener?.(name,fn);observer?.disconnect();win.cancelAnimationFrame(raf);win.clearTimeout(timer);};
}
