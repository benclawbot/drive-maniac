// Deterministic offline deposition from actual compiled circuit mesh.
// Transport in metres on rectangular grid, climate-dependent rates.
#include <bits/stdc++.h>
using namespace std;const int W=133,H=133,N=W*H;
int dx[8]={-1,0,1,-1,1,-1,0,1},dz[8]={-1,-1,-1,0,0,1,1,1};
int main(int ac,char**av){
 if(ac!=9)return 1;string p=av[1];double sx=stod(av[2]),sz=stod(av[3]),bound=stod(av[4]),rain=stod(av[5]),wind=stod(av[6]),thermal=stod(av[7]),talus=stod(av[8]);vector<float> input(2*N);ifstream f(p+".guard.f32",ios::binary);f.read((char*)input.data(),input.size()*4);if(!f)return 2;
 vector<double>B(N),G(N),h(N),d(N),flow(N),sed(N),prior(N);vector<int> order(N);iota(order.begin(),order.end(),0);for(int i=0;i<N;i++){h[i]=B[i]=input[i];G[i]=input[N+i];}
 double rem=0,dep=0,wm=0,tm=0,hydroSq=0,windSq=0,thermalSq=0;
 auto apply=[&](){for(int i=0;i<N;i++)h[i]=clamp(h[i]+d[i],B[i]-bound*G[i],B[i]+bound*G[i]);};
 for(int pass=0;pass<38&&rain>0;pass++){
  sort(order.begin(),order.end(),[&](int a,int b){return h[a]>h[b];});fill(d.begin(),d.end(),0);fill(flow.begin(),flow.end(),rain);fill(sed.begin(),sed.end(),0);
  for(int q:order){int x=q%W,z=q/W,count=0,idx[8];double ws[8],sum=0,maxSlope=0;
   for(int j=0;j<8;j++){int a=x+dx[j],b=z+dz[j];if(a<0||a>=W||b<0||b>=H)continue;const int k=b*W+a;double sl=(h[q]-h[k])/hypot(dx[j]*sx,dz[j]*sz);if(sl<=1e-6)continue;const double w=pow(sl,1.55);idx[count]=k;ws[count++]=w;sum+=w;maxSlope=max(maxSlope,sl);}
   double cap=pow(min(flow[q],300.),.48)*pow(min(maxSlope,1.8),.78)*.088*rain,excess=cap-sed[q],guard=G[q];
   if(count==0){double m=min({sed[q],.095*guard,max(0.,B[q]+bound*guard-h[q])});d[q]+=m;dep+=m;continue;}
   if(excess>0){double m=min({excess*.32,.105*guard*clamp((flow[q]-rain)*.26,0.,1.),max(0.,h[q]-B[q]+bound*guard)});d[q]-=m;sed[q]+=m;rem+=m;}
   else {double m=min({-excess*.42,.095*guard,max(0.,B[q]+bound*guard-h[q])});d[q]+=m;sed[q]-=m;dep+=m;}
   for(int j=0;j<count;j++){double r=ws[j]/sum;flow[idx[j]]+=flow[q]*r;sed[idx[j]]+=sed[q]*r;}
  }apply();
 }
 for(int i=0;i<N;i++){prior[i]=h[i];hydroSq+=pow(h[i]-B[i],2);}
 // Prevailing WNW wind transports convex surface crests to lee side.
 for(int pass=0;pass<30&&wind>0;pass++){fill(d.begin(),d.end(),0);
  for(int z=1;z<H-1;z++)for(int x=1;x<W-1;x++){int q=z*W+x,k=q+1+(pass%3==0?W:0),u=q-1-(pass%3==0?W:0);double g=min(G[q],G[k]);if(g<=0)continue;
   double c=max(0.,h[q]-(h[k]+h[u])*.5),w=max(0.,h[q]-h[u]),lee=max(0.,h[q]-h[k]);
   double m=min({.09*wind,(.052*c+.013*w+.01*lee)*wind,max(0.,h[q]-B[q]+bound*G[q]),max(0.,B[k]+bound*G[k]-h[k])})*g;
   d[q]-=m;d[k]+=m;wm+=m;}apply();
 }
 for(int i=0;i<N;i++){windSq+=pow(h[i]-prior[i],2);prior[i]=h[i];}
 // Gravity/frost: only move material beyond the repose slope, conserving
 // the signed flux pair and clamping the cumulative protected residual.
 for(int pass=0;pass<28&&thermal>0;pass++){fill(d.begin(),d.end(),0);
  for(int z=1;z<H-1;z++)for(int x=1;x<W-1;x++){int q=z*W+x;for(int k:{q+1,q+W}){double g=min(G[q],G[k]);if(g<=0)continue;double diff=h[q]-h[k],over=max(0.,abs(diff)-talus*(k==q+1?sx:sz));int src=diff>0?q:k,dst=diff>0?k:q;
   double m=min({.16*thermal,over*.055*thermal,max(0.,h[src]-B[src]+bound*G[src]),max(0.,B[dst]+bound*G[dst]-h[dst])})*g;d[src]-=m;d[dst]+=m;tm+=m;}}
  apply();
 }
 vector<int8_t> out(N);double sq=0,maxD=0;int changed=0;for(int i=0;i<N;i++){thermalSq+=pow(h[i]-prior[i],2);int q=clamp((int)round((h[i]-B[i])*50),-125,125);out[i]=q;if(G[i]==0&&q)return 3;changed+=q!=0;maxD=max(maxD,abs(q*.02));sq+=pow(q*.02,2);}
 ofstream dst(p+".q8",ios::binary);dst.write((char*)out.data(),N);cout<<setprecision(10)<<"{\"changed\":"<<changed<<",\"rmsM\":"<<sqrt(sq/N)<<",\"maxM\":"<<maxD<<",\"hydraulicRmsM\":"<<sqrt(hydroSq/N)<<",\"windRmsM\":"<<sqrt(windSq/N)<<",\"thermalRmsM\":"<<sqrt(thermalSq/N)<<",\"waterErodedM3\":"<<rem*sx*sz<<",\"waterDepositedM3\":"<<dep*sx*sz<<",\"windMovedM3\":"<<wm*sx*sz<<",\"thermalMovedM3\":"<<tm*sx*sz<<"}\n";
}
