import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
try{
 const p=await b.newPage(); await p.setViewport({width:1920,height:1080,deviceScaleFactor:1});p.on('console',m=>console.log(m.type(),m.text().slice(0,400)));p.on('pageerror',e=>console.log('ERROR',e.message));
 await p.goto('http://127.0.0.1:4174/'+(process.argv[3]||''),{waitUntil:'domcontentloaded',timeout:120000});
 await p.waitForFunction(()=>document.body.dataset.ready,{timeout:180000});
 console.log('MODE',await p.evaluate(()=>({ready:document.body.dataset.ready,mode:window.__driveManiac?.mode})));
 await p.evaluate(()=>{document.getElementById('menu').hidden=true;});
 await p.waitForFunction(()=>document.body.dataset.qaDone==='true',{timeout:180000});
 await p.screenshot({path:process.argv[2]||'/tmp/dm-baseline.png'});
 console.log(JSON.stringify(await p.evaluate(()=>{let r=window.__driveManiac?.renderer;return {mode:window.__driveManiac?.mode,fps:document.getElementById('fps').textContent,render:r?.info.render,gl:r?.getContext().getParameter(r.getContext().RENDERER),metrics:window.__driveManiac?.metrics}})));
}finally{await b.close();}
