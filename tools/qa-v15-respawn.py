from playwright.sync_api import sync_playwright
import json,os,math
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':411,'height':807},has_touch=True,is_mobile=True,device_scale_factor=1)
 errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 page.goto('http://127.0.0.1:4221/dist/?qa=follow&sample=32&yaw=0.7854&elev=.9&zoom=1.2&racers=1',wait_until='domcontentloaded')
 page.wait_for_function("document.body.dataset.ready==='true'",timeout=180000)
 page.wait_for_function("__driveManiac.metrics.visibleCars===1",timeout=90000)
 r=page.evaluate("""()=>{let g=__driveManiac,r=g.race,c=r.cars[0],a=g.track.samples[32],b=g.track.samples[33],t=.8,yaw=Math.atan2(b.x-a.x,b.z-a.z);Object.assign(c,{progress:32+t,distance:32+t,x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*t+1.3,yaw,roadYaw:yaw,lateral:0,vx:2*Math.sin(yaw),vz:2*Math.cos(yaw),air:false,verticalV:0,missedLandings:0});for(let k=0;k<180;k++){g.step(1);if(c.missedLandings>0)return {speed:Math.hypot(c.vx,c.vz),progress:c.progress,distance:c.distance,lap:c.lap,remaining:c.respawnFlickerUntil-r.time,events:r.events};}return {failed:true,car:c};}""")
 print('MISS',json.dumps(r),flush=True)
 assert r.get('failed')!=True and abs(r['speed'])<1e-7 and r['lap']==0 and abs(r['remaining']-.5)<1e-6
 page.wait_for_function("__driveManiac.metrics.visibleCars===0",timeout=60000)
 print('hidden at respawn',flush=True)
 page.evaluate('__driveManiac.step(4)');page.wait_for_function("__driveManiac.metrics.visibleCars===1",timeout=60000);print('visible at 4 ticks',flush=True)
 page.evaluate('__driveManiac.step(4)');page.wait_for_function("__driveManiac.metrics.visibleCars===0",timeout=60000);print('hidden at 8 ticks',flush=True)
 page.evaluate('__driveManiac.step(22)');page.wait_for_function("__driveManiac.metrics.visibleCars===1",timeout=60000)
 state=page.evaluate("()=>({remaining:__driveManiac.race.cars[0].respawnFlickerUntil-__driveManiac.race.time,visible:__driveManiac.metrics.visibleCars})")
 print('END',state,'ERRORS',errs,flush=True);assert state['remaining']<1e-6 and state['visible']==1 and not errs
 b.close()
