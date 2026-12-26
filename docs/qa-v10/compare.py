#!/usr/bin/env python3
"""Lay out unmodified game captures; labels and spacing are outside the frames."""
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageFont
root=Path(__file__).parent
before,after=map(Path, sys.argv[1:3]);out=Path(sys.argv[3]) if len(sys.argv)>3 else root
out.mkdir(parents=True,exist_ok=True)
try: head,small=(ImageFont.truetype('DejaVuSans-Bold.ttf',26),ImageFont.truetype('DejaVuSans.ttf',18))
except OSError: head=small=ImageFont.load_default()

def sheet(file,title,rows):
 W=1360;gap=16;colw=(W-3*gap)//2;header=93;rowh=360;bg=(14,25,31);im=Image.new('RGB',(W,header+len(rows)*rowh+14),bg);d=ImageDraw.Draw(im)
 d.text((gap,12),title,fill='#f0f6f4',font=head);d.text((gap,58),'V9  /  BEFORE',fill='#cfdee0',font=small);d.text((2*gap+colw,58),'V10  /  AFTER',fill='#aee7ce',font=small)
 for j,(key,name) in enumerate(rows):
  y=header+j*rowh;d.text((gap,y-3),name,fill='#daebf0',font=small)
  for idx,dir in enumerate([before,after]):
   f=Image.open(dir/(key+'.jpg')).convert('RGB');f.thumbnail((colw,rowh-44),Image.Resampling.LANCZOS);left=gap+(gap+colw)*idx;top=y+26;d.rectangle((left,top,left+colw-1,top+rowh-45),fill='#101d24');im.paste(f,(left+(colw-f.width)//2,top+(rowh-44-f.height)//2))
 im.save(out/file,'JPEG',quality=88,subsampling=0,optimize=True)
sheet('bridge-comparison.jpg','DRIVE MANIAC  /  Same underpass, same camera', [('under-cliff','Lower road, low side angle'),('under-pier','On approach, horizon partly blocked by pier and rock')]);
sheet('surface-comparison.jpg','CASCADE COVE  /  Same road, same angle', [('dry-corner','Dry asphalt'),('wet-corner','Rain'),('snow-corner','Snow')]);
