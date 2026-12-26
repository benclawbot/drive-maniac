from playwright.sync_api import sync_playwright
import json,math,os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':411,'height':911},has_touch=True,is_mobile=True,device_scale_factor=1,user_agent='Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')
 errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 page.add_init_script("""(()=>{window.orientationCalls={fullscreen:0,lock:0,unlock:0};const proto=Element.prototype,req=proto.requestFullscreen;if(req)proto.requestFullscreen=function(...a){window.orientationCalls.fullscreen++;return req.apply(this,a)};const s=ScreenOrientation.prototype;for(const key of ['lock','unlock']){const fn=s[key];if(fn)s[key]=function(...a){window.orientationCalls[key]++;return fn.apply(this,a)}}})()""")
 cdp=page.context.new_cdp_session(page)
 def size(w,h):
  page.set_viewport_size({'width':w,'height':h})
  cdp.send('Emulation.setDeviceMetricsOverride',{'width':w,'height':h,'deviceScaleFactor':1,'mobile':True,'screenWidth':w,'screenHeight':h,'screenOrientation':{'type':'portraitPrimary' if h>=w else 'landscapePrimary','angle':0 if h>=w else 90}})
  page.wait_for_function(f"window.__driveManiac?.viewport.width==={w} && window.__driveManiac?.viewport.height==={h}",timeout=60000)
  page.wait_for_timeout(120)
 def state(label):
  s=page.evaluate("""()=>{const g=window.__driveManiac,m=document.querySelector('#menu'),p=document.querySelector('.menu-panel'),r=m.getBoundingClientRect(),visible=id=>{const x=document.querySelector(id);const q=x.getBoundingClientRect();return q.width>0&&q.height>0&&q.left>=r.left-1&&q.right<=r.right+1&&q.top>=r.top-1&&q.bottom<=r.bottom+1};return {mode:g.mode,orientation:screen.orientation?.type,viewport:g.viewport,aspect:g.camera?.aspect,menu:!m.hidden,menuWidth:m.clientWidth,panelWidth:p.getBoundingClientRect().width,menuOverflowX:m.scrollWidth-m.clientWidth,menuOverflowY:m.scrollHeight-m.clientHeight,allCore:['#start','#difficulty','#graphics','#weather','#racers'].every(visible),startVisible:visible('#start'),fullscreenButton:!document.querySelector('#full').hidden&&getComputedStyle(document.querySelector('#full')).display!=='none',difficulty:document.querySelector('#difficulty').value,racers:document.querySelector('#racers').value,fullscreen:!!document.fullscreenElement,calls:{...window.orientationCalls},time:g.race.time}}""")
  print(label,json.dumps(s),flush=True)
  assert s['mode']=='3d' and s['viewport']['handheld'] and s['calls']['fullscreen']==0 and s['calls']['lock']==0 and not s['fullscreen']
  assert abs(s['aspect']-s['viewport']['aspect'])<.0001
  if s['menu']:assert s['menuOverflowX']<=1 and not s['fullscreenButton'] and s['startVisible']
  return s
 page.goto(os.environ.get('DRIVE_MANIAC_URL','http://127.0.0.1:4189/dist/'),wait_until='domcontentloaded',timeout=120000)
 page.wait_for_function("document.body.dataset.ready==='true'",timeout=180000)
 size(411,911);a=state('portrait menu');assert a['allCore'] and a['menu']
 page.screenshot(path='/tmp/DM-V11-menu-portrait.png',timeout=120000)
 size(844,390);a=state('landscape menu');assert a['allCore'] and a['menu']
 page.screenshot(path='/tmp/DM-V11-menu-landscape.png',timeout=120000)
 page.select_option('#difficulty','hard');page.select_option('#racers','3');page.select_option('#graphics','low')
 size(640,360);a=state('short landscape menu');assert a['allCore']
 size(320,568);a=state('compact portrait menu');assert a['menu'];page.locator('#racers').scroll_into_view_if_needed();assert page.locator('#racers').is_visible()
 size(411,911);a=state('returned portrait');assert a['difficulty']=='hard' and a['racers']=='3'
 page.locator('#start').tap(timeout=60000);page.wait_for_function("document.querySelector('#menu').hidden&&!document.querySelector('#joystickZone').hidden",timeout=30000)
 a=state('started portrait');assert not a['menu']
 page.wait_for_function("__driveManiac.race.time>0.12",timeout=120000)
 size(844,390);a=state('running landscape');assert not a['menu'] and a['time']>0
 page.locator('#menuButton').tap(timeout=60000);page.wait_for_function("!document.querySelector('#menu').hidden",timeout=30000)
 a=state('paused landscape menu');assert a['allCore'] and a['menu']
 size(411,911);a=state('paused portrait menu');assert a['allCore'] and a['menu']
 page.locator('#start').tap(timeout=60000);page.wait_for_function("document.querySelector('#menu').hidden",timeout=30000)
 a=state('resumed portrait race');assert not a['menu'];page.screenshot(path='/tmp/DM-V11-race-portrait.png',timeout=120000)
 print('ERRORS',errs,flush=True);assert not errs
 b.close()
