import {createFullscreenController,isHandheld} from './orientation-policy.js';
const frame=document.getElementById('raceFrame');
const gameURL=input=>{const url=new URL('./game.html',location.href),source=new URL(input,location.href);url.search=source.search;url.hash=source.hash;return url.href;};
const shellPath=location.pathname;
const shellURL=input=>{const url=new URL(location.href),source=new URL(input,location.href);url.pathname=shellPath;url.search=source.search;url.hash=source.hash;return url.href;};
// QA and old diagnostic tools can still use an ordinary standalone game document.
if(new URLSearchParams(location.search).has('qa'))location.replace(gameURL(location.href));
else{
 const controller=createFullscreenController(document,window,isHandheld(navigator,matchMedia('(pointer:coarse)').matches));
 let disconnect=()=>{},unsubscribe=()=>{};
 const urlFor=input=>{const url=new URL(input,location.href);if(url.origin!==location.origin)throw new Error('Invalid game route');return url;};
 const changeFrame=input=>{
  const url=gameURL(urlFor(input));disconnect();unsubscribe();disconnect=unsubscribe=()=>{};
  // Only the child document changes. The parent fullscreen element survives.
  frame.contentWindow.location.replace(url);
 };
 window.driveManiacHost=Object.freeze({
  connect(child){
   if(child!==frame.contentWindow)return null;
   disconnect();
   disconnect=controller.connectDocument(child.document);
   return {toggle:controller.toggle,request:controller.request,exit:controller.exit,
    subscribe(listener){unsubscribe();unsubscribe=controller.subscribe(listener);return unsubscribe;},
    get fullscreen(){return controller.fullscreen;},
    prepareNavigation(){/* the permanent fullscreen owner is not navigating */}};
  },
  navigate(child,input){
   if(child!==frame.contentWindow)return false;
   const url=urlFor(input);history.pushState(null,'',shellURL(url));changeFrame(url);return true;
  },
  replaceURL(child,input){
   if(child!==frame.contentWindow)return false;
   history.replaceState(history.state,'',shellURL(urlFor(input)));return true;
  }
 });
 window.addEventListener('popstate',()=>changeFrame(location.href));
 // Keep keyboard/gamepad focus in the game after each track load.
 frame.addEventListener('load',()=>{try{frame.contentWindow.focus();}catch{}});
 Object.defineProperty(window,'__driveManiac',{get(){try{return frame.contentWindow.__driveManiac;}catch{return undefined;}}});
 frame.src=gameURL(location.href);
}
