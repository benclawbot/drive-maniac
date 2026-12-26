from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops,ImageStat
import os,base64,json
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':411,'height':807},has_touch=True,is_mobile=True,device_scale_factor=1,user_agent='Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36')
 errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 page.goto('http://127.0.0.1:4215/dist/',wait_until='domcontentloaded',timeout=120000)
 page.wait_for_function("document.body.dataset.ready==='true'",timeout=180000)
 assert page.evaluate("__driveManiac.mode")=='3d'
 assert page.locator('#overview,#recover,.controls-help').count()==0
 page.select_option('#graphics','low')
 page.locator('#tiltSettings').tap(timeout=60000)
 page.wait_for_function("!document.querySelector('#tiltPanel').hidden && document.querySelector('#tiltPreview').height===203",timeout=60000)
 def sample(name):
  page.wait_for_timeout(1300)
  data=page.evaluate("document.querySelector('#tiltPreview').toDataURL('image/png').split(',')[1]")
  path='/tmp/dm-v14-'+name+'.png';open(path,'wb').write(base64.b64decode(data));im=Image.open(path).convert('RGB')
  assert max(ImageStat.Stat(im).stddev)>8,(name,ImageStat.Stat(im).stddev)
  print(name,im.size,ImageStat.Stat(im).stddev,flush=True)
  return im
 orig=sample('original')
 page.locator('#tiltShift').check();page.locator('#tiltBlur').fill('28');page.locator('#tiltRadius').fill('20');page.locator('#tiltFeather').fill('12')
 lin=sample('linear');assert ImageStat.Stat(ImageChops.difference(orig,lin)).mean[0]>0.25
 page.locator('#tiltCompare').tap();assert page.evaluate('__driveManiac.tilt.comparing');sample('compare')
 page.locator('#tiltCompare').tap()
 page.select_option('#tiltType','radial');rad=sample('radial')
 assert ImageStat.Stat(ImageChops.difference(lin,rad)).mean[0]>0.5
 page.select_option('#tiltType','optical');sample('optical')
 page.select_option('#tiltType','linear');page.locator('#tiltAngle').fill('24');sample('angle')
 page.screenshot(path='/tmp/dm-v14-menu-portrait.png',timeout=120000)
 page.set_viewport_size({'width':807,'height':411});page.wait_for_timeout(1500);sample('landscape')
 page.screenshot(path='/tmp/dm-v14-menu-landscape.png',timeout=120000)
 settings=page.evaluate('__driveManiac.tilt');print('SETTINGS',settings,'ERRORS',errs,flush=True)
 assert settings['enabled'] and settings['angle']==24 and settings['blur']==28 and not errs
 assert page.evaluate("JSON.parse(localStorage.getItem('drive-maniac-tilt-shift-v14')).angle") == 24
 page.locator('#tiltClose').tap();page.locator('#start').tap();page.wait_for_function("document.querySelector('#menu').hidden",timeout=60000)
 assert page.evaluate('__driveManiac.tilt.enabled');assert not errs
 b.close()
