#!/usr/bin/env python3
# Actual production geometry, matrices and instance colors; simple diagnostic
# shading, not full game PBR. Matched native GLES instanced draws and raster proof.
import pathlib,sys,statistics,time
ROOT=pathlib.Path(__file__).resolve().parents[1]
exec((ROOT/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0])
dir=pathlib.Path(sys.argv[1]);meta=json.loads((dir/'manifest.json').read_text());data=(dir/'buffers.bin').read_bytes()
bind(G,'glVertexAttribDivisor',None,[U,U]);bind(G,'glDrawElementsInstanced',None,[U,I,U,P,I]);bind(G,'glDeleteBuffers',None,[I,C.POINTER(U)]);bind(G,'glDepthFunc',None,[U]);bind(G,'glCullFace',None,[U])
VS='''#version 300 es
precision highp float;
layout(location=0) in vec3 p;layout(location=1) in vec3 n;
layout(location=2) in mat4 world;layout(location=6) in vec3 pigment;
uniform mat4 vp;out vec3 col,N;
void main(){vec3 s=vec3(dot(world[0].xyz,world[0].xyz),dot(world[1].xyz,world[1].xyz),dot(world[2].xyz,world[2].xyz));N=normalize(mat3(world)*(n/max(s,vec3(.000001))));col=pigment;gl_Position=vp*world*vec4(p,1.);}'''
FS='''#version 300 es
precision highp float;in vec3 col,N;out vec4 pixel;void main(){vec3 normal=normalize(N);float lit=.38+.62*max(0.,dot(normal,normalize(vec3(-.55,.8,.4))));pixel=vec4(pow(col*lit,vec3(.4545)),1.);}'''
p=program(VS,FS);G.glUseProgram(p)
def buf(target,start,size):
 a=np.frombuffer(data,dtype=np.uint8,count=size,offset=start);b=U();G.glGenBuffers(1,C.byref(b));G.glBindBuffer(target,b);G.glBufferData(target,size,a.ctypes.data,0x88E4);return b
def vao(batch,instances):
 v=U();G.glGenVertexArrays(1,C.byref(v));G.glBindVertexArray(v)
 b1=buf(0x8892,batch['vertices'],batch['vertexCount']*24)
 for i in range(2):G.glEnableVertexAttribArray(i);G.glVertexAttribPointer(i,3,0x1406,0,24,P(12*i))
 b2=buf(0x8893,batch['indices'],batch['indexCount']*4)
 b3=buf(0x8892,instances['offset'],instances['count']*76)
 for i in range(4):
  loc=i+2;G.glEnableVertexAttribArray(loc);G.glVertexAttribPointer(loc,4,0x1406,0,76,P(16*i));G.glVertexAttribDivisor(loc,1)
 G.glEnableVertexAttribArray(6);G.glVertexAttribPointer(6,3,0x1406,0,76,P(64));G.glVertexAttribDivisor(6,1)
 return (v,batch['indexCount'],instances['count'],b1,b2,b3)
base=[vao(b,b['source']) for b in meta['batches']]
G.glEnable(0x0B71);G.glEnable(0x0B44);G.glCullFace(0x0405);G.glDepthFunc(0x0203);G.glClearColor(.11,.17,.24,1);G.glViewport(0,0,W,H)
def render(frame,draws,read=False):
 G.glClear(0x4000|0x0100)
 mat=np.asarray(frame['vp'],np.float32);G.glUniformMatrix4fv(attr(p,'vp'),1,0,mat.ctypes.data)
 for yes,obj in zip(frame['orig'],draws):
  if not yes or not obj[2]:continue
  G.glBindVertexArray(obj[0]);G.glDrawElementsInstanced(0x0004,obj[1],0x1405,None,obj[2])
 G.glFinish()
 if read:
  a=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,a.ctypes.data);return a
records=[];bestCoverage=-1
for frame in meta['frames']:
 draws=[vao(b,i) for b,i in zip(meta['batches'],frame['candidate'])]
 a=render(frame,base,True);b=render(frame,draws,True);delta=np.count_nonzero(np.any(a!=b,axis=2));assert delta==0,(frame['station'],frame['kind'],delta)
 coverage=int(np.count_nonzero(np.any(a!=a[0,0,:],axis=2)))
 if frame['kind']=='camera' and coverage>bestCoverage:
  bestCoverage=coverage;Image.fromarray(np.concatenate((a[::-1],b[::-1]),axis=1)).save(dir/'pixel-identical-comparison.png')
 old=[];new=[]
 # Alternate order to reduce warm-cache / thermal bias.
 for q in [0,1,1,0,0,1,1,0,0,1,1,0]:
  t=time.perf_counter();render(frame,base if q==0 else draws);(old if q==0 else new).append((time.perf_counter()-t)*1000)
 record={'station':frame['station'],'view':frame['kind'],'pixel_difference':int(delta),'non_background_pixels':coverage,'original_triangles':sum(x[1]*x[2]//3 for yes,x in zip(frame['orig'],base) if yes),'culled_triangles':sum(x[1]*x[2]//3 for yes,x in zip(frame['orig'],draws) if yes),'old_ms_median':statistics.median(old),'new_ms_median':statistics.median(new)}
 records.append(record);print(record,flush=True)
assert G.glGetError()==0
(dir/'native-report.json').write_text(json.dumps(records,indent=2));print('PASS: all native RGBA pixels identical, including sun shadow camera views')
