import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {isHandheld,releaseOrientation,enforceFullscreenPolicy,viewportSize,changedOrientation,observeViewport} from '../src/orientation-policy.js';
test('mobile fullscreen policy covers Android UA, touch pointer and iPad desktop UA',()=>{
 assert.ok(isHandheld({userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537.36'},false));
 assert.ok(isHandheld({userAgentData:{mobile:true}},false));assert.ok(isHandheld({},true));
 assert.ok(isHandheld({platform:'MacIntel',maxTouchPoints:5},false));
 assert.equal(isHandheld({platform:'Win32',maxTouchPoints:0},false),false);
});
test('handheld startup and race start unlock orientation but never request native fullscreen',async()=>{
 let calls={unlock:0,exit:0,request:0};
 const screen={orientation:{unlock(){calls.unlock++}}};
 const doc={fullscreenElement:{},documentElement:{async requestFullscreen(){calls.request++}},async exitFullscreen(){calls.exit++;this.fullscreenElement=null;}};
 await enforceFullscreenPolicy(doc,screen,true,true);await enforceFullscreenPolicy(doc,screen,true,true);
 assert.deepEqual(calls,{unlock:4,exit:1,request:0});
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
 const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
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
