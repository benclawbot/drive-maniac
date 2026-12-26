"""Paint original seamless materials for Drive Maniac. No photographs, generative AI or stock art.
    python tools/paint_scenery_v10.py   # Pillow / Numpy / Scipy; deterministic seed
The meadow is blades and low growing plants painted over soil, not colourized white noise.
The hand-painted crown atlas uses contiguous leaf sprays and padded RGB for clean mip edges.
"""
from pathlib import Path
from math import cos,sin,pi,hypot
import random
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates, distance_transform_edt
OUT=Path(__file__).resolve().parents[1]/'assets'/'pbr'
N=768; r=random.Random(20122026); rng=np.random.default_rng(20122026)
Y,X=np.mgrid[0:N,0:N]/N
def noise(k):
    q=rng.random((k,k));return np.clip(map_coordinates(q,[Y*k,X*k],order=3,mode='grid-wrap'),0,1)
def rgb(a):return np.rint(np.clip(a,0,255)).astype(np.uint8)
def color_scale(c,s):return tuple(max(0,min(255,int(q*s))) for q in c)
a,b,c,d,e=[noise(k) for k in [3,7,17,45,100]];v=noise(11); l0=.5*a+.3*b+.2*c
# A broad olive/sage mix with shaded dark earth showing through flattened fields.
base=np.stack([45+39*l0+19*c,55+41*l0+25*c,24+16*l0+9*c],axis=-1)
soil=np.clip((b+.3*(a-.5)-.70)*2.4,0,.36)[...,None]
base=base*(1-soil)+np.array([98,76,43])*soil
base+=(d[...,None]-.45)*18+(e[...,None]-.5)*9
img=Image.fromarray(rgb(base)); dr=ImageDraw.Draw(img)
def wrapping(points,draw):
    xx,yy=zip(*points)
    dx=([N] if min(xx)<0 else [])+([-N] if max(xx)>=N else [])+[0]
    dy=([N] if min(yy)<0 else [])+([-N] if max(yy)>=N else [])+[0]
    for x in dx:
        for y in dy:draw([(px+x,py+y) for px,py in points])
for i in range(53000):
    x,y=r.random()*N,r.random()*N;ix=int(x);iy=int(y)
    ang=(a[iy,ix]*3.6+b[iy,ix]*3.9)+r.gauss(0,.83)
    ln=(2+r.random()**1.3*12)*(.6+.7*b[iy,ix]);w=.35+r.random()**2*1.8;ux,uy=cos(ang),sin(ang);vx,vy=-uy,ux
    md=(x+ux*ln*.42+vx*w*.7,y+uy*ln*.42+vy*w*.7); end=(x+ux*ln,y+uy*ln)
    pts=[(x-vx*w*.62,y-vy*w*.62),(md[0]-vx*w*.46,md[1]-vy*w*.46),end,(md[0]+vx*w*.54,md[1]+vy*w*.54),(x+vx*w*.48,y+vy*w*.48)]
    warm=.33*c[iy,ix]+.4*v[iy,ix]+.27*r.random(); hue=((48+81*warm),(72+75*warm),(28+25*warm))
    col=color_scale(hue,.74+r.random()*.41)
    if i%5==0:
        center=[(xx+.7,yy+.9) for xx,yy in pts];wrapping(center,lambda pp:dr.polygon(pp,fill=color_scale(col,.52)))
    wrapping(pts,lambda pp:dr.polygon(pp,fill=col))
    if i%7==0:wrapping([md,end],lambda pp:dr.line(pp,fill=color_scale(col,1.21),width=1))
# Rounded clover/moss beds interrupt the predominantly ribbon-like grass. 
for i in range(550):
    x,y=r.random()*N,r.random()*N; t=r.random()
    for j in range(r.randint(5,14)):
        cx=(x+r.gauss(0,5))%N;cy=(y+r.gauss(0,4))%N;rad=r.uniform(.9,2.5); col=color_scale((72+38*t,97+40*t,42+9*t),r.uniform(.8,1.08))
        dr.ellipse((cx-rad,cy-rad*.61,cx+rad,cy+rad*.61),fill=col)
