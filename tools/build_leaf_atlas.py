"""Original hand-painted-style leaf cluster decal. RGB neutral for livery-style tinting."""
from PIL import Image,ImageDraw
import math,random
from pathlib import Path
R=random.Random(627);im=Image.new('RGBA',(256,256));d=ImageDraw.Draw(im)
def leaf(cx,cy,a,length,width):
 ux,uy=math.cos(a),math.sin(a);vx,vy=-uy,ux
 p=[]
 for j in range(20):
  t=j/19;u=(t-.5)*length;w=math.sin(math.pi*t)**.8*width*(.8+.2*math.sin(t*math.pi*9))
  p.append((cx+u*ux+w*vx,cy+u*uy+w*vy))
 for j in range(19,-1,-1):
  t=j/19;u=(t-.5)*length;w=math.sin(math.pi*t)**.8*width*(.8+.2*math.sin(t*math.pi*9))
  p.append((cx+u*ux-w*vx,cy+u*uy-w*vy))
 c=R.randint(205,252);d.polygon(p,fill=(c,c,c,255));d.line((cx-ux*length*.4,cy-uy*length*.4,cx+ux*length*.43,cy+uy*length*.43),fill=(max(100,c-55),)*3+(210,),width=1)
 for k in [-.2,.04,.22]:
  x=cx+ux*length*k;y=cy+uy*length*k
  d.line((x,y,x+ux*length*.12+vx*width*.7,y+uy*length*.12+vy*width*.7),fill=(max(100,c-38),)*3+(180,),width=1)
  d.line((x,y,x+ux*length*.12-vx*width*.7,y+uy*length*.12-vy*width*.7),fill=(max(100,c-38),)*3+(180,),width=1)
for k in range(5):
 a=k*math.tau/5+.15;cx=128+math.cos(a)*28;cy=128+math.sin(a)*28
 d.line((128,128,cx+math.cos(a)*67,cy+math.sin(a)*67),fill=(134,134,134,255),width=2)
 for j in range(4):
  off=22+j*15;sgn=(-1)**j
  leaf(cx+math.cos(a)*off+math.cos(a+1.57)*sgn*R.uniform(9,19),cy+math.sin(a)*off+math.sin(a+1.57)*sgn*R.uniform(9,19),a+sgn*R.uniform(.35,.95),R.uniform(37,54),R.uniform(10,17))
leaf(128,128,1.2,65,17)
out=Path(__file__).resolve().parents[1]/'assets'/'pbr'/'leaf-cluster-original.png';im.save(out)
