import test from 'node:test';
import assert from 'node:assert/strict';
import {circuitLaunchURL,readCircuitLaunch,clearCircuitLaunch} from '../src/circuit-launch.js';
import {championshipStageURL} from '../src/championship.js';
test('explicit map Load carries one-shot launch settings; clearing restores regular menu link',()=>{
 const url=circuitLaunchURL('https://game.test/?v=32&track=cascade&qa=follow&cup=old&round=1','vineyard',{weather:'rain',graphics:'low',cornerAssist:true});
 assert.deepEqual(readCircuitLaunch(url,'vineyard'),{weather:'rain',graphics:'low',cornerAssist:true,autoThrottle:false});
 assert.equal(new URL(url).searchParams.has('cup'),false);
 const cleaned=clearCircuitLaunch(url);
 assert.equal(new URL(cleaned).searchParams.get('track'),'vineyard');
 assert.equal(new URL(cleaned).searchParams.get('v'),'32');
 assert.equal(readCircuitLaunch(cleaned,'vineyard'),null,'refresh must remain menu');
});
test('regular links, invalid route fallback and QA do not unexpectedly start',()=>{
 assert.equal(readCircuitLaunch('https://game.test/?track=neon','neon'),null);
 assert.equal(readCircuitLaunch('https://game.test/?track=invalid&dmstart=1','cascade'),null);
 assert.equal(readCircuitLaunch('https://game.test/?track=neon&qa=follow&dmstart=1','neon'),null);
 assert.equal(readCircuitLaunch('https://game.test/?track=neon&cup=invalid&dmstart=1','neon',{validCup:false}),null);
});
test('championship uses locked settings and preserves round/session; editor Load autobegins too',()=>{
 const u=championshipStageURL({trackId:'alpine',sessionId:'round-session',round:2},'https://game.test/?v=32');
 const url=circuitLaunchURL(u,'alpine',{championship:true,weather:'sun',graphics:'high'});
 assert.equal(new URL(url).searchParams.get('cup'),'round-session');
 assert.equal(new URL(url).searchParams.get('round'),'2');
 assert.equal(readCircuitLaunch(url,'alpine').weather,null);
 assert.equal(readCircuitLaunch(url,'alpine').graphics,'high');
 assert.equal(readCircuitLaunch(circuitLaunchURL('https://game.test/','custom-1234'),'custom-1234').cornerAssist,false);
});
