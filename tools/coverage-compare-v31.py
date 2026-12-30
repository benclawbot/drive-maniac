#!/usr/bin/env python3
"""Compare two reproducible native scene-coverage runs and create diagnostic
contact sheets. All pictures are simplified geometry renders, not gameplay."""
import json,pathlib,sys,statistics
from PIL import Image,ImageDraw,ImageFont
from collections import OrderedDict
import numpy as np
before,after,out=map(pathlib.Path,sys.argv[1:4]);out.mkdir(parents=True,exist_ok=True)
labels=sys.argv[4:6] or ['V30','V31']
if len(labels)!=2:raise ValueError('Supply both before and after labels')
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(size,bold=False):return ImageFont.truetype(BOLD if bold else FONT,size)
def load(d,id):return json.loads((d/id/'metrics.json').read_text())
def pct(x):return f'{100*x:.1f}%'
def eligible(frame):
 return not frame['underBridge'] and frame['bareLandPixels']+frame['scenicPixels']>234*506*.04
def metrics(doc):
 frames=[f for f in doc['frames'] if eligible(f)]
 standard=[f for f in frames if f['view']=='fixed-start' and f['frameIndex']<25]
 values=[f['sceneryCoverage'] for f in frames]
 upper=[f['upperCoverage'] for f in frames]
 tri=[f['triangles'] for f in frames];draw=[f['drawCalls'] for f in frames]
 poor=set(f['frameIndex'] for f in standard if f['sceneryCoverage']<.12 and f['upperCoverage']<.12)
 # Circular consecutive sampled stations with <12% cover in both regions.
 longest=0;run=0
 for i in range(50):
  run=run+1 if i%25 in poor else 0;longest=max(longest,min(run,25))
 return dict(frames=len(frames),median=statistics.median(values),p10=float(np.percentile(values,10)),upperMedian=statistics.median(upper),upperP10=float(np.percentile(upper,10)),bareRunMetres=longest*doc['length']/25,medianTriangles=statistics.median(tri),p95Triangles=float(np.percentile(tri,95)),maxTriangles=max(tri),medianDrawCalls=statistics.median(draw),p95DrawCalls=float(np.percentile(draw,95)),maxDrawCalls=max(draw),roadVertexPenetrations=len(doc['audit']['hits']),dynamicRoadVertexPenetrations=len(doc.get('dynamicAudit',{}).get('hits',[])),dynamicScenerySamples=doc.get('dynamicAudit',{}).get('objects',0),sceneryObjects=doc['audit']['objects'],sceneryInstancesMedian=statistics.median(f['sceneryInstances'] for f in frames),sceneryTrianglesMedian=statistics.median(f['sceneryTriangles'] for f in frames))
