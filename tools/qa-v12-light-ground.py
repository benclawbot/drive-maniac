from playwright.sync_api import sync_playwright
import json,math,os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':411,'height':807},has_touch=True,is_mobile=True,device_scale_factor=1)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.text) if m.type=='error' and ('Shader' in m.text or 'WebGL' in m.text) else None)
 def capture(port,tag,q):
  page.goto(f'http://127.0.0.1:{port}/dist/'+q,wait_until='domcontentloaded',timeout=120000)
  page.wait_for_function("document.body.dataset.qaDone==='true'",timeout=180000)
  v=page.evaluate("""()=>{const g=__driveManiac,c=g.visualPlayer;return {mode:g.mode,triangles:g.metrics.triangles,calls:g.metrics.calls,headlamps:g.headlamps??null,pose:{yaw:c.yaw,roadYaw:c.roadYaw,grade:c.grade,surfaceGrade:c.surfaceGrade,bank:c.bank},camera:g.camera.position.toArray(),sun:g.scene.getObjectByName('Sun').intensity,hemi:g.scene.children.find(o=>o.isHemisphereLight)?.intensity}}""")
  print(tag,json.dumps(v),flush=True);assert v['mode']=='3d' and not errors
  page.screenshot(path='/tmp/dm-v12-'+tag+'.png',timeout=120000);return v
 night=capture(4202,'combined-night','?qa=follow&sample=15&lateral=-1.65&drive=170&weather=night&racers=5&elev=1.12&zoom=1.3&frames=8')
 assert night['headlamps']['count']==10
 page.evaluate("""()=>{const g=__driveManiac;g.scene.traverse(o=>{if(o.isSpotLight&&o.name.startsWith('GT3 low-beam'))o.intensity=0});g.renderer.render(g.scene,g.camera)}""")
 page.screenshot(path='/tmp/dm-v12-combined-night-lamps-off.png',timeout=120000)
 # Deliberately sideways at the same low orbit as the phone screenshot.
 query='?qa=follow&sample=0&carYaw=4.04709&yaw=5.61789&elev=.42&zoom=1.7&weather=sun&racers=1&frames=6'
 capture(4201,'side-start-before',query);a=capture(4202,'side-start-after',query)
 assert a['headlamps']['count']==0 and abs(a['pose']['roadYaw']-a['pose']['yaw'])>1
 # A steeper ramp is the strongest perspective/grounding regression check.
 page.set_viewport_size({'width':844,'height':390})
 query='?qa=follow&sample=63&carYaw=3.92575&yaw=5.49583&elev=.60&zoom=.75&weather=sun&racers=1&frames=6'
 capture(4201,'side-ramp-before',query);a=capture(4202,'side-ramp-after',query)
 assert a['pose']['surfaceGrade']>a['pose']['grade']+.1
 print('ERRORS',errors,flush=True);assert not errors
 b.close()
