import {createFullscreenController,isHandheld} from './orientation-policy.js';
import {createIntroGate,shouldPlayIntro,INTRO_SESSION_KEY} from './startup-intro.js';
const frame=document.getElementById('raceFrame');
const gameURL=input=>{const url=new URL('./game.html',location.href),source=new URL(input,location.href);url.search=source.search;url.hash=source.hash;return url.href;};
const shellPath=location.pathname;
const shellURL=input=>{const url=new URL(location.href),source=new URL(input,location.href);url.pathname=shellPath;url.search=source.search;url.hash=source.hash;return url.href;};
// QA and old diagnostic tools can still use an ordinary standalone game document.
if(new URLSearchParams(location.search).has('qa'))location.replace(gameURL(location.href));
else{
 const controller=createFullscreenController(document,window,isHandheld(navigator,matchMedia('(pointer:coarse)').matches));
 let disconnect=()=>{},unsubscribe=()=>{};
 const intro=document.getElementById('intro'),video=document.getElementById('introVideo'),skip=document.getElementById('introSkip'),sound=document.getElementById('introSound'),play=document.getElementById('introPlay'),status=document.getElementById('introStatus');
 let storage;try{storage=window.sessionStorage;}catch{}
 let introActive=shouldPlayIntro(storage,{directLaunch:new URLSearchParams(location.search).has('dmstart')});
 let reveal=()=>{},stallTimer=0,gate;
 if(introActive){
  intro.hidden=false;frame.inert=true;frame.tabIndex=-1;
  const clearStall=()=>clearTimeout(stallTimer);
  const armStall=()=>{clearStall();stallTimer=setTimeout(()=>gate.videoUnavailable(),25000);};
  function update(s){
   skip.hidden=!s.canSkip;skip.disabled=!s.canSkip;
   status.hidden=s.ready&&!s.ended;
   if(s.ended){status.hidden=false;status.textContent='Preparing the game…';sound.hidden=true;play.hidden=true;}
  }
  gate=createIntroGate({onState:update,onRelease(reason){
   clearStall();introActive=false;intro.hidden=true;frame.inert=false;frame.removeAttribute('tabindex');
   video.pause();video.removeAttribute('src');video.load();
   if(reason!=='error')try{storage?.setItem(INTRO_SESSION_KEY,'1');}catch{}
   try{frame.contentWindow.focus();}catch{}
   reveal(reason);
  }});
  video.addEventListener('ended',()=>{clearStall();gate.videoEnded();});
  video.addEventListener('error',()=>{if(introActive){clearStall();gate.videoUnavailable();}});
  video.addEventListener('timeupdate',()=>{if(introActive&&!gate.state.ended)armStall();});
  video.addEventListener('playing',()=>{play.hidden=true;armStall();});
  skip.addEventListener('click',()=>gate.skip());
  sound.addEventListener('click',()=>{video.muted=!video.muted;sound.textContent=video.muted?'Sound off':'Sound on';sound.setAttribute('aria-label',video.muted?'Enable trailer sound':'Mute trailer');void video.play().catch(()=>{video.muted=true;sound.textContent='Sound off';});});
  play.addEventListener('click',()=>{void video.play().catch(()=>gate.videoUnavailable());});
  video.src='./assets/intro/drive-maniac-v56.mp4';video.muted=true;armStall();
  void video.play().catch(()=>{if(introActive&&!gate.state.ended){play.hidden=false;}});
 }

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
  ready(child,callback){
   if(child!==frame.contentWindow)return false;
   if(!introActive){callback('ready');return true;}
   reveal=callback;gate.gameReady();return true;
  },
  failed(child){if(child===frame.contentWindow&&introActive)gate.gameFailed();},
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
 frame.addEventListener('load',()=>{if(!introActive)try{frame.contentWindow.focus();}catch{}});
 Object.defineProperty(window,'__driveManiac',{get(){try{return frame.contentWindow.__driveManiac;}catch{return undefined;}}});
 frame.src=gameURL(location.href);
}
