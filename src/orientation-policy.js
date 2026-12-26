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
