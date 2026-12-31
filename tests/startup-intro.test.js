import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createIntroGate,shouldPlayIntro,INTRO_SESSION_KEY} from '../src/startup-intro.js';
test('Skip stays hidden and cannot release until the game reports fully ready',()=>{
 const events=[],g=createIntroGate({onRelease:reason=>events.push(reason)});
 assert.equal(g.state.canSkip,false);assert.equal(g.skip(),false);
 g.gameReady();assert.equal(g.state.canSkip,true);assert.equal(g.skip(),true);
 g.videoEnded();g.gameReady();assert.deepEqual(events,['skip']);
});
test('video ends first: continue loading, release automatically when real readiness arrives',()=>{
 const events=[],g=createIntroGate({onRelease:reason=>events.push(reason)});
 g.videoEnded();assert.equal(g.state.released,false);assert.equal(g.state.canSkip,false);
 g.gameReady();assert.equal(g.state.released,true);assert.deepEqual(events,['ended']);
});
test('game loads first: remain on trailer until natural end or Skip',()=>{
 const events=[],g=createIntroGate({onRelease:reason=>events.push(reason)});
 g.gameReady();assert.equal(g.state.released,false);assert.equal(g.state.canSkip,true);
 g.videoEnded();assert.deepEqual(events,['ended']);
});
test('unsupported or failed video waits for game without blocking startup',()=>{
 const events=[],g=createIntroGate({onRelease:r=>events.push(r)});
 g.videoUnavailable();assert.equal(g.state.released,false);g.gameReady();
 assert.deepEqual(events,['ended']);
 const h=createIntroGate({onRelease:r=>events.push(r)});h.gameFailed();assert.deepEqual(events,['ended','error']);
});
test('intro only for first session launch, never route reload, direct start or QA',()=>{
 assert.equal(shouldPlayIntro(null),true);
 const storage={getItem:key=>key===INTRO_SESSION_KEY?'1':null};
 assert.equal(shouldPlayIntro(storage),false);assert.equal(shouldPlayIntro(null,{directLaunch:true}),false);assert.equal(shouldPlayIntro(null,{qa:true}),false);
});
test('actual shell binds the gate and starts rendering only after initialization',()=>{
 const root=fs.readFileSync('dist/index.html','utf8'),shell=fs.readFileSync('src/fullscreen-shell.js','utf8'),main=fs.readFileSync('src/main.js','utf8');
 assert.match(root,/id="introSkip" hidden disabled/);assert.match(root,/object-fit:contain/);
 assert.match(shell,/frame\.inert=true/);assert.match(shell,/skip\.hidden=!s\.canSkip/);assert.match(shell,/video\.src='\.\/assets\/intro\/drive-maniac-v56\.mp4'/);
 assert.match(main,/document\.body\.dataset\.ready='true';\s+const present=reason/);assert.match(main,/fullscreenHost\?\.ready\(window,present\)/);
 assert.ok(fs.statSync('assets/intro/drive-maniac-v56.mp4').size<25*1024*1024);
});

test('startup trailer is audible by default and uses one trusted launch gesture for fullscreen',()=>{
 const root=fs.readFileSync('dist/index.html','utf8'),shell=fs.readFileSync('src/fullscreen-shell.js','utf8'),game=fs.readFileSync('src/main.js','utf8');
 assert.doesNotMatch(root,/<video[^>]*\bmuted\b/);assert.doesNotMatch(shell,/video\.muted=true/);
 assert.match(shell,/video\.muted=false;video\.volume=1/);assert.match(shell,/autoHandheld:true/);
 assert.match(shell,/NotAllowedError/);assert.match(root,/id="introPlay" data-fullscreen-toggle/);
 assert.match(shell,/attemptPlayback\(\);\}enterPreferredFullscreen\(\)/);assert.match(game,/reason==='skip'\|\|reason==='ended'/);
});
