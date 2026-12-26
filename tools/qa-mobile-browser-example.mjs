import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
const p=await browser.newPage();await p.setViewport({width:844,height:390,deviceScaleFactor:1,isMobile:true,hasTouch:true});
p.on('pageerror',e=>console.log('ERROR',e.message));
const cdp=await p.createCDPSession();let pt=null;
async function touch(type,points=[]){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
 await p.goto('http://127.0.0.1:4175/dist/',{waitUntil:'domcontentloaded',timeout:120000});
 await p.waitForFunction(()=>document.body.dataset.ready==='true',{timeout:180000});
 console.log('MODE',await p.evaluate(()=>({mode:window.__driveManiac.mode,mobile:matchMedia('(pointer:coarse)').matches,buttons:document.querySelectorAll('[data-control]').length})));
 console.log('RACERS_DEFAULT',await p.evaluate(()=>({cars:window.__driveManiac.race.cars.length,selected:document.getElementById('racers').value,sky:window.__driveManiac.scene.background.isTexture})));
 await p.select('#racers','10');console.log('RACERS_MAX',await p.evaluate(()=>({cars:window.__driveManiac.race.cars.length,total:document.getElementById('posTotal').textContent})));
 await p.select('#racers','1');console.log('SOLO',await p.evaluate(()=>({cars:window.__driveManiac.race.cars.length,button:document.getElementById('start').textContent})));
 await p.select('#racers','5');
 await p.touchscreen.tap(...await p.$eval('#start',e=>{let r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}));
 await p.waitForFunction(()=>!document.querySelector('#joystickZone').hidden,{timeout:20000});
 const anchor={x:360,y:245,id:1};await touch('touchStart',[anchor]);
 console.log('ANCHOR',await p.evaluate(()=>({active:window.__driveManiac.joystick.active,base:document.querySelector('#joystickBase').getBoundingClientRect().toJSON(),selected:getSelection().toString()})));
 // Use actual pointer movement toward a route target from the visible camera.
 // Input remains the game's browser joystick; no engine autoplay or stepping.
 async function point(){
  return p.evaluate(()=>{
   const g=window.__driveManiac,r=g.race,c=r.cars[r.playerIndex],track=g.track,speed=Math.hypot(c.vx,c.vz),ahead=Math.round(c.progress+(4+speed*.33)*track.n/track.length),q=track.samples[(ahead+track.n)%track.n],cam=g.camera;
   const a=cam?Math.atan2(cam.position.x-c.x,cam.position.z-c.z):0;
   // Camera lead shifts apparent center slightly; use real camera right/up basis.
   let wx=q.x-c.x,wz=q.z-c.z;
   let m=Math.hypot(wx,wz)||1;wx/=m;wz/=m;
   let dx=cam?wx*cam.matrixWorld.elements[0]+wz*cam.matrixWorld.elements[2]:wx;
   let dy=cam?-(wx*cam.matrixWorld.elements[4]+wz*cam.matrixWorld.elements[6]):wz;
   m=Math.hypot(dx,dy)||1;return {x:360+dx/m*44,y:245+dy/m*44,id:1};
  });
 }
 let timeline=[];let begin=Date.now();for(let i=0;i<350&&Date.now()-begin<125000;i++){
  pt=await point();await touch('touchMove',[pt]);await delay(220);
  if(i%8===0)timeline.push(await p.evaluate(()=>{const g=window.__driveManiac,c=g.race.cars[0];return {t:g.race.time,speed:Math.hypot(c.vx,c.vz)*3.6,progress:c.progress,steer:g.input.steer,throttle:g.input.throttle,brake:g.input.brake,selected:getSelection().toString()}}));
 if(await p.evaluate(()=>window.__driveManiac.race.time>6))break;
 }
 console.log('DRIVE',JSON.stringify(timeline));
 await p.screenshot({path:'/tmp/Drive-Maniac-mobile-joystick-final.png'});
 await touch('touchEnd',[]);await delay(350);
 console.log('RELEASE',await p.evaluate(()=>({active:window.__driveManiac.joystick.active,baseHidden:document.getElementById('joystickBase').hidden,input:window.__driveManiac.input,selected:getSelection().toString()})));
 // Long press and release at the right side of the screen must not select text.
 await touch('touchStart',[{x:755,y:270,id:2}]);await delay(850);await touch('touchEnd',[]);
 console.log('LONG_PRESS',await p.evaluate(()=>getSelection().toString()));
 // Two-finger pinch: camera change while joystick neutral.
 await touch('touchStart',[{x:210,y:240,id:3}]);await touch('touchStart',[{x:210,y:240,id:3},{x:530,y:240,id:4}]);await touch('touchMove',[{x:180,y:230,id:3},{x:570,y:250,id:4}]);await delay(130);
 console.log('PINCH',await p.evaluate(()=>({active:window.__driveManiac.joystick.active,hidden:document.getElementById('joystickBase').hidden})));
 await touch('touchEnd',[]);await p.touchscreen.tap(...await p.$eval('#menuButton',e=>{let r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}));
 console.log('PAUSE',await p.evaluate(()=>({menu:!document.getElementById('menu').hidden,zoneHidden:document.getElementById('joystickZone').hidden})));
}finally{await browser.close();}
