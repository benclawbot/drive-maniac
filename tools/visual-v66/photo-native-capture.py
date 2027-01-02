"""Test actual browser WebGL buffer copying and image encoding, not game FPS."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from PIL import Image
import json, io, base64
root=Path(__file__).resolve().parents[2]
out=root/'docs/audit-v66/photo';out.mkdir(parents=True,exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(root),**kw)
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':320,'height':240});page.goto(f'http://127.0.0.1:{srv.server_port}/src/photo-mode.js',wait_until='domcontentloaded')
 result=page.evaluate("""async()=>{const m=await import('/src/photo-mode.js'),c=document.createElement('canvas');c.width=320;c.height=160;document.body.append(c);
 const gl=c.getContext('webgl2',{preserveDrawingBuffer:false,alpha:false});if(!gl)return {error:'WebGL2 unavailable'};
 const info=gl.getExtension('WEBGL_debug_renderer_info');gl.clearColor(.95,.1,.15,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.SCISSOR_TEST);gl.scissor(160,0,160,160);gl.clearColor(.05,.8,.25,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);
 const shot=await m.captureScene(document,c,'square');const bytes=new Uint8Array(await shot.blob.arrayBuffer());return {size:[shot.width,shot.height],png:btoa(String.fromCharCode(...bytes)),preserve:gl.getContextAttributes().preserveDrawingBuffer,renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),glError:gl.getError()};}""")
 b.close()
assert not result.get('error'),result
im=Image.open(io.BytesIO(base64.b64decode(result.pop('png')))).convert('RGB')
assert im.size==(160,160) and im.getpixel((20,80))[0]>220 and im.getpixel((140,80))[1]>185
assert result['preserve'] is False and not result['glError']
result['pixels']=[im.getpixel((20,80)),im.getpixel((140,80))];result['qualifier']='Actual WebGL2 source-capture fixture only; not a full gameplay UI test or FPS.'
(out/'native_capture_proof.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
srv.shutdown()
