from playwright.sync_api import sync_playwright
import json,math,os
from PIL import Image
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':411,'height':807},has_touch=True,is_mobile=True,device_scale_factor=1)
 errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 def capture(port,tag,sample,yaw,elev,zoom,lateral=0):
  query=f'?qa=follow&sample={sample}&lateral={lateral}&yaw={math.radians(yaw)}&elev={math.radians(elev)}&zoom={zoom}&weather=sun&racers=1&frames=14'
  page.goto(f'http://127.0.0.1:{port}/dist/'+query,wait_until='domcontentloaded',timeout=120000)
  page.wait_for_function("document.body.dataset.qaDone==='true'",timeout=180000)
  v=page.evaluate("""()=>{const g=__driveManiac;return {mode:g.mode,bridge:g.bridge,metrics:{triangles:g.metrics.triangles,calls:g.metrics.calls},player:{x:g.visualPlayer.x,y:g.visualPlayer.y,z:g.visualPlayer.z},camera:g.camera.position.toArray()}}""")
  print(tag,json.dumps(v),flush=True);assert v['mode']=='3d' and not errs
  page.screenshot(path='/tmp/dm-v13-'+tag+'.png',timeout=120000);return v
 old=capture(4212,'exposed-before',321,45,38,30/22,-3)
 assert old['bridge']['fade']>.5
 new=capture(4213,'exposed-after',321,45,38,30/22,-3)
 assert new['bridge']['fade']==0 and new['bridge']['underBridge']==False and new['bridge']['tests']==0
 under=capture(4213,'lower-bridge',521,330,24,28/22)
 assert under['bridge']['underBridge'] and under['bridge']['fade']>.95
 upper=capture(4213,'upper-bridge',997,140,68,30/22)
 assert upper['bridge']['underBridge']==False and upper['bridge']['fade']==0
 print('ERRORS',errs,flush=True);assert not errs
 b.close()
