from playwright.sync_api import sync_playwright
import math,os,json
from PIL import Image
import numpy as np
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':411,'height':807},has_touch=True,is_mobile=True,device_scale_factor=1)
 errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 for n,s,y,e,z,lat in [('oblique',459,270,38,1,0),('waterfall',321,45,38,30/22,-3),('upper',997,140,68,30/22,0),('underpass',521,65,25,1.02,0),('approach',500,270,38,1,0),('exit',534,65,25,1,0)]:
  page.goto(f'http://127.0.0.1:4218/dist/?qa=follow&sample={s}&yaw={math.radians(y)}&elev={math.radians(e)}&zoom={z}&racers=1&frames=12&lateral={lat}',wait_until='domcontentloaded')
  page.wait_for_function("document.body.dataset.qaDone==='true'",timeout=180000)
  v=page.evaluate("()=>({bridge:__driveManiac.bridge,mode:__driveManiac.mode,metrics:{triangles:__driveManiac.metrics.triangles,calls:__driveManiac.metrics.calls}})")
  print(n,json.dumps(v),flush=True);assert v['mode']=='3d' and v['bridge']['sightGuard'] and not errs
  page.screenshot(path='/tmp/dm-v15-after-'+n+'.png',timeout=120000)
  im=np.asarray(Image.open('/tmp/dm-v15-after-'+n+'.png').convert('RGB'),dtype=np.float32)
  h,w=im.shape[:2];a=im[int(h*.43):int(h*.57),int(w*.35):int(w*.65)]
  reds=((a[:,:,0]>a[:,:,1]*1.45)&(a[:,:,0]>a[:,:,2]*1.45)&(a[:,:,0]>100)).sum()
  print(n,'central red pixels',int(reds),flush=True)
 print('ERRORS',errs,flush=True);assert not errs
 b.close()
