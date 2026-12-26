from playwright.sync_api import sync_playwright
import os, json
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1100,'height':740})
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 page.goto('http://127.0.0.1:8769/?qa=follow&sample=982&yaw=4.2&elev=1.03&zoom=1.5&racers=1&frames=12',timeout=120000)
 page.wait_for_function("document.body.dataset.ready==='true' && __driveManiac.mode==='3d'",timeout=120000)
 page.wait_for_function("__driveManiac.metrics.visibleCars===1",timeout=90000)
 page.wait_for_timeout(2500)
 v=page.evaluate("""()=>{let g=__driveManiac;const ramps=[],old=[];g.scene.traverse(o=>{if(o.name.includes('asphalt launch deck')||o.name.includes('asphalt receiving deck'))ramps.push(o.name);if(/Checkered[_ ]starting[_ ]line/i.test(o.name)&&o.visible)old.push(o.name);});return {ramps,old,mode:g.mode,triangles:g.metrics.triangles,draws:g.metrics.calls};}""")
 assert len(v['ramps'])==2 and not v['old'],v
 print('RENDER',json.dumps(v),flush=True)
 page.screenshot(path='/tmp/dm-v16-final-gap.png')
 result=page.evaluate("""async()=>{const m=await import('/race-engine.js'),g=__driveManiac,r=g.race,c=r.cars[0];let records=[];for(const speed of [4,18,26.4]){let p=m.RAMP.end-.12,q=m.routePose(g.track,p);Object.assign(c,q,{progress:p,distance:p-m.START_LINE,maxForward:p-m.START_LINE,lap:0,lateral:0,y:q.y+m.rampElevation(p),vx:Math.sin(q.yaw)*speed,vz:Math.cos(q.yaw)*speed,air:false,jumpActive:false,verticalV:0,missedLandings:0,landings:0,respawnFlickerUntil:0});let hit=false;for(let n=0;n<300;n++){m.stepRace(r,{noReverse:true});if(r.events.some(e=>e.kind==='landing'||e.kind==='jump-miss')){records.push({speed,event:r.events.find(e=>e.kind==='landing'||e.kind==='jump-miss'),remaining:c.respawnFlickerUntil-r.time,resultSpeed:Math.hypot(c.vx,c.vz),progress:c.progress});hit=true;break;}}if(!hit)throw Error('no landing '+speed);}return records;}""")
 print('SIM',json.dumps(result),flush=True)
 assert result[0]['event']['kind']=='jump-miss' and result[0]['resultSpeed']==0 and abs(result[0]['remaining']-.5)<1e-8
 assert all(r['event']['kind']=='landing' for r in result[1:])
 assert not errors,errors
 b.close()
