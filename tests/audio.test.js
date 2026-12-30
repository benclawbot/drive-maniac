import test from 'node:test';
import assert from 'node:assert/strict';
import {createDrivetrain,stepDrivetrain,firingFrequency,GEAR_TOPS,IDLE_RPM,REDLINE_RPM} from '../src/engine-model.js';
import {SONGS,STEPS,songBars,barInfo,stepEvents,midiHz} from '../src/music.js';
import {makeAudio,proximityGain} from '../src/race-audio.js';
import {MAX_DRIVE_SPEED} from '../src/physics.js';

test('drivetrain climbs through every gear and back down within the rev range',()=>{
 const d=createDrivetrain(),up=[],down=[];
 for(let i=0;i<=900;i++){const s=stepDrivetrain(d,{speed:MAX_DRIVE_SPEED*i/900,throttle:1});if(s)up.push(s);assert.ok(d.rpm>=IDLE_RPM&&d.rpm<=REDLINE_RPM);}
 assert.deepEqual(up,[1,1,1,1,1]);assert.equal(d.gear,GEAR_TOPS.length-1);
 for(let i=900;i>=0;i--){const s=stepDrivetrain(d,{speed:MAX_DRIVE_SPEED*i/900});if(s)down.push(s);}
 assert.equal(d.gear,0);assert.deepEqual(down,[-1,-1,-1,-1,-1]);
});
test('gear changes do not hunt at a steady speed',()=>{
 for(let speed=0;speed<=28;speed+=.1){const d=createDrivetrain();let shifts=0;for(let i=0;i<240;i++)shifts+=Math.abs(stepDrivetrain(d,{speed,throttle:.6}));let late=0;for(let i=0;i<120;i++)late+=Math.abs(stepDrivetrain(d,{speed,throttle:.6}));assert.equal(late,0,'hunting at '+speed);}
});
test('revving on the grid raises engine pitch without engaging a gear',()=>{
 const d=createDrivetrain();for(let i=0;i<60;i++)stepDrivetrain(d,{neutral:true,throttle:1});
 assert.ok(d.rpm>6000);assert.equal(d.gear,0);assert.ok(firingFrequency(d.rpm)>300);
});
test('songs loop for ever with notes in an audible range',()=>{
 for(const song of Object.values(SONGS)){
  for(let step=0;step<songBars(song)*STEPS*3;step++)for(const e of stepEvents(song,step,1))if(e.midi!==undefined){const hz=midiHz(e.midi);assert.ok(hz>35&&hz<3000,song.title+' '+e.type+' '+hz);assert.ok(e.length>0);}
  assert.ok(barInfo(song,songBars(song)*5+3).chord);
 }
 assert.equal(barInfo(SONGS.race,songBars(SONGS.race)).section,SONGS.race.sections[1],'race loop skips the intro');
});
test('final lap adds a musical layer',()=>{
 const count=i=>Array.from({length:128},(_,s)=>stepEvents(SONGS.race,64+s,i).length).reduce((a,b)=>a+b,0);
 assert.ok(count(1)>count(0));
});
test('audio is inert and safe where Web Audio is unavailable',async()=>{
 const a=makeAudio();assert.equal(await a.prepare(),false);a.unlock();a.start();a.update({vx:1,vz:0},{},'sun');a.event({kind:'lap',id:0,lap:1},0);a.hit(5);a.countdown(3);a.pause();a.menu();a.finish(1);
 assert.equal(a.state.unlocked,false);assert.equal(proximityGain(100,40),0);assert.equal(proximityGain(0,40),1);
});

import {mapTransform} from '../src/race-hud.js';
test('minimap keeps the whole circuit inside its canvas',()=>{
 const samples=[{x:-50,z:-30},{x:45,z:35},{x:0,z:0}],project=mapTransform(samples,300,16);
 for(const p of samples)for(const v of project(p.x,p.z))assert.ok(v>=16-1e-9&&v<=284+1e-9);
});
