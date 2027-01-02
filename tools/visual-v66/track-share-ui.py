"""Actual browser UI test of production track library, isolated from heavy scene."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
import json
root=Path(__file__).resolve().parents[2];out=root/'docs/audit-v66/photo';out.mkdir(parents=True,exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(root),**kw)
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 pg=b.new_page(viewport={'width':960,'height':540},accept_downloads=True)
 pg.goto(f'http://127.0.0.1:{srv.server_port}/src/photo-mode.js')
 errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.set_content('<!doctype html><html><head><script type="importmap">{"imports":{"three":"/dist/vendor/three/build/three.module.js","three/addons/":"/dist/vendor/three/examples/jsm/"}}</script></head><body></body></html>')
 pg.evaluate("""async()=>{document.body.innerHTML='<section id="tracks"></section>';const m=await import('/src/circuit-editor.js');const ui=m.mountCustomTrackLibrary({container:document.querySelector('#tracks'),onClose:()=>{},onChange:()=>{}});ui.show();}""")
 share={'format':'drive-maniac-track','version':1,'track':{'name':'Test local circuit','theme':'island','weather':'sun','width':10,'surface':'asphalt','stuntCount':2,'stuntLevel':2,'seed':325,'points':[[-70,-50,.8],[70,-50,.8],[70,50,.8],[-70,50,.8]]}}
 def upload(): pg.locator('#tracks input[type=file]').set_input_files({'name':'qa.dmtrack.json','mimeType':'application/json','buffer':json.dumps(share).encode()})
 upload();pg.locator('#tracks article').get_by_text('Test local circuit').wait_for(timeout=30000)
 with pg.expect_download() as dl:pg.locator('#tracks article').get_by_role('button',name='Export').click()
 file=out/'isolated-track-export.dmtrack.json';dl.value.save_as(file);assert json.loads(file.read_text())==share
 upload();pg.wait_for_function("document.querySelectorAll('#tracks article').length===2")
 pg.screenshot(path=str(out/'track-share-ui.png'));assert not errors,errors
 result={'actualBrowserTrackLibrary':True,'exportRoundTrip':True,'independentImportedCopies':2,'errors':errors,'qualifier':'Isolated actual source library UI; full game startup is separately unverified on software GPU.'}
 (out/'track-share-ui-proof.json').write_text(json.dumps(result,indent=2));print(json.dumps(result));b.close()
srv.shutdown()
