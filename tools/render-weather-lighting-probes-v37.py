#!/usr/bin/env python3
"""Matched linear-HDR probe visualization using the actual shipped maps.
This diagnostic directly samples the same equirectangular coordinates as
Three, with simplified material lobes. Not gameplay, not a replica of
Three PMREM/BRDF or the color LUT, and not a GPU benchmark.
"""
from pathlib import Path
import importlib.util,sys
import numpy as np
from scipy.ndimage import gaussian_filter,map_coordinates
from PIL import Image,ImageDraw,ImageFont
dep=Path(__file__).with_name('bake-weather-hdri-v37.py')
spec=importlib.util.spec_from_file_location('rgbe',dep);rgbe=importlib.util.module_from_spec(spec);spec.loader.exec_module(rgbe)
ROOT=dep.resolve().parents[1];OUT=Path(sys.argv[1]);OUT.mkdir(parents=True,exist_ok=True)
profiles={'sun':(.47,.47,3.25,(1.,.78,.52),(.37,.48,.23)),'rain':(.55,.80,1.0,(.74,.83,1.),(.34,.42,.39)),'snow':(.47,.74,1.6,(.9,.95,1.),(.68,.74,.81)),'night':(.14,.95,.46,(.45,.63,1.),(.13,.19,.26))}
def tonemap(rgb):
    v=np.maximum(rgb,0);v=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14);v=np.clip(v,0,1)
    return np.uint8(np.clip(np.where(v<.0031308,v*12.92,1.055*v**(1/2.4)-.055)*255+.5,0,255))
def sample(env,d):
    phi=np.arctan2(d[...,2],d[...,0]);elev=np.arcsin(np.clip(d[...,1],-1,1))
    v=(.5-elev/np.pi)*env.shape[0]-.5;u=(phi/(2*np.pi)+.5)*env.shape[1]-.5
    y=np.clip(v,0,env.shape[0]-1);x=np.mod(u,env.shape[1])
    return np.stack([map_coordinates(env[...,j],[y,x],order=1,mode='grid-wrap') for j in range(3)],axis=-1)
def sphere(env,w,metal,paint,blur):
    n=112;y,x=np.mgrid[:n,:n];x=(x+.5-n/2)/(n*.475);y=(n/2-y-.5)/(n*.475);r=x*x+y*y;inside=r<=1;z=np.sqrt(np.maximum(0,1-r))
    view=np.array([0,.34,.9404]);view/=np.linalg.norm(view);right=np.array([1,0,0]);up=np.cross(view,right)
    normal=x[...,None]*right+y[...,None]*up+z[...,None]*view
    reflected=2*z[...,None]*normal-view
    # Smooth angular material lobe sampled in panorama; not PMREM.
    smooth=gaussian_filter(env,(blur,blur,0),mode=('nearest','wrap','nearest')) if blur else env
    reflected_color=sample(smooth,reflected)
    skyColor=np.asarray(profiles[w][3]);groundColor=np.asarray(profiles[w][4])
    skyMix=(normal[...,1]+1)*.5;ambient=(skyColor*skyMix[...,None]+groundColor*(1-skyMix[...,None]))*(.14 if w=='night' else .30)
    sun=np.array([-80.,46.,39.]);sun/=np.linalg.norm(sun)
    nd=np.maximum(0,normal@sun);direct=profiles[w][2]*.32*nd[...,None]*skyColor
    col=reflected_color if metal else np.asarray(paint)*(ambient+direct)*.95+reflected_color*(.055+.25*(1-z[...,None])**5)
    result=np.zeros((n,n,4),np.uint8);result[...,:3]=tonemap(col);result[...,3]=inside*255
    return Image.fromarray(result,'RGBA')
def panorama(env):
    # Same exposure/curve for each paired map.
    return Image.fromarray(tonemap(env),'RGB').resize((316,158),Image.Resampling.LANCZOS)
base=rgbe.read_rgbe(ROOT/'assets/runtime/meadow_2_2k.hdr').reshape(256,4,512,4,3).mean(axis=(1,3))
font=lambda size,bold=False:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if bold else '')+'.ttf',size)
sheet=Image.new('RGB',(724,1260),(20,31,40));draw=ImageDraw.Draw(sheet)
draw.text((16,12),'Weather IBL • same material probe',font=font(23,True),fill='#f8e4bc')
draw.text((16,43),'Actual HDR assets + simplified probe shading · not gameplay',font=font(12),fill='#cae0df')
draw.text((16,67),'V36 · same daylight HDRI',font=font(14,True),fill='#fce2bc')
draw.text((370,67),'V37 · weather-specific HDRI',font=font(14,True),fill='#cbeee0')
for k,(w,(prev,new,*_)) in enumerate(profiles.items()):
    alt=base if w=='sun' else rgbe.read_rgbe(ROOT/'assets/runtime'/f'meadow-weather-v37-{w}.hdr')
    for i,(env,strength) in enumerate([(base,prev),(alt,new)]):
        env=env*strength;x=16+i*354;y=100+k*286
        draw.text((x,y),w.upper()+f' · IBL × {strength:.2f}',font=font(14,True),fill='#f7f1d8')
        sheet.paste(panorama(env),(x,y+23))
        for j,(metal,color,blur) in enumerate([(True,(1,1,1),.6),(False,(.55,.022,.032),2.1)]):
            im=sphere(env,w,metal,color,blur);sheet.paste(im,(x+35+j*142,y+176),im)
draw.text((16,1240),'Sunny Cascade intentionally identical; generated sunny reflection alignment handled in engine.',font=font(12),fill='#b3d2d3')
sheet.save(OUT/'weather-probe-comparison.png')
