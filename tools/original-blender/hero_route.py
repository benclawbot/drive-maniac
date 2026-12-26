import math,json
from pathlib import Path
import numpy as np
D=Path(__file__).parent
# Closed grade-separated switchback route; units metres, Z up.
C=np.array([(0,0,19),(10,11,20),(24,24,23),(40,26,25),(52,17,23),(54,2,20),(46,-10,17),(34,-9,15),(29,1,14),(21,3,12),(16,-5,11),(22,-17,9),(14,-27,8),(4,-23,7),(0,-11,7),(0,0,7),(-12,14,8),(-28,24,10),(-43,20,11),(-49,7,12),(-42,-4,13),(-30,-4,15),(-24,-15,17),(-31,-26,18),(-19,-36,20),(-5,-28,20),(-7,-12,19)])
# Smooth Catmull Rom; resample by actual distance.
pts=[]
for k in range(len(C)):
 a,b,c,d=[C[i%len(C)] for i in (k-1,k,k+1,k+2)]
 for t in np.linspace(0,1,64,endpoint=False):pts.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
pts=np.array(pts);closed=np.vstack([pts,pts[0]]);cum=np.r_[0,np.cumsum(np.linalg.norm(np.diff(closed,axis=0),axis=1))];L=cum[-1];s=np.linspace(0,L,1000,endpoint=False);pts=np.stack([np.interp(s,cum,closed[:,i]) for i in range(3)],1)
# Smooth curvature transitions and enlarge only the course footprint so border offsets cannot fold over.
sigma=12;ks=np.arange(-sigma*3,sigma*3+1);ww=np.exp(-.5*(ks/sigma)**2);ww/=ww.sum();pts=sum(np.roll(pts,int(k),axis=0)*w for k,w in zip(ks,ww));pts[:,:2]*=1.18
closed=np.vstack([pts,pts[0]]);cum=np.r_[0,np.cumsum(np.linalg.norm(np.diff(closed,axis=0),axis=1))];L=cum[-1];s=np.linspace(0,L,1000,endpoint=False);pts=np.stack([np.interp(s,cum,closed[:,i]) for i in range(3)],1)
d=np.roll(pts,-1,axis=0)-np.roll(pts,1,axis=0);t=d/np.linalg.norm(d,axis=1)[:,None];n=np.stack([-t[:,1],t[:,0],np.zeros(len(t))],1);n/=np.linalg.norm(n,axis=1)[:,None]
# bank from smoothed signed curvature, capped 7 degrees, ramp-like crest at southern approach.
signed=np.arctan2(t[:,1],t[:,0]);dif=np.angle(np.exp(1j*(np.roll(signed,-1)-np.roll(signed,1))));bank=np.clip(dif/(2*L/len(pts))*1.3,-.12,.12)
data={'length':float(L),'width':9.4,'road':np.round(pts,5).tolist(),'normal':np.round(n,6).tolist(),'bank':np.round(bank,6).tolist()}
json.dump(data,open(D/'hero-route.json','w'),separators=(',',':'))
# Collision audit: ignore connected neighboring segments within 20m along route; crossings need 5m clearance.
A=np.linalg.norm(pts[:,None,:2]-pts[None,:,:2],axis=2);idx=np.arange(len(pts));ds=np.abs(idx[:,None]-idx[None,:]);arc=np.minimum(ds,len(pts)-ds)*L/len(pts);Z=np.abs(pts[:,None,2]-pts[None,:,2]);bad=(A<9.4)&(Z<5)&(arc>20)
print('L=',L,'max slope=',np.max(abs(t[:,2]/np.linalg.norm(t[:,:2],axis=1))),'low-clearance pairs',np.sum(bad)//2)
d=np.roll(pts,-1,axis=0)-pts;angle=np.arctan2(d[:,1],d[:,0]);r=np.linalg.norm(d[:,:2],axis=1)/np.maximum(abs(np.angle(np.exp(1j*(np.roll(angle,-1)-angle)))),1e-7);print('Minimum horizontal curve radius',float(r.min()));assert float(r.min())>6.2;assert not np.any(bad)
if np.any(bad):
 pairs=np.argwhere(np.triu(bad));print('first/last',[(i,j,pts[i].round(1).tolist(),pts[j].round(1).tolist()) for i,j in pairs[::max(1,len(pairs)//12)][:12]])
try:
 import matplotlib.pyplot as plt
 plt.figure(figsize=(8,6));plt.scatter(pts[:,0],pts[:,1],c=pts[:,2],cmap='viridis',s=8);plt.scatter(C[:,0],C[:,1],s=15,c='black');
 for i,p in enumerate(C):plt.text(p[0],p[1],str(i),fontsize=8)
 plt.axis('equal');plt.colorbar();plt.savefig('/tmp/hero-route.png',dpi=130)
except ImportError:pass
