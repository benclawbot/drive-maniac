"""Real local game-entry UI workflow, no production URL or hardware FPS claim."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
import json
from PIL import Image, ImageStat

root=Path(__file__).resolve().parents[2]
qa_root=root.parent/'drive-v66-ui-qa'
out=root/'docs/audit-v66/photo';out.mkdir(parents=True,exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(qa_root/"dist"),**kw)
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_port}/game.html'
args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox','--disable-background-timer-throttling']
proof={}
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=args)
 page=b.new_page(viewport={'width':960,'height':540},device_scale_factor=1,accept_downloads=True)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda e:errors.append(e.text[:500]) if e.type=='error' else None)
 page.goto(url+'?track=vineyard&qa=follow&display=1&frames=6&sample=470&zoom=.85&elev=.79',wait_until='domcontentloaded',timeout=120000)
 page.wait_for_function('document.body.dataset.ready==="true"&&window.__driveManiac?.mode==="3d"&&document.body.dataset.qaDone==="true"',timeout=240000)
 print('QA game ready',flush=True);page.evaluate('window.__driveManiac.reset()')
 # Test the real actual local circuit library; import the same bounded format
 # as export, with user-selected File input in this isolated browser context.
 page.locator('#trackEditor').click(timeout=30000)
 assert page.locator('#customTracksContainer').is_visible()
 share={'format':'drive-maniac-track','version':1,'track':{'name':'Photo QA Route','theme':'island','weather':'sun','width':10,'surface':'asphalt','stuntCount':2,'stuntLevel':2,'seed':325,'points':[[-70,-50,.8],[70,-50,.8],[70,50,.8],[-70,50,.8]]}}
 page.locator('#customTracksContainer input[type=file]').set_input_files({'name':'qa.dmtrack.json','mimeType':'application/json','buffer':json.dumps(share).encode()})
 page.locator('#customTracksContainer article').get_by_text('Photo QA Route').wait_for(timeout=30000)
 with page.expect_download(timeout=30000) as dl:page.locator('#customTracksContainer article').get_by_role('button',name='Export').click()
 path=out/'qa-export.dmtrack.json';dl.value.save_as(path)
 exported=json.loads(path.read_text());assert exported==share,(exported,share)
 # Import a second copy proves no overwrite, and draft/saved route remains listed.
 page.locator('#customTracksContainer input[type=file]').set_input_files({'name':'qa.dmtrack.json','mimeType':'application/json','buffer':json.dumps(share).encode()})
 page.wait_for_function("document.querySelectorAll('#customTracksContainer article').length===2",timeout=30000)
 page.locator('#customTracksContainer [data-library-back]').click()
 print('Track library import/export passed',flush=True)
 # Use the existing QA fixed-step entry to skip prolonged software-renderer countdown/warmup.
 page.evaluate('window.__driveManiac.step(12)')
 page.locator('#start').click(timeout=30000)
 page.wait_for_function("document.querySelector('#menu').hidden&&window.__driveManiac.race.time>.05",timeout=240000)
 page.evaluate('window.__qaPhotoTick()')
 page.locator('#menuButton').click();page.locator('#photoOpen').wait_for(timeout=30000)
 pre=page.evaluate("()=>({time:__driveManiac.race.time,view:__driveManiac.view})")
 page.locator('#photoOpen').click()
 assert page.locator('#photoPanel').is_visible()
 assert page.evaluate("getComputedStyle(document.querySelector('.hud')).visibility")== 'hidden'
 page.locator('#photoAspect').select_option('square')
 page.locator('#photoCapture').click();page.evaluate('window.__qaPhotoTick()')
 page.locator('#photoDownload').wait_for(timeout=120000)
 with page.expect_download(timeout=30000) as dl:page.locator('#photoDownload').click()
 photo=out/'game-photo-square.png';dl.value.save_as(photo)
 im=Image.open(photo).convert('RGB');stats=ImageStat.Stat(im)
 assert im.width==im.height and im.width>250 and max(stats.stddev)>10,(im.size,stats.stddev)
 mid=page.evaluate("()=>({time:__driveManiac.race.time,view:__driveManiac.view,renderer:__driveManiac.renderer.getContext().getParameter(__driveManiac.renderer.getContext().RENDERER)})")
 assert mid['time']==pre['time'],(pre,mid)
 page.screenshot(path=str(out/'photo-panel.png'))
 page.locator('#photoClose').click();page.locator('#menu').wait_for(timeout=30000)
 after=page.evaluate("()=>({time:__driveManiac.race.time,view:__driveManiac.view})")
 assert after['time']==pre['time']
 for key in ['yaw','elev','distance']:assert abs(after['view'][key]-pre['view'][key])<1e-8
 assert not page.locator('#photoPanel').is_visible()
 assert page.evaluate("getComputedStyle(document.querySelector('.hud')).visibility")!='hidden'
 assert not errors,errors
 proof={'localGameBrowser':True,'qaEntry':True,'testOnlyWarmTimeout60sAndManualFrame':True,'software':'SwiftShader','capturedSize':im.size,'photoStddev':stats.stddev,'raceTimeFrozen':pre['time'],'cameraRestored':True,'trackExportRoundtrip':True,'twoIndependentImports':True,'errors':errors}
 (out/'proof.json').write_text(json.dumps(proof,indent=2))
 print(json.dumps(proof),flush=True)
 b.close()
srv.shutdown()
