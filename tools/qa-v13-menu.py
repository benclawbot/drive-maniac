from playwright.sync_api import sync_playwright
import json,os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':411,'height':807},has_touch=True,is_mobile=True,device_scale_factor=1,user_agent='Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36')
 errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 def wait():page.wait_for_function("document.body.dataset.ready==='true'",timeout=180000)
 page.goto('http://127.0.0.1:4214/dist/',wait_until='domcontentloaded',timeout=120000);wait()
 state=page.evaluate("""()=>({mode:__driveManiac.mode,difficulty:__driveManiac.race.difficulty,select:document.querySelector('#difficulty').value,disabled:document.querySelector('#difficulty').disabled,racers:__driveManiac.race.cars.length})""")
 print('DEFAULT',json.dumps(state),flush=True);assert state=={'mode':'3d','difficulty':'hard','select':'hard','disabled':False,'racers':5}
 page.select_option('#graphics','low');page.locator('#start').tap(timeout=60000);page.wait_for_function("__driveManiac.race.time>0.16",timeout=160000)
 page.locator('#menuButton').tap(timeout=60000);page.wait_for_function("!document.querySelector('#menu').hidden",timeout=30000)
 before=page.evaluate("()=>({time:__driveManiac.race.time,pose:__driveManiac.race.cars.map(c=>[c.x,c.z,c.progress]),disabled:document.querySelector('#difficulty').disabled})")
 assert not before['disabled']
 page.select_option('#difficulty','expert');after=page.evaluate("""()=>({time:__driveManiac.race.time,pose:__driveManiac.race.cars.map(c=>[c.x,c.z,c.progress]),difficulty:__driveManiac.race.difficulty,mixed:__driveManiac.race.mixedDifficulty,disabled:document.querySelector('#difficulty').disabled,persist:localStorage.getItem('drive-maniac-opponent-difficulty-v13')})""")
 print('PAUSED_CHANGE',json.dumps({'before':before,'after':after}),flush=True)
 assert before['time']==after['time'] and before['pose']==after['pose'] and after['difficulty']=='expert' and after['mixed'] and not after['disabled'] and after['persist']=='expert'
 page.screenshot(path='/tmp/dm-v13-difficulty-paused.png',timeout=120000)
 page.locator('#start').tap(timeout=60000);page.wait_for_function("document.querySelector('#menu').hidden && __driveManiac.race.time > "+str(after['time']),timeout=60000)
 cdp=page.context.new_cdp_session(page);anchor={'x':200,'y':500,'id':1};cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[anchor]});cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':325,'y':500,'id':1}]});page.wait_for_timeout(250)
 v=page.evaluate("()=>({difficulty:__driveManiac.race.difficulty,time:__driveManiac.race.time,input:__driveManiac.input,joystick:__driveManiac.joystick.active})");print('RESUME',json.dumps(v),flush=True)
 assert v['difficulty']=='expert' and v['input']['agileSteering'] and v['input']['throttle']==1 and v['input']['brake']==0 and v['joystick'] and not errs
 cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 print('ERRORS',errs,flush=True);assert not errs
 b.close()
