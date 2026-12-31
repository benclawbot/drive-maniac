import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createFullscreenController,isHandheld,releaseOrientation,enforceFullscreenPolicy,viewportSize,changedOrientation,observeViewport} from '../src/orientation-policy.js';
test('mobile fullscreen policy covers Android UA, touch pointer and iPad desktop UA',()=>{
 assert.ok(isHandheld({userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36'},false));
 assert.ok(isHandheld({userAgentData:{mobile:true}},false));assert.ok(isHandheld({},true));
 assert.ok(isHandheld({platform:'MacIntel',maxTouchPoints:5},false));
 assert.equal(isHandheld({platform:'Win32',maxTouchPoints:0},false),false);
});
test('handheld startup and race start unlock orientation without forcing native fullscreen or exit',async()=>{
 let calls={unlock:0,exit:0,request:0};
 const screen={orientation:{unlock(){calls.unlock++}}};
 const doc={fullscreenElement:{},documentElement:{async requestFullscreen(){calls.request++}},async exitFullscreen(){calls.exit++;this.fullscreenElement=null;}};
 await enforceFullscreenPolicy(doc,screen,true,true);await enforceFullscreenPolicy(doc,screen,true,true);
 assert.deepEqual(calls,{unlock:4,exit:0,request:0});
});
test('desktop still requests fullscreen while orientation remains unlocked',async()=>{
 let requested=0,unlock=0;const screen={orientation:{unlock(){unlock++}}},doc={documentElement:{async requestFullscreen(){requested++}}};
 await enforceFullscreenPolicy(doc,screen,false,true);
 assert.equal(requested,1);assert.equal(unlock,2);
});
test('orientation unlock is resilient to unsupported/denied APIs',()=>{
 assert.doesNotThrow(()=>releaseOrientation(undefined));
 assert.doesNotThrow(()=>releaseOrientation({orientation:{unlock(){throw new Error('unsupported');}},mozUnlockOrientation(){throw new Error('denied');}}));
});
test('viewport uses real layout not stale screen orientation or stale innerWidth',()=>{
 const win={innerWidth:900,innerHeight:400,screen:{orientation:{type:'landscape-primary'}}};
 const doc={body:{getBoundingClientRect:()=>({width:411,height:911})}};
 const a=viewportSize(win,doc);assert.deepEqual(a,{width:411,height:911,aspect:411/911,portrait:true});
 doc.body.getBoundingClientRect=()=>({width:844,height:390});
 const b=viewportSize(win,doc);assert.equal(b.aspect,844/390);assert.equal(changedOrientation(a,b),true);
});
test('installed manifest explicitly permits any orientation and avoids fullscreen launch mode',()=>{
 const m=JSON.parse(fs.readFileSync(new URL('../dist/manifest.webmanifest',import.meta.url)));
 assert.equal(m.orientation,'any');assert.equal(m.display,'standalone');
 const html=fs.readFileSync(new URL('../dist/game.html',import.meta.url),'utf8');
 assert.ok(html.includes('manifest.webmanifest?v=11'));
 assert.ok(html.includes('class="menu-intro"')&&html.includes('class="menu-settings"'));
 assert.ok(html.includes('@media (orientation:portrait)')&&html.includes('@media (orientation:landscape)'));
 const main=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.ok(!main.includes('requestFullscreen(')&&!main.includes('orientation.lock('));
 assert.ok(main.includes('renderer.setSize(viewBox.width,viewBox.height,false)'));
});
test('observer responds to CSS box resizing, visual viewport, orientation and fullscreen events',()=>{
 const make=()=>({handlers:new Map(),addEventListener(n,f){this.handlers.set(n,f)},removeEventListener(n){this.handlers.delete(n)}});
 const win=make(),doc=make(),vv=make(),orientation=make();let f,rect={width:390,height:844},changes=[],unlocks=0;
 const observer=class{constructor(cb){this.cb=cb;}observe(){}disconnect(){}};
 Object.assign(win,{screen:{orientation:Object.assign(orientation,{unlock(){unlocks++}})},visualViewport:vv,ResizeObserver:observer,requestAnimationFrame(cb){f=cb;return 1},cancelAnimationFrame(){},setTimeout(){return 1},clearTimeout(){}});
 doc.body={getBoundingClientRect:()=>rect};const stop=observeViewport(win,doc,v=>changes.push(v),true);f();
 rect={width:844,height:390};vv.handlers.get('resize')();f();
 assert.equal(changes[0].portrait,true);assert.equal(changes[1].portrait,false);
 assert.ok(unlocks>=1);orientation.handlers.get('change')();f();assert.ok(changes.length>=3);stop();
});

function fullscreenFixture({handheld=false,deny=false,already=false,active=true,unsupported=false,storage=null,autoHandheld=false}={}){
 const handlers=new Map(),requests=[],doc={
  fullscreenElement:already?{}:null,documentElement:{},fullscreenEnabled:true,
  addEventListener(name,fn,opts){assert.equal(opts.capture,true);handlers.set(name,fn);},
  removeEventListener(name,fn,capture){assert.equal(capture,true);if(handlers.get(name)===fn)handlers.delete(name);},
  async exitFullscreen(){this.fullscreenElement=null;}
 },win={navigator:{userActivation:{isActive:active}},screen:{orientation:{unlock(){}}},sessionStorage:storage};
 if(!unsupported)doc.documentElement.requestFullscreen=function(opts){requests.push({target:this,opts});if(deny)return Promise.reject(new Error('Denied'));doc.fullscreenElement=this;return Promise.resolve();};
 const c=createFullscreenController(doc,win,handheld,{autoHandheld});
 const dispatch=(type,fields={})=>handlers.get(type)?.({type,isTrusted:true,button:0,...fields});
 return {c,doc,win,handlers,requests,dispatch};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
test('desktop automatically attempts once on first eligible trusted gesture and explicitly re-enters after Escape',async()=>{
 const {c,doc,win,requests,dispatch,handlers}=fullscreenFixture();
 assert.equal(requests.length,0);assert.equal(c.attempted,false);
 dispatch('click',{isTrusted:false});dispatch('keydown',{key:'Escape'});dispatch('pointerdown',{button:2});dispatch('pointerdown',{pointerType:'touch'});
 assert.equal(requests.length,0,'no synthetic or non-activating gesture');
 win.navigator.userActivation.isActive=false;dispatch('pointerup');assert.equal(requests.length,0);
 win.navigator.userActivation.isActive=true;dispatch('pointerdown',{pointerType:'mouse'});
 assert.equal(requests.length,1,'request is synchronous to gesture');assert.equal(c.fullscreen,true);assert.equal(c.attempted,true);assert.equal([...handlers.keys()].filter(n=>!n.endsWith('fullscreenchange')).length,0);
 assert.equal(requests[0].target,doc.documentElement);assert.deepEqual(requests[0].opts,{navigationUI:'hide'});
 await tick();doc.fullscreenElement=null;dispatch('click');dispatch('keydown',{key:'Enter'});assert.equal(requests.length,1,'never automatically re-enter after exit');
 assert.equal(await c.request(),true);assert.equal(requests.length,2);
 c.dispose();assert.equal([...handlers.keys()].filter(n=>!n.endsWith('fullscreenchange')).length,0);
});
test('denied/unsupported browser fullscreen has no automatic retries or unhandled errors; explicit retry works',async()=>{
 const a=fullscreenFixture({deny:true});
 a.dispatch('keydown',{key:'Enter'});assert.equal(a.requests.length,1);await tick();
 assert.equal(a.c.fullscreen,false);assert.equal([...a.handlers.keys()].filter(n=>!n.endsWith('fullscreenchange')).length,0);a.dispatch('click');assert.equal(a.requests.length,1);
 assert.equal(await a.c.request(),false);assert.equal(a.requests.length,2);
 const b=fullscreenFixture({unsupported:true});b.dispatch('click');await tick();assert.equal(b.c.attempted,true);assert.equal(await b.c.request(),false);
});
test('handheld controller never auto-enters but supports explicit toggle while leaving orientation unlocked',async()=>{
 const {c,doc,requests,handlers,dispatch}=fullscreenFixture({handheld:true});
 assert.equal([...handlers.keys()].filter(n=>!n.endsWith('fullscreenchange')).length,0);
 dispatch('click');assert.equal(requests.length,0);
 assert.equal(await c.toggle(),true);assert.equal(c.fullscreen,true);assert.equal(requests.length,1);
 assert.equal(await c.toggle(),true);assert.equal(doc.fullscreenElement,null);assert.equal(requests.length,1);
});
test('initial fullscreen and explicit button never issue duplicate requests',async()=>{
 const a=fullscreenFixture({already:true});assert.equal([...a.handlers.keys()].filter(n=>!n.endsWith('fullscreenchange')).length,0);assert.equal(await a.c.request(),true);assert.equal(a.requests.length,0);
 const b=fullscreenFixture();b.dispatch('pointerdown',{pointerType:'mouse'});assert.equal(await b.c.request(),true);assert.equal(b.requests.length,1);
});

test('explicit fullscreen gestures and F skip capture-time automatic entry; subscribe reflects fullscreen state',async()=>{
 const {c,requests,dispatch}=fullscreenFixture(),states=[];c.subscribe(s=>states.push(s));
 dispatch('pointerdown',{pointerType:'mouse',target:{closest:()=>true}});
 dispatch('keydown',{code:'KeyF',key:'f'});assert.equal(requests.length,0);
 assert.equal(await c.toggle(),true);assert.equal(states.at(-1).fullscreen,true);assert.equal(requests.length,1);
 assert.equal(await c.toggle(),true);assert.equal(states.at(-1).fullscreen,false);
 dispatch('click');assert.equal(requests.length,1);
});
test('track navigation preserves default intent while explicit exit and Escape persist until next manual entry',async()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const a=fullscreenFixture({storage});a.dispatch('click');await tick();a.c.prepareNavigation();
 a.doc.fullscreenElement=null;a.dispatch('fullscreenchange');assert.equal(a.c.preferred,true);
 const b=fullscreenFixture({storage});assert.equal(b.c.attempted,false);b.dispatch('click');await tick();assert.equal(b.c.fullscreen,true);
 b.doc.fullscreenElement=null;b.dispatch('fullscreenchange');assert.equal(b.c.preferred,false);
 const c=fullscreenFixture({storage});c.dispatch('click');assert.equal(c.requests.length,0);assert.equal(c.c.preferred,false);
 await c.c.toggle();assert.equal(c.c.preferred,true);
 await c.c.toggle();assert.equal(c.c.preferred,false);
 const d=fullscreenFixture({storage});assert.equal(d.c.preferred,false);d.dispatch('click');assert.equal(d.requests.length,0);
});
test('HUD and menu both expose labeled native fullscreen buttons, no mobile hide rule',()=>{
 const html=fs.readFileSync(new URL('../dist/game.html',import.meta.url),'utf8');assert.match(html,/id="fullRace" data-fullscreen-toggle.*aria-label="Enter fullscreen"/);assert.match(html,/id="full" data-fullscreen-toggle/);assert.doesNotMatch(html,/body\[data-handheld="true"\] #full\{display:none/);
 const main=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');assert.match(main,/function navigateToCircuit\(url,name\)\{fullscreenController\?\.prepareNavigation/);assert.match(main,/fullRace'\)\.onclick=fullscreen/);
});
test('persistent fullscreen owner accepts gestures from replaceable race documents',async()=>{
 const {c,doc,requests,handlers}=fullscreenFixture();
 const child=()=>{const listeners=new Map();return {listeners,addEventListener(name,fn){listeners.set(name,fn)},removeEventListener(name,fn){if(listeners.get(name)===fn)listeners.delete(name)}}};
 const first=child(),disconnect=c.connectDocument(first);
 first.listeners.get('click')({type:'click',isTrusted:true,button:0});await tick();
 assert.equal(requests.length,1);assert.equal(doc.fullscreenElement,doc.documentElement);
 disconnect();assert.equal(first.listeners.size,0);
 const second=child(),detach=c.connectDocument(second);
 assert.equal(c.fullscreen,true);assert.equal(c.preferred,true);assert.equal(requests.length,1);assert.equal(second.listeners.size,0);
 await c.toggle();assert.equal(c.fullscreen,false);assert.equal(c.preferred,false);
 detach();const third=child();c.connectDocument(third);assert.equal(third.listeners.size,0);
 await c.toggle();assert.equal(c.fullscreen,true);assert.equal(requests.length,2);
 c.dispose();assert.equal(handlers.size,0);
});
test('public entry uses a permanent fullscreen document with only race-frame navigation',()=>{
 const root=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 const host=fs.readFileSync(new URL('../src/fullscreen-shell.js',import.meta.url),'utf8');
 const game=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
 assert.match(root,/<iframe id="raceFrame".*allow="fullscreen; gamepad; autoplay"/);
 assert.match(host,/createFullscreenController\(document,window/);
 assert.match(host,/frame\.contentWindow\.location\.replace\(url\)/);
 assert.match(host,/history\.pushState\(null,'',shellURL\(url\)\)/);
 assert.match(game,/fullscreenHost\?\.connect\(window\)/);
 assert.match(game,/if\(!fullscreenHost\?\.navigate\(window,url\)\)location\.assign\(url\)/);
 assert.match(game,/if\(!fullscreenHost\?\.navigate\(window,u\.href\)\)location\.assign\(u\.href\)/);
 assert.match(game,/fullscreenHost\?\.replaceURL\(window,url\)/);
});

test('public mobile fullscreen defaults on at the first eligible touch gesture without orientation locking',async()=>{
 const {c,requests,dispatch}=fullscreenFixture({handheld:true,autoHandheld:true});
 dispatch('pointerdown',{pointerType:'touch'});assert.equal(requests.length,0);
 dispatch('pointerup',{pointerType:'touch'});await tick();assert.equal(c.fullscreen,true);assert.equal(requests.length,1);
 await c.exit();dispatch('click');assert.equal(requests.length,1);assert.equal(c.preferred,false);
});
