// Keep the page in the display's natural orientation. In-app Android
// fullscreen handlers may force landscape; on handhelds use the full
// responsive viewport (standalone PWA when installed), not DOM fullscreen.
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
export async function enforceFullscreenPolicy(doc,screen,handheld,requestDesktop=false){
 releaseOrientation(screen);
 if(handheld){
  // Escape a legacy fullscreen session if a browser retained it during reload.
  try{if(doc.fullscreenElement)await doc.exitFullscreen?.();}catch{}
 }else if(requestDesktop&&!doc.fullscreenElement){
  try{await doc.documentElement.requestFullscreen?.({navigationUI:'hide'});}catch{}
 }
 releaseOrientation(screen);
}
// Browsers require a transient user activation for native fullscreen.
// Arm a single automatic attempt on the first *trusted* eligible gesture.
// The entire document enters fullscreen, so the settings, game, editor and
// HUD remain available. Never force fullscreen again after the player exits;
// the explicit fullscreen button can still deliberately enter/retry.
export function createFullscreenController(doc,win,handheld){
 const events=['pointerdown','pointerup','keydown','click'];
 let attempted=false,closed=false,pending=null;
 const isFull=()=>!!(doc.fullscreenElement||doc.webkitFullscreenElement);
 const disarm=()=>{for(const name of events)doc.removeEventListener?.(name,onGesture,true);};
 function request(){
  if(closed)return Promise.resolve(false);
  if(handheld){void enforceFullscreenPolicy(doc,win.screen,true);return Promise.resolve(false);}
  attempted=true;disarm();
  if(isFull())return Promise.resolve(true);
  if(pending)return pending;
  // Do not defer this invocation to a timer or an animation frame: doing
  // so can lose activation before the browser receives the request.
  const enter=async()=>{
   releaseOrientation(win.screen);
   try{
    if(doc.fullscreenEnabled===false)return false;
    const root=doc.documentElement;
    if(typeof root?.requestFullscreen==='function')await root.requestFullscreen({navigationUI:'hide'});
    else if(typeof root?.webkitRequestFullscreen==='function')await root.webkitRequestFullscreen();
    else return false;
    return isFull();
   }catch{return false;}
   finally{releaseOrientation(win.screen);}
  };
  pending=enter().finally(()=>{pending=null;});
  return pending;
 }
 function onGesture(e){
  if(closed||attempted||handheld||e.isTrusted!==true)return;
  if(e.type==='pointerdown'&&e.pointerType&&e.pointerType!=='mouse')return;
  if((e.type==='pointerdown'||e.type==='pointerup'||e.type==='click')&&Number.isFinite(e.button)&&e.button!==0)return;
  if(e.type==='keydown'&&(e.repeat||e.key==='Escape'||e.key==='Tab'||e.key==='Shift'||e.key==='Control'||e.key==='Alt'||e.key==='Meta'||e.ctrlKey||e.metaKey||e.altKey))return;
  // When supported, the browser's active flag is authoritative; a trusted
  // event such as a system Escape or touch pointerdown may not activate.
  if(win.navigator?.userActivation?.isActive===false)return;
  void request();
 }
 if(!handheld&&!isFull())for(const name of events)doc.addEventListener?.(name,onGesture,{capture:true,passive:true});
 else attempted=true;
 return {request,dispose(){closed=true;disarm();},get attempted(){return attempted;},get fullscreen(){return isFull();}};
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
