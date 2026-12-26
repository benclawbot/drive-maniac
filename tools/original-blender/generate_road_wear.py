"""Deterministic shared road-detail data, independent of Blender / Three."""
import json, math, random
from pathlib import Path
D=Path(__file__).parent
r=random.Random(8167)
road=json.loads((D/'cascade-road.json').read_text())
N=len(road)
def sample(t,offset=0,h=0):
 i=int(math.floor(t)); u=t-i;i%=N;j=(i+1)%N
 def side(k):
  a=road[(k-1)%N];b=road[(k+1)%N];dx=b[0]-a[0];dz=b[2]-a[2];s=math.hypot(dx,dz);return (dz/s,-dx/s)
 n,m=side(i),side(j)
 return [round((1-u)*(road[i][0]+n[0]*offset)+u*(road[j][0]+m[0]*offset),5),round((1-u)*road[i][1]+u*road[j][1]+h,5),round((1-u)*(road[i][2]+n[1]*offset)+u*(road[j][2]+m[1]*offset),5)]
layers={}
def strip(kind,seq,h):
 out=layers.setdefault(kind,[])
 for (t,d,w),(T,D,W) in zip(seq,seq[1:]):
  a=sample(t,d-w/2,h);b=sample(t,d+w/2,h);c=sample(T,D-W/2,h);e=sample(T,D+W/2,h)
  out.extend([a,c,b,b,c,e])
# Edge white paint with worn interruptions, plus dark dirt accumulation.
for s in (-1,1):
 for i in range(N):
  if r.random()>.037:strip('edgepaint',[(i,s*4.56,.105),(i+1,s*4.56,.105)],.024)
  strip('edgegrit',[(i,s*4.73,.13+r.random()*.10),(i+1,s*4.73,.13+r.random()*.10)],.018)
# skid history: wide faded burnished ribbons with narrower rubber streaks, varying lengths.
for k in range(68):
 start=r.uniform(0,N);count=r.randint(9,32);side=r.choice([-1,1]);base=r.uniform(-2.4,2.4);swing=r.uniform(.2,1.0)*side
 for offset in [-.76,.76]:
  seq=[]
  for j in range(count+1):
   u=j/count;d=base+offset+swing*math.sin(u*math.pi)+.12*math.sin(j*.3+k)
   width=max(.012,(.10+.10*math.sin(u*math.pi))*min(1,u*7,(1-u)*7))
   seq.append((start+j,d,width))
  strip(r.choice(['rubber_light','rubber_dark','rubber_light']),seq,.021)
# Irregular sealant cracks and old patch edges, not random road-wide zebra stripes.
for k in range(120):
 t=r.uniform(0,N);d=r.uniform(-4.4,4.4);n=r.randint(3,9);seq=[]
 for j in range(n):
  d=max(-4.4,min(4.4,d+r.uniform(-.17,.17)));t+=r.uniform(.13,.55)
  seq.append((t,d,r.uniform(.015,.045)))
 strip('crack',seq,.024)
# Patch repairs: short irregular resurfacing areas, modulate material subtly.
for k in range(55):
 t=r.uniform(0,N);d=r.uniform(-3.8,3.8);w=r.uniform(.25,1.2);n=r.randint(4,11)
 seq=[(t+j,d+.12*math.sin(j*.7+k),w*(.65+r.random()*.35)*(.55 if j in (0,n) else 1)) for j in range(n+1)]
 strip('patch',seq,.015)
# Physical gravel/rubber marbles/dead leaves and curb chipped paint. All reuse shared geometry.
instances=[]
for k in range(2500):
 t=r.uniform(0,N);s=r.choice([-1,1]);d=s*r.uniform(4.04,4.74)
 typ=r.choices(['gravel','rubber','leaf'],[52,39,9])[0]
 z=r.uniform(.022,.042);scale=r.uniform(.035,.105) if typ!='leaf' else r.uniform(.06,.14)
 p=sample(t,d,z);instances.append([typ,*p,round(scale,4),round(r.random()*6.283,4),round(r.uniform(.55,1.4),4)])
for i in range(0,N,2):
 for s in (-1,1):
  for k in range(r.randint(1,4)):
   t=i+r.random()*1.8;d=s*r.uniform(4.79,5.30)
   p=sample(t,d,.078)
   instances.append(['chip',*p,round(r.uniform(.035,.11),4),round(r.random()*6.283,4),round(r.uniform(.4,1.2),4)])
json.dump({'version':1,'layers':layers,'instances':instances},open(D/'cascade-wear.json','w'),separators=(',',':'))
print({k:len(v)//3 for k,v in layers.items()},len(instances))
