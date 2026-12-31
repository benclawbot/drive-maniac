#!/usr/bin/env python3
"""Render the actual local-reflection shader function on a controlled lacquer sphere.
This is a material diagnostic, not a gameplay screenshot.
"""
import pathlib,subprocess,json,base64,ctypes as C
import numpy as np
from PIL import Image,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parents[1]
# Reuse the project's actual native EGL setup without its batch entry point.
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads',1)[0])
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {LOCAL_REFLECTION_GLSL} from './src/local-reflections.js';import {LOCAL_REFLECTION_FIELDS} from './src/local-reflection-fields.js';console.log(JSON.stringify([LOCAL_REFLECTION_GLSL,LOCAL_REFLECTION_FIELDS]));"],cwd=ROOT,text=True))
glsl,fields=data
for n,r,a in [('glDrawArrays',None,[U,I,I]),('glUniform4fv',None,[I,I,P]),('glUniform2f',None,[I,F,F])]:bind(G,n,r,a)
vs='''#version 300 es
precision highp float; out vec2 uv; flat out int dmProbeSlot;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;dmProbeSlot=0;gl_Position=vec4(p*2.-1.,0,1);}
'''
fs='''#version 300 es
precision highp float; precision highp int;
in vec2 uv;out vec4 fragColor; uniform int enableProbe;
'''+glsl.replace('flat varying','flat in')+'''
void main(){
 vec2 p=(uv-.5)*vec2(2.8,1.65);float rr=length(p);if(rr>0.71){fragColor=vec4(.115,.135,.15,1);return;}
 vec3 n=vec3(p/.71,sqrt(max(0.,1.-dot(p,p)/(.71*.71))));
 vec3 r=reflect(vec3(0,0,-1),n);vec3 sky=mix(vec3(.25,.29,.24),vec3(.77,.91,1.25),smoothstep(-.12,.6,r.y));sky+=vec3(.85,.83,.70)*pow(max(0.,dot(r,normalize(vec3(-.4,.75,.6)))),15.);
 vec3 radiance=enableProbe==1?dmLocalReflection(sky,r,.08,1.2):sky;
 float fresnel=.045+.955*pow(1.-max(0.,n.z),5.);vec3 body=vec3(.45,.018,.012)*(.29+.73*max(0.,dot(n,normalize(vec3(-.4,.6,.8)))));
 vec3 col=body*.75+radiance*(.18+.55*fresnel); col=col/(col+1.);fragColor=vec4(pow(col,vec3(1./2.2)),1.);
}'''
prog=program(vs,fs);G.glUseProgram(prog);G.glViewport(0,0,W,H);vao=U();G.glGenVertexArrays(1,C.byref(vao));G.glBindVertexArray(vao)
canvas=Image.new('RGB',(960,540),(27,32,38));d=ImageDraw.Draw(canvas)
d.text((16,8),'Local reflection field | native GLES lacquer diagnostic',fill='white')
d.text((162,30),'HDRI only',fill='white');d.text((640,30),'HDRI + baked scenery',fill='white')
for row,id in enumerate(['alpine','rainforest','canyon']):
 a=np.frombuffer(base64.b64decode(fields[id]['data']),dtype=np.uint8).reshape(-1,6,4)
 # Select the probe with strongest asymmetric horizontal local visibility.
 idx=int(np.argmax(np.abs(a[:,0,3].astype(int)-a[:,1,3].astype(int))+np.abs(a[:,4,3].astype(int)-a[:,5,3].astype(int))))
 q=np.zeros((60,4),dtype=np.float32);q[:6]=a[idx]/255
 G.glUniform4fv(attr(prog,'dmProbeLobes[0]'),60,q.ctypes.data);G.glUniform2f(attr(prog,'dmProbeWeather'),1,1)
 images=[]
 for enabled in [0,1]:
  G.glUniform1i(attr(prog,'enableProbe'),enabled);G.glDrawArrays(4,0,3);G.glFinish()
  im=np.empty((H,W,4),dtype=np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,im.ctypes.data);images.append(im[::-1,:,:3].copy())
 delta=np.abs(images[0].astype(int)-images[1]).max(axis=2);print(id,idx,'changed pixels',round(float((delta>1).mean()*100),2),'mean abs',round(float(np.abs(images[0].astype(int)-images[1]).mean()),2))
 for i,im in enumerate(images):canvas.paste(Image.fromarray(im).resize((466,151)),(8+i*478,51+row*160))
 d.text((18,56+row*160),id.upper()+' / probe '+str(idx),fill='white')
assert G.glGetError()==0
canvas.save(ROOT/'probe-diagnostic.png')
