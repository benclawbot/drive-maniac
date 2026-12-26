#!/usr/bin/env python3
"""Real WebGL replay/photo fixtures. python -m pip install playwright pillow; playwright install chromium.
node build.mjs; python tools/qa-v10-reference.py --dist dist --out /tmp/dm-proof
--baseline-shim patches ONLY the old V9 photo fixture response (never its renderer).
--hardware selects the browser's default GPU; actual adapter is always recorded.
"""
import argparse, functools, http.server, io, json, math, statistics, threading
from pathlib import Path
from urllib.parse import urlencode
from PIL import Image
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser(description=__doc__);p.add_argument('--dist',type=Path,default=Path('dist'));p.add_argument('--out',type=Path,required=True);p.add_argument('--chromium');p.add_argument('--frames',type=int,default=32);p.add_argument('--cases',nargs='*');p.add_argument('--baseline-shim',action='store_true');p.add_argument('--hardware',action='store_true');p.add_argument('--live-drive',action='store_true',help='Run real five-car race at 1080p/75%, hold normal keyboard throttle, measure rendered frame cadence');p.add_argument('--settled-sweep',action='store_true',help='Fast fixed-pose visual suite: reuse renderer, advance real cutaway settling without timing claims');p.add_argument('--desktop-sync-frames',type=int,default=4,help='GPU-fenced time for static 1080p scene renders; not a gameplay FPS claim');args=p.parse_args()
# Sample 521 is the lower of two overlapping branches; sample 1 is the upper deck.
# Lower sample 0.309 rad is the ordinary car-relative orbit at this point.
fixtures={
 'under-cliff':(845,392,True,521,1.134464,.436332,1.02,'sun',1),
 'under-pier':(845,392,True,512,2.617994,.418879,1.63636,'sun',1),
 'exit-control':(845,392,True,580,.61,1.21,.88,'sun',1),
 'under-landscape':(864,412,True,521,.50,.66,.82,'sun',1),
 'under-portrait':(412,864,True,521,1.85,.88,1.28,'sun',1),
 'under-steep':(864,412,True,521,.50,1.43,1.35,'sun',1),
 'upper-control':(864,412,True,1,5.62,.77,.90,'sun',1),
 'dry-corner':(900,562,False,323,.74,.97,1.52,'sun',5),
 'wet-corner':(900,562,False,323,.74,.97,1.52,'rain',5),
 'snow-corner':(900,562,False,323,.74,.97,1.52,'snow',5),
 'desktop-1080':(1920,1080,False,993,5.62,.87,1.03,'rain',5),
}
old="if(qa==='bridge'){const p=routePose(track,521,0);Object.assign(race.cars[race.playerIndex],p,{progress:521,distance:521,vx:0,vz:0});overview=false;yaw=.5;elev=1.43;distance=1.35;}"
shim="""if(qa==='follow'){const q=new URLSearchParams(location.search),i=Number(q.get('sample')),p=routePose(track,i,0);Object.assign(race.cars[race.playerIndex],p,{progress:i,distance:i,lateral:0,vx:0,vz:0});overview=false;yaw=Number(q.get('yaw'));elev=Number(q.get('elev'));distance=Number(q.get('zoom'));}"""
# No game state steps during captures. Allow local materials/visibility to settle before sampling.
REPORT="""()=>{const g=window.__driveManiac,r=g.renderer;if(g.mode!=='3d'||!r)throw Error('WebGL unavailable');const gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),c=g.race.cars[g.race.playerIndex];return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),buffer:[r.domElement.width,r.domElement.height],mode:g.mode,touch:matchMedia('(pointer:coarse)').matches,pose:[c.x,c.y,c.z,c.yaw],camera:g.camera.position.toArray(),samples:g.metrics.samples.map(s=>[s.dt,s.triangles,s.calls]),bridge:g.bridge,visibleCars:g.metrics.visibleCars};}"""
# Differential ID pass uses normal scene depth/transparent rendering. Two opposite marker colours
# cancel background detail. The no-occluder control supplies each pixel's potential contribution.
# Mask spheres sit 12 cm above the road, on three paths from 4 m behind to 8 m ahead; omit the
# player's footprint. Actual frame is captured BEFORE these diagnostic passes. No mask ships.
PROBE="""async()=>{const g=window.__driveManiac,r=g.renderer,scene=g.scene,camera=g.camera,gl=r.getContext(),T=await import('three'),{routePose}=await import('./race-engine.js'),car=g.race.cars[g.race.playerIndex];let wc=r.domElement.width,hc=r.domElement.height;
 const white=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false}),black=new T.MeshBasicMaterial({color:0,toneMapped:false}),geom=new T.SphereGeometry(.23,8,6),paths=[];
 for(const metres of [-4,-2,0,2,4,6,8])for(const lateral of [-2.5,0,2.5]){if(lateral===0&&Math.abs(metres)<=2)continue;const p=routePose(g.track,car.progress+metres*g.track.n/g.track.length,lateral),marker=new T.Mesh(geom,white);marker.position.set(p.x,p.y+.12,p.z);marker.scale.y=.40;marker.visible=false;scene.add(marker);paths.push(marker);}
 const all=[],cars=[];scene.traverse(o=>{if(o.isMesh||o.isPoints||o.isLine)all.push(o);if(o.isInstancedMesh&&/^(high|far|medium|distant) /.test(o.name)&&o.count>0)cars.push(o);});
 const original=all.map(o=>[o,o.visible,o.material]),blackPixels=new Uint8Array(wc*hc*4),whitePixels=new Uint8Array(wc*hc*4),background=scene.background;
 const read=(to)=>{r.render(scene,camera);gl.readPixels(0,0,wc,hc,gl.RGBA,gl.UNSIGNED_BYTE,to);};const savedShadow=r.shadowMap.needsUpdate;r.shadowMap.needsUpdate=false;
 function restoration(){original.forEach(([o,v,m])=>{o.visible=v;o.material=m;});scene.background=background;}
 function diff(group,solo){restoration();if(solo){for(const o of all)if(!group.includes(o))o.visible=false;scene.background=new T.Color(0);}for(const o of group){o.material=white;o.visible=true;}read(whitePixels);for(const o of group)o.material=black;read(blackPixels);const d=new Uint8Array(wc*hc);for(let i=0,j=0;i<d.length;i++,j+=4)d[i]=Math.max(0,(whitePixels[j]-blackPixels[j]+whitePixels[j+1]-blackPixels[j+1]+whitePixels[j+2]-blackPixels[j+2])/3);return d;}
 function score(group){const actual=diff(group,false),ideal=diff(group,true);let possible=0,retained=0,clear=0;for(let i=0;i<ideal.length;i++)if(ideal[i]>=40){possible++;const s=Math.min(1,actual[i]/ideal[i]);retained+=s;if(s>=.5)clear++;}return{potentialPixels:possible,contrastRetained:possible?+(retained/possible).toFixed(4):null,overHalfContrast:possible?+(clear/possible).toFixed(4):null};}
 try{return{car:score(cars),lowerRoad:score(paths),note:'Conditional on these visible-in-isolation points; true geometrical coverage can include occlusion by the player car.'};}finally{restoration();for(const o of paths)scene.remove(o);geom.dispose();white.dispose();black.dispose();r.shadowMap.needsUpdate=savedShadow;}}
"""
FENCE='''async count=>{const {renderer:r,scene,camera}=window.__driveManiac,gl=r.getContext(),out=[],fence=async()=>{const f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();for(let n=0;;n++){const w=gl.clientWaitSync(f,0,0);if(w===gl.ALREADY_SIGNALED||w===gl.CONDITION_SATISFIED)break;if(w===gl.WAIT_FAILED||n>30000)throw Error('GPU sync failed');await new Promise(y=>setTimeout(y,1));}gl.deleteSync(f);};await fence();for(let i=0;i<count;i++){const t=performance.now();r.render(scene,camera);await fence();out.push(+(performance.now()-t).toFixed(1));}return out;}'''
# A deterministic visual-only sweep. Uses the game frame (including the real culling, camera,
# materials, shadows and compositor), fixing only the pose/weather. Do not time a synthetic frame.
SWEEP_HOOK="""window.__v10QaPose=(p,warm)=>{racerCount=p.racers;race=createRace(track,{count:p.racers});const car=race.cars[race.playerIndex],q=routePose(track,p.sample,0);Object.assign(car,q,{progress:p.sample,distance:p.sample,lateral:0,vx:0,vz:0});presentation.reset();yaw=p.yaw;elev=p.elev;distance=p.zoom;overview=false;configureWeather(p.weather); const t=performance.now();last=t-60;frame(t); for(let k=0;k<90;k++)bridgeVisibility.update(camera,car,1/60);detailClock=1;hudClock=1;last=t-60;frame(t+.1);};"""
def sweep(browser):
 contexts={}
 try:
  for case in args.cases or fixtures:
   w,h,touch,i,yaw,elev,zoom,weather,n=fixtures[case];base=dict(sample=i,yaw=yaw,elev=elev,zoom=zoom,weather=weather,racers=n)
   if touch not in contexts:
    ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=touch,is_mobile=touch);pg=ctx.new_page();err=[];contexts[touch]=(ctx,pg,err)
    pg.on('pageerror',lambda e,li=err:li.append(str(e)));pg.on('console',lambda m,li=err:li.append(m.text[:2400]) if m.type=='error' else None)
    source=(args.dist/'main.js').read_text();needle='window.__driveManiac={';assert needle in source
    hooked_source=source.replace(needle,SWEEP_HOOK+needle);pg.route('**/main.js',lambda route:route.fulfill(content_type='text/javascript',body=hooked_source))
    pg.goto(f'http://127.0.0.1:{port}/?qa=follow&racers=1&frames=2',wait_until='domcontentloaded',timeout=180000);pg.wait_for_function("document.body.dataset.qaDone==='true'||document.body.dataset.ready==='error'",timeout=300000,polling=150)
    pg.add_style_tag(content='#fps{visibility:hidden !important}')
   ctx,pg,errors=contexts[touch];print('Fixture',case,flush=True);pg.set_viewport_size({'width':w,'height':h});pg.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))');pg.wait_for_function('Math.abs(window.__driveManiac.camera.aspect-innerWidth/innerHeight)<1e-5',timeout=30000);pg.evaluate('(conf)=>window.__v10QaPose(conf)',base);result=pg.evaluate(REPORT)
   im=Image.open(io.BytesIO(pg.screenshot(timeout=150000))).convert('RGB');
   if len(im.crop((w//4,h//4,w*3//4,h*3//4)).resize((40,40)).getcolors(1600))<12:
    pg.evaluate('(conf)=>window.__v10QaPose(conf)',base);result=pg.evaluate(REPORT);im=Image.open(io.BytesIO(pg.screenshot(timeout=150000))).convert('RGB')
    if len(im.crop((w//4,h//4,w*3//4,h*3//4)).resize((40,40)).getcolors(1600))<12:raise RuntimeError('Empty framebuffer: refuse to use this capture')
   im.save(args.out/(case+'.jpg'),quality=87,optimize=True,subsampling=0)
   result['occlusion']=pg.evaluate(PROBE) if case.startswith(('under','upper')) else None
   result.pop('samples');timing=None
   if case=='desktop-1080' and args.desktop_sync_frames:timing=pg.evaluate(FENCE,args.desktop_sync_frames)
   result.update(triangles=pg.evaluate('window.__driveManiac.metrics.triangles'),draws=pg.evaluate('window.__driveManiac.metrics.calls'),fixture=base,css=[w,h],completedStaticRenderMs=timing,jsErrors=list(errors),timingNote='Fixed photographic fixture; no frame-rate claim. Separate GPU-fenced runs time the actual static scene render only.');(args.out/(case+'.json')).write_text(json.dumps(result,indent=1)+'\n');print(case,result['triangles'],result['draws'],result['occlusion'],len(errors),flush=True)
 finally:
  for ctx,pg,err in contexts.values():ctx.close()
def live_drive(browser):
 ctx=browser.new_context(viewport={'width':1920,'height':1080},device_scale_factor=1);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.text[:2500]) if m.type=='error' else None);page.goto(f'http://127.0.0.1:{port}/',wait_until='domcontentloaded',timeout=180000);page.wait_for_function("document.body.dataset.ready==='true'",timeout=300000);print('Loaded live game',flush=True);page.select_option('#graphics','benchmark');page.select_option('#weather','rain');page.select_option('#racers','5');page.click('#start',timeout=180000);page.keyboard.down('ArrowUp');page.wait_for_function('window.__driveManiac.race.time>0.15',timeout=360000);print('Live race moving',flush=True)
 data=page.evaluate("""async n=>{const g=window.__driveManiac,car=g.race.cars[g.race.playerIndex],r=g.renderer,gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');let a=[],last=performance.now(),t0=g.race.time,p0=car.progress,v0=Math.hypot(car.vx,car.vz)*3.6;for(let i=0;i<n;i++){await new Promise(done=>requestAnimationFrame(done));const now=performance.now(),m=g.metrics;a.push([+(now-last).toFixed(2),m.triangles,m.calls]);last=now;}return{gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),raceSeconds:[t0,g.race.time],sampleProgress:[p0,car.progress],speedKmh:[v0,Math.hypot(car.vx,car.vz)*3.6],raw:a,cars:g.race.cars.length,buffer:[r.domElement.width,r.domElement.height],mode:g.mode};}""",max(12,args.frames));page.keyboard.up('ArrowUp');raw=data['raw'];cut=3;dt=sorted(r[0] for r in raw[cut:]);data.update(windowOutput=[1920,1080],warmup=cut,frameMsMedian=round(statistics.median(dt),2),frameMsP95=round(dt[math.ceil(.95*len(dt))-1],2),meanFrameMs=round(statistics.mean(dt),2),fps=round(1000/statistics.mean(dt),2),triangles=[min(x[1] for x in raw[cut:]),max(x[1] for x in raw[cut:])],draws=[min(x[2] for x in raw[cut:]),max(x[2] for x in raw[cut:])],errors=errors);(args.out/'live-drive.json').write_text(json.dumps(data,indent=2)+'\n');print('Live frames result', {k:v for k,v in data.items() if k!='raw'},flush=True);ctx.close()
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def end_headers(self):self.send_header('Cache-Control','no-cache');super().end_headers()
args.out.mkdir(parents=True,exist_ok=True);server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(args.dist.resolve())));threading.Thread(target=server.serve_forever,daemon=True).start();port=server.server_port
try:
 with sync_playwright() as pw:
  flags=['--no-sandbox','--disable-dev-shm-usage']+([] if args.hardware else ['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);browser=pw.chromium.launch(executable_path=args.chromium,headless=True,args=flags)
  if args.settled_sweep:sweep(browser)
  if args.live_drive:live_drive(browser)
  for case in ([] if args.settled_sweep or args.live_drive else args.cases or fixtures):
   print('Loading',case,flush=True)
   w,h,touch,i,yaw,elev,zoom,weather,n=fixtures[case];query=dict(qa='follow',sample=i,yaw=yaw,elev=elev,zoom=zoom,weather=weather,racers=n,frames=args.frames)
   ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=touch,is_mobile=touch);page=ctx.new_page();errors=[]
   page.on('pageerror',lambda e:(errors.append(str(e)),print('PAGE ERROR',str(e)[:300],flush=True)));page.on('requestfailed',lambda req:print('request failed:',req.url.split('/')[-1],str(req.failure)[:100],flush=True));page.on('console',lambda m:errors.append(m.text[:3000]) if m.type=='error' else None)
   if args.baseline_shim:
    src=(args.dist/'main.js').read_text();assert old in src,'Only use the fixture shim against the archived V9 baseline';page.route('**/main.js',lambda route:route.fulfill(content_type='text/javascript',body=src.replace(old,shim)))
   page.goto('http://127.0.0.1:%s/?%s'%(port,urlencode(query)),wait_until='domcontentloaded',timeout=180000);page.wait_for_function("document.body.dataset.qaDone==='true'||document.body.dataset.ready==='error'",polling=150,timeout=420000);stats=page.evaluate(REPORT)
   im=Image.open(io.BytesIO(page.screenshot(animations='allow',timeout=120000))).convert('RGB');im.save(args.out/(case+'.jpg'),quality=86,optimize=True,subsampling=0)
   stats['occlusion']=page.evaluate(PROBE) if case.startswith(('under','upper')) else None
   if case=='desktop-1080' and args.desktop_sync_frames>0:
    # Force completed work rather than reading rAF while ANGLE queues several frames.
    stats['completedStaticRenderMs']=page.evaluate(FENCE,args.desktop_sync_frames)
   samples=stats.pop('samples');warm=min(10,max(0,len(samples)//3));dts=sorted(s[0] for s in samples[warm:]);p50=statistics.median(dts);p95=dts[math.ceil(.95*len(dts))-1];stats.update(fixture=query,css=[w,h],warmupFrames=warm,measuredFrames=len(dts),frameMsP50=round(p50,2),frameMsP95=round(p95,2),p50FPS=round(1000/p50,2),cadenceFPS=round(1000/statistics.mean(dts),2),triRange=[min(s[1] for s in samples[warm:]),max(s[1] for s in samples[warm:])],drawRange=[min(s[2] for s in samples[warm:]),max(s[2] for s in samples[warm:])],jsErrors=errors,rawFrameMs=[round(s[0],2) for s in samples]);(args.out/(case+'.json')).write_text(json.dumps(stats,indent=1)+'\n');print(case,'tri',stats['triRange'],'draw',stats['drawRange'],'p50',p50,'probe',stats['occlusion'],'errors',len(errors),flush=True);ctx.close()
  browser.close()
finally:server.shutdown()
