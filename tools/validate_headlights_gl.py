#!/usr/bin/env python3
"""Native GLES compile/link of assembled headlight, road, bridge and weather hooks."""
import pathlib, json, subprocess
here=pathlib.Path(__file__).resolve().parent
# Reuse exactly the existing EGL/GLES context and program compiler. No browser
# or screenshot emulation; this is shader-level acceptance on Mesa software GPU.
source=(here/'validate_visibility_gl.py').read_text()
prefix, _ = source.split('for q in json.loads(subprocess.check_output',1)
exec(compile(prefix,str(here/'validate_visibility_gl.py'),'exec'))
for case in json.loads(subprocess.check_output(['node','tools/headlight-three-programs.mjs'],cwd=ROOT,text=True)):
    try: program(case['vertex'],case['fragment'])
    except RuntimeError as error: raise RuntimeError(case['name']+': '+str(error)) from error
    print('Linked:',case['name'],flush=True)
assert G.glGetError()==0

# Pixel-level diagnostic of the exact world-space low-beam function. It is
# evaluated on a receiving plane in real car-local metres, independent from any
# post-process/exposure or screenshot reconstruction. The game uses the same
# function on its scanned physical road shader.
fan_glsl=subprocess.check_output(['node','--input-type=module','-e',"import {HEADLIGHT_GLSL} from './src/headlights.js';console.log(HEADLIGHT_GLSL)"],cwd=ROOT,text=True).replace('varying vec3','in vec3')
vertex="""#version 300 es
precision highp float;
out vec3 dmHeadlightWorld;
void main(){
 vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(p,0.,1.);
 dmHeadlightWorld=vec3(p.x*12.,0.,p.y*17.+10.);
}
"""
fragment="#version 300 es\nprecision highp float;\nprecision highp int;\n"+fan_glsl+"\nout vec4 pixel;void main(){pixel=vec4(vec3(dmLowBeamFan(dmHeadlightWorld)/1.65),1.);}"
p=program(vertex,fragment)
bind(G,'glDrawArrays',None,[U,I,I]);G.glUseProgram(p)
uniform(p,'dmHeadlightOrigin[0]',(0.,.573,1.575));uniform(p,'dmHeadlightForward[0]',(0.,0.,1.));uniform(p,'dmHeadlightRight[0]',(1.,0.,0.))
vao=U();G.glGenVertexArrays(1,C.byref(vao));G.glBindVertexArray(vao);G.glViewport(0,0,W,H)
def capture_count(n):
    uniform(p,'dmHeadlightCount',n);G.glClearColor(0,0,0,1);G.glClear(0x4000);G.glDrawArrays(4,0,3);G.glFinish()
    data=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,data.ctypes.data);return data[:,:,0]
day=capture_count(0);night=capture_count(1)
def meter(x,z):
    i=min(W-1,max(0,int((x/12+1)*W/2)));j=min(H-1,max(0,int(((z-10)/17+1)*H/2)));return int(night[j,i])
assert not day.any()
for side in (-1,1):
    # Every measured forward row from the front bumper to ~16m down-road
    # intersects the illuminated lobe: no separate oval detached in front.
    for d in np.arange(.32,16.,.12):
        assert meter(side*(.571+.045*d),1.575+d)>6,(side,d)
assert meter(-.571,1.10)==0 and meter(.571,1.10)==0
assert meter(0,1.575+4)>22 and meter(0,26.9)==0
print('Exact fan pixels:',int(np.count_nonzero(night)), 'day pixels:',int(np.count_nonzero(day)), 'peak:',int(night.max()),flush=True)
assert G.glGetError()==0
