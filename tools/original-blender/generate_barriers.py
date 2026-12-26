"""Shared closed, bank-following barrier data for Blender and Three.js."""
import json,math
from pathlib import Path
D=Path(__file__).parent
road=json.loads((D/'cascade-road.json').read_text());N=len(road)
def point(i,s,d,h):
 a=road[(i-1)%N];b=road[(i+1)%N];p=road[i%N];dx=b[0]-a[0];dz=b[2]-a[2];L=math.hypot(dx,dz)
 return [round(p[0]+s*d*dz/L,5),round(p[1]+h,5),round(p[2]-s*d*dx/L,5)]
# Outward expansion: do not encroach on the previous racing width.
profiles={
 'concrete':[(4.74,-.79),(6.74,-.79),(6.84,-.68),(6.84,-.15),(6.70,.02),(4.74,.02)],
 # Wide, double rolled safety beams, with chamfered edges and recessed stripe.
 'railLower':[(5.98,.30),(6.05,.25),(6.61,.25),(6.70,.32),(6.70,.48),(6.61,.53),(6.05,.53),(5.98,.46)],
 'railUpper':[(5.98,.61),(6.05,.56),(6.61,.56),(6.70,.63),(6.70,.79),(6.61,.84),(6.05,.84),(5.98,.77)],
 'rubStrip':[(5.965,.36),(5.98,.35),(6.02,.35),(6.02,.43),(5.98,.43),(5.965,.42)],
 'rubStripHigh':[(5.965,.67),(5.98,.66),(6.02,.66),(6.02,.74),(5.98,.74),(5.965,.73)],
}
meshes={}
for name,profile in profiles.items():
 verts=[];faces=[];M=len(profile)
 for s in (-1,1):
  off=len(verts)
  for i in range(N):verts.extend(point(i,s,d,h) for d,h in profile)
  for i in range(N):
   for j in range(M):
    a=off+i*M+j;b=off+((i+1)%N)*M+j;c=off+((i+1)%N)*M+(j+1)%M;d=off+i*M+(j+1)%M
    f=[a,d,c,b] if s==1 else [a,b,c,d];faces.append(f)
 meshes[name]={'vertices':verts,'quads':faces}
# Widened curbs, alternating red/ivory at exactly the original segment cadence.
curbs={}
for s in (-1,1):
 verts=[];faces=[];colors=[]
 for i in range(N):
  verts+= [point(i,s,4.73,.071),point(i,s,5.88,.071)]
 for i in range(N):
  j=(i+1)%N;f=[i*2,j*2,j*2+1,i*2+1] if s==1 else [i*2,i*2+1,j*2+1,j*2];faces.append(f);colors.append((i//4)%2)
 curbs[str(s)]={'vertices':verts,'quads':faces,'colors':colors}
posts=[];reflectors=[];seams=[]
for s in (-1,1):
 for i in range(0,N,6):
  a=road[(i-1)%N];b=road[(i+1)%N];yaw=math.atan2(b[0]-a[0],b[2]-a[2])
  posts.append([*point(i,s,6.35,.45),round(yaw,5)])
  reflectors.append([*point(i,s,5.935,.71),round(yaw,5)])
 for i in range(0,N,4):
  # Physical joint grooves across the kerb surface.
  a=road[(i-1)%N];b=road[(i+1)%N];yaw=math.atan2(b[0]-a[0],b[2]-a[2])
  seams.append([*point(i,s,5.305,.075),round(yaw,5)])
json.dump({'version':1,'meshes':meshes,'curbs':curbs,'posts':posts,'reflectors':reflectors,'seams':seams},open(D/'cascade-barriers.json','w'),separators=(',',':'))
print('Guardrail posts:',len(posts),'reflectors:',len(reflectors),'kerb seams:',len(seams))