img.save(OUT/'meadow-original.jpg',quality=91,optimize=True)
# Fractured sedimentary slate: directional beds, interbeds, stone mineral/feldspar flecks.
a,b,c,d,e=[noise(k) for k in [4,9,25,83,131]]
phase=2*pi*(Y*7+X*0+np.sin(X*2*pi)*.14+(a-.5)*.88+.10*(b-.5))
fault=np.exp(-np.abs(np.sin(phase))*8)*np.clip((b-.23)*1.6,0,1)
grain=(d-.5)*13+(e-.5)*8
stone=93+30*a+20*b+13*c+grain
lich=np.clip((b-.71)*2.7,0,.32)*(.38+.62*c)
raw=np.stack([stone*1.06-fault*21,stone*.99-fault*22,stone*.89-fault*23],axis=-1)
raw=raw*(1-lich[...,None])+np.array([129,135,96])*lich[...,None]
Image.fromarray(rgb(raw)).save(OUT/'cliff-stone-original.jpg',quality=92,optimize=True)
# A 2 x 2 atlas of original crown sprays; tightly packed islands hold together at mip levels.
# Local pigment is neutral to work with each established species' instance colour.
S=320; im=Image.new('RGBA',(S*2,S*2)); painter=ImageDraw.Draw(im)
def paint_leaf(ox,oy,x,y,angle,L,W,val,kind):
    ux,uy=cos(angle),sin(angle);vx,vy=-uy,ux
    def xy(u,v):return (ox+x+u*ux+v*vx,oy+y+u*uy+v*vy)
    aL=[];aR=[]
    bends=r.uniform(-.19,.19)*W
    for j in range(21):
        t=j/20; sinus=max(0,sin(t*pi)); shape=sinus**(.65 if kind in [0,3] else 1.1)
        ser=1+.19*sin(t*pi*(8 if kind==3 else 12))**3
        u=(t-.13)*L; v=shape*bends
        aL.append(xy(u,v+W*shape*ser)); aR.append(xy(u,v-W*shape*(2-ser)*.87))
    clr=lambda n: tuple(int(max(0,min(255,q))) for q in (n,n*.994,n*.971))+(255,)
    painter.polygon(aL+aR[::-1],fill=clr(val))
    painter.polygon([aL[0],*aL,aL[-1]],fill=clr(val+12))
    painter.line([xy(-.11*L,0),xy(.34*L,bends*.7),xy(.82*L,0)],fill=clr(val-16),width=1)
    if L>50:
        for step in [.17,.29,.43,.55]:
            for side in [-1,1]:painter.line([xy(step*L,bends*.6),xy((step+.13)*L,side*W*.67)],fill=clr(val-9),width=1)
for kind in range(4):
    ox=(kind%2)*S;oy=(kind//2)*S
    cx,cy=159+r.uniform(-4,4),161+r.uniform(-3,3);rays=8 if kind in [0,3] else 9
    for ring in range(3):
        for j in range(rays):
            angle=(j+r.uniform(-.17,.17))*2*pi/rays+kind*.81+ring*.42
            radius=(55,29,6)[ring]+r.uniform(-7,7); stem=(cx+cos(angle)*radius,cy+sin(angle)*radius*.86)
            L=(81,78,70)[ring]+r.uniform(-10,7);W=L*r.uniform(.18,.29);v=(182,211,227)[ring]+r.randrange(-13,30)
            paint_leaf(ox,oy,*stem,angle+r.uniform(-.14,.14),L,W,v,kind)
            if ring==0:
                pos=(cx+cos(angle)*89,cy+sin(angle)*75);paint_leaf(ox,oy,*pos,angle+r.choice((-1,1))*.59,L*.58,W*.62,v-3,kind)
px=np.array(im);empty=px[:,:,3]==0;ind=distance_transform_edt(empty,return_distances=False,return_indices=True)
px[empty,:3]=px[ind[0][empty],ind[1][empty],:3] # prevent black halos in filtered premultiplied edges.
Image.fromarray(px).save(OUT/'leaf-cluster-original.png',optimize=True)
print('Painted original 768x768 turf and rock, 640x640 four-spray canopy atlas.')