def paste_image(sheet,root,id,f,x,y,w,h):
 im=Image.open(root/id/f['image']).convert('RGB');im.thumbnail((w,h),Image.Resampling.LANCZOS);sheet.paste(im,(x+(w-im.width)//2,y+(h-im.height)//2))
 result=f"Cover {pct(f['sceneryCoverage'])} · upper {pct(f['upperCoverage'])}"
 return result
order=['vineyard','alpine','neon','rainforest','canyon','docks','zen','autumn','island']
summary={}
w,h=200,432;row_h=h+90;W=2*w+70;H=100+len(order)*row_h
sheet=Image.new('RGB',(W,H),(14,29,38));d=ImageDraw.Draw(sheet)
d.text((20,12),'Circuit density diagnosis',font=font(21,True),fill='#f8e4a4')
d.text((20,41),'Actual meshes · geometry-only · not gameplay',font=font(11),fill='#a9d8dd')
d.text((20,68),labels[0]+' BEFORE',font=font(14,True),fill='#fff0b0');d.text((w+45,68),labels[1]+' AFTER',font=font(14,True),fill='#a4f5c6')
for j,id in enumerate(order):
 old,new=load(before,id),load(after,id)
 mb,ma=metrics(old),metrics(new);summary[id]={'before':mb,'after':ma}
 # Lowest upper half on a valid scene; use same station, pose and viewport after.
 eligible_old=[f for f in old['frames'] if eligible(f) and f['view']=='fixed-start' and f['frameIndex']<25]
 worst=min(eligible_old,key=lambda f:f['upperCoverage']+.2*f['sceneryCoverage']);updated=new['frames'][worst['frameIndex']]
 y=100+j*row_h
 d.text((20,y),f"{old['name']} · station {worst['station']:.0f}",font=font(14,True),fill='#f0f6ef')
 left=paste_image(sheet,before,id,worst,20,y+25,w,h);right=paste_image(sheet,after,id,updated,w+45,y+25,w,h)
 d.text((20,y+h+32),left,font=font(10),fill='#dbe8e5');d.text((w+45,y+h+32),right,font=font(10),fill='#dbe8e5')
 d.text((20,y+h+50),f"Lap median {pct(mb['median'])} → {pct(ma['median'])}    Sparse run {mb['bareRunMetres']:.0f} → {ma['bareRunMetres']:.0f} m",font=font(11),fill='#b7d4d5')
sheet.save(out/'all-circuits-geometry-diagnostic.png')
old,new=load(before,'vineyard'),load(after,'vineyard')
sheet=Image.new('RGB',(3*(w+12)+30,2*(h+48)+112),(14,29,38));d=ImageDraw.Draw(sheet)
d.text((15,12),'Golden Harvest: screenshot investigation',font=font(20,True),fill='#f8e4a4')
d.text((15,39),'Native depth-tested actual geometry · simplified material colours · NOT gameplay screenshots',font=font(11),fill='#b8dfe1')
# Screenshot-specific station 140 / 160 / 180 and same camera.
for j,index in enumerate([25,26,27]):
 for row,(root,doc,label) in enumerate([(before,old,labels[0]),(after,new,labels[1])]):
  frame=doc['frames'][index];x=15+j*(w+12);y=67+row*(h+52)
  d.text((x,y),f'{label} • station {frame["station"]:.0f}',font=font(13,True),fill='#fff2c8')
  desc=paste_image(sheet,root,'vineyard',frame,x,y+17,w,h);d.text((x,y+h+22),desc,font=font(11),fill='#dbe8e5')
sheet.save(out/'golden-harvest-geometry-diagnostic.png')
sheet=Image.new('RGB',(486,580),(14,29,38));d=ImageDraw.Draw(sheet)
d.text((12,8),'Golden Harvest • 4.8 s race',font=font(20,True),fill='#f8e4a4')
d.text((12,36),'Exact simulated station 175.37 m · geometry-only diagnostic',font=font(12),fill='#b8dfe1')
d.text((12,53),'NOT gameplay screenshots; simplified material lighting',font=font(11),fill='#b8dfe1')
for col,(root,doc,label) in enumerate([(before,old,labels[0]+' BEFORE'),(after,new,labels[1]+' AFTER')]):
 frame=doc['frames'][53];x=12+col*240
 d.text((x,77),label,font=font(13,True),fill='#fff2c8')
 desc=paste_image(sheet,root,'vineyard',frame,x,98,225,448)
 d.text((x,552),desc,font=font(11),fill='#dbe8e5')
sheet.save(out/'golden-harvest-exact-4-8s.png')
old_neon,new_neon=load(before,'neon'),load(after,'neon')
sheet=Image.new('RGB',(486,580),(14,29,38));d=ImageDraw.Draw(sheet)
d.text((12,8),'Neon Midnight • race start',font=font(20,True),fill='#f8e4a4')
d.text((12,36),'Matched portrait starting camera · geometry-only diagnostic',font=font(12),fill='#b8dfe1')
d.text((12,53),'NOT gameplay screenshots; simplified material lighting',font=font(11),fill='#b8dfe1')
for col,(root,doc,label) in enumerate([(before,old_neon,labels[0]+' BEFORE'),(after,new_neon,labels[1]+' AFTER')]):
 frame=doc['frames'][0];x=12+col*240
 d.text((x,77),label,font=font(13,True),fill='#fff2c8')
 paste_image(sheet,root,'neon',frame,x,98,225,448)
 d.text((x,552),f"Car pixels {frame['classes'][8]} · road {frame['classes'][2]}",font=font(11),fill='#dbe8e5')
sheet.save(out/'neon-midnight-start.png')
summary['neonStart']=[{k:f[k] for k in ['sceneryCoverage','upperCoverage','triangles','drawCalls','classes']} for f in [old_neon['frames'][0],new_neon['frames'][0]]]
summary['screenshotStation']=[{'station':old['frames'][i]['station'],'view':old['frames'][i]['view'],'before':{k:old['frames'][i][k] for k in ['sceneryCoverage','upperCoverage','triangles','drawCalls']},'after':{k:new['frames'][i][k] for k in ['sceneryCoverage','upperCoverage','triangles','drawCalls']}} for i in [25,26,27,53]]
(out/'summary.json').write_text(json.dumps(summary,indent=2))
for id in order:
 a,b=summary[id]['before'],summary[id]['after']
 print(f"{id:10s} Scenery median {pct(a['median']):>6} → {pct(b['median']):>6} | upper p10 {pct(a['upperP10']):>6} → {pct(b['upperP10']):>6} | sparse run {a['bareRunMetres']:.0f}→{b['bareRunMetres']:.0f}m | tris p95 {a['p95Triangles']:.0f}→{b['p95Triangles']:.0f} | draws p95 {a['p95DrawCalls']:.0f}→{b['p95DrawCalls']:.0f} | lane vertices {b['roadVertexPenetrations']} static, {b['dynamicRoadVertexPenetrations']} dynamic")
print('Screenshot-specific:',json.dumps(summary['screenshotStation']))
