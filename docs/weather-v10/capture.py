# Optional reproducible UI/engine QA, requires Python Playwright and a Chromium install.
# python docs/weather-v10/capture.py --dist dist --out weather-qa rain snow
# The QA-only JS hook sets race pose/time and hides HUD; the renderer, car simulation,
# particles, scenery, shaders and camera are the production game.
from playwright.sync_api import sync_playwright
import pathlib,threading,functools,json,argparse
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
ap=argparse.ArgumentParser();ap.add_argument('--dist',type=pathlib.Path,default=pathlib.Path('dist'));ap.add_argument('--out',type=pathlib.Path,default=pathlib.Path('weather-qa'));ap.add_argument('--browser',default=None);ap.add_argument('weather',nargs='*',default=['rain','snow']);ap.add_argument('--width',type=int,default=1152);ap.add_argument('--height',type=int,default=704);ap.add_argument('--index',type=int,default=290);ap.add_argument('--port',type=int,default=0);args=ap.parse_args();args.out.mkdir(parents=True,exist_ok=True)
d=args.dist.resolve()
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
httpd=ThreadingHTTPServer(('127.0.0.1',args.port),functools.partial(H,directory=str(d)));server=threading.Thread(target=httpd.serve_forever,daemon=True);server.start()
inject='''
window.__wxCapture=(w,idx,view)=>{
  configureWeather(w);overview=false;raceFx.reset();race.grip=w==='snow'?.52:.76;
  for (const c of race.cars){let p=idx-42-Math.floor(c.id/2)*8,l=(c.id%2?1.1:-1.3),q=routePose(track,p,l);Object.assign(c,q,{progress:p,distance:p,lateral:l,lane:l,vx:Math.sin(q.yaw)*11,vz:Math.cos(q.yaw)*11,air:false,finished:false});}
  for(let i=0;i<100;i++){stepRace(race,{},DT,{autopilot:true});raceFx.update(DT,race.cars,w,true);weatherFx.update(DT,race.cars[0],w);}
  const c=race.cars[0],q=routePose(track,c.progress),v=routePose(track,c.progress+1),dx=v.x-q.x,dz=v.z-q.z,k=1/Math.hypot(dx,dz),tx=dx*k,tz=dz*k,nx=tz,nz=-tx;
  const wide=view==='wide',s=wide?2.4:1.0,center=new T.Vector3(c.x+tx*1.2,c.y+.3,c.z+tz*1.2);
  camera.position.set(center.x+s*(-tx*11+nx*5.5),center.y+s*14.5,center.z+s*(-tz*11+nz*5.5));camera.lookAt(center);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  updateFrustum();syncCars(0,race.cars);syncTrees();fitShadow(center,27*s);bridgeVisibility?.update(camera,c,.1);
  nature.update(1.67);particles?.update(1.67);renderer.shadowMap.needsUpdate=true;renderer.info.autoReset=false;renderer.info.reset();renderer.render(scene,camera);
  const totals={...renderer.info.render};renderer.info.reset();renderer.render(scene,camera);
  return {mode:render3d?'3d':'2d',weather:w,view,index:c.progress,pos:[c.x,c.y,c.z],cam:camera.position.toArray(),total:totals,steady:{...renderer.info.render},samples:qaSamples,weatherStats:weatherFx.stats||null,effectsStats:raceFx.stats||null};};
'''
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=args.browser,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
 for w in args.weather:
  page=browser.new_page(viewport={'width':args.width,'height':args.height},device_scale_factor=1);page.set_default_timeout(240000);errors=[]
  page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None);page.on('pageerror',lambda m:errors.append(str(m)))
  def route(r):
   s=(d/'main.js').read_text();r.fulfill(status=200,body=s.replace('window.__driveManiac={',inject+';window.__driveManiac={'),content_type='application/javascript')
  page.route('**/main.js',route)
  page.goto(f'http://127.0.0.1:{httpd.server_port}/?qa=wx&frames=3&weather={w}',wait_until='domcontentloaded');page.wait_for_function("document.body.dataset.qaDone==='true'")
  print('ready',w,page.evaluate('window.__driveManiac.mode'),flush=True)
  for view in ['close','wide']:
   data=page.evaluate('([w,i,v])=>window.__wxCapture(w,i,v)',[w,args.index,view])
   page.evaluate("""()=>{document.querySelectorAll('body > :not(canvas):not(script)').forEach(e=>{if(e.querySelector?.('#game'))return;e.style.visibility='hidden';});}""")
   assert data['mode']=='3d';page.screenshot(path=str(args.out/f'{w}-{view}.png'),timeout=240000)
   print(json.dumps({k:v for k,v in data.items() if k!='samples'}),flush=True)
  print('errors',json.dumps(errors),flush=True);assert not errors,errors;page.close()
 browser.close()
httpd.shutdown()
