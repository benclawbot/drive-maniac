"""Native GLES render of actual compiled terrain/road buffers. Matched fixed inspection light; geometry diagnostic, not gameplay capture."""
import pathlib,os,sys,json
from PIL import Image,ImageDraw,ImageFont
import numpy as np
root=pathlib.Path(__file__).resolve().parents[1];S=(root/'tools/validate_circuit_gl.py').read_text().split('programs=json.loads')[0].replace('W,H=960,540','W,H=1600,900').replace("ROOT=pathlib.Path(__file__).resolve().parents[1]","ROOT=pathlib.Path(__file__).resolve().parents[1]")
exec(S)
vs="""#version 300 es
precision highp float;
layout(location=0) in vec3 position;layout(location=1) in vec3 normal;layout(location=2) in vec3 color;
uniform mat4 mvp;out vec3 n,p,c;
void main(){gl_Position=mvp*vec4(position,1.);n=normal;p=position;c=color;}
"""
frag="""#version 300 es
precision highp float;
in vec3 n,p,c;out vec4 pixel;
void main(){vec3 N=normalize(n);float sun=max(0.,dot(N,normalize(vec3(-.62,.57,.54))));vec3 col=c*(.38+.76*sun);
pixel=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1.);}
"""
pr=program(vs,frag)
def mesh(d):
 p=np.asarray(d['position'],np.float32).reshape(-1,3);ns=np.asarray(d['normal'],np.float32).reshape(-1,3);col=np.asarray(d['color'],np.float32).reshape(-1,3) if d['color'] is not None else np.tile([.055,.06,.065],(len(p),1)).astype(np.float32)
 v=np.ascontiguousarray(np.column_stack([p,ns,col]),np.float32);ind=np.ascontiguousarray(d['index'],np.uint32);va=U();vb=U();ib=U()
 G.glGenVertexArrays(1,C.byref(va));G.glBindVertexArray(va);G.glGenBuffers(1,C.byref(vb));G.glBindBuffer(0x8892,vb);G.glBufferData(0x8892,v.nbytes,v.ctypes.data,0x88E4)
 G.glGenBuffers(1,C.byref(ib));G.glBindBuffer(0x8893,ib);G.glBufferData(0x8893,ind.nbytes,ind.ctypes.data,0x88E4)
 for j in range(3):G.glEnableVertexAttribArray(j);G.glVertexAttribPointer(j,3,0x1406,0,36,P(j*12))
 return va,len(ind)
def view(eye,target):
 eye=np.array(eye,float);target=np.array(target,float);z=eye-target;z/=np.linalg.norm(z);x=np.cross([0,1,0],z);x/=np.linalg.norm(x);y=np.cross(z,x)
 v=np.eye(4);v[:3,:3]=[x,y,z];v[:3,3]=-v[:3,:3]@eye
 f=1/np.tan(np.radians(48)/2);p=np.zeros((4,4));p[0,0]=f/(W/H);p[1,1]=f;p[2,2]=(650+.2)/(.2-650);p[2,3]=2*650*.2/(.2-650);p[3,2]=-1;return p@v
def image(d,mvp):
 G.glViewport(0,0,W,H);G.glEnable(0x0B71);G.glClearColor(.63,.76,.88,1);G.glClear(0x4100);G.glUseProgram(pr);uniform(pr,'mvp',mvp)
 for k in ['terrain','road']:
  va,n=mesh(d[k]);G.glBindVertexArray(va);G.glDrawElements(4,n,0x1405,None)
 G.glFinish();assert G.glGetError()==0
 out=np.empty((H,W,4),np.uint8);G.glReadPixels(0,0,W,H,0x1908,0x1401,out.ctypes.data);return out[::-1,:,:3].copy()
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',28)
stats={}
for name,(eye,target) in {'alpine':([-120,180,170],[-75,15,87]),'canyon':([100,175,-105],[66,20,-55])}.items():
 mvp=view(eye,target);imgs=[image(json.loads((root/'bake'/f'{name}-{lab}-native.json').read_text()),mvp) for lab in ('before','after')]
 board=Image.new('RGB',(3200,948),(20,24,29));dd=ImageDraw.Draw(board)
 for k,lab in enumerate(['V59 actual terrain geometry','Candidate actual erosion geometry']):
  dd.text((k*1600+15,5),name.title()+' · '+lab+' · native inspection lighting',font=font,fill=(255,255,255));board.paste(Image.fromarray(imgs[k]),(k*1600,48))
 board.save(root/'bake'/f'{name}-native-compare.jpg',quality=92)
 diff=np.abs(imgs[0].astype(np.int16)-imgs[1].astype(np.int16)).max(2)
 stats[name]={'changedPixels_gt5_pct':float((diff>5).mean()*100),'changedPixels_any_pct':float((diff>0).mean()*100),'drawCallsPerFrame':2,'actualTerrainAndRoadBuffers':True,'inspectionLightNotGameRenderer':True}
(root/'bake/native-diagnostic.json').write_text(json.dumps(stats,indent=2));print(stats)
