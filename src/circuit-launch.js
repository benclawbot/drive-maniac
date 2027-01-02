// A one-shot intent carried through the document navigation required to load
// immutable circuit assets. A regular link or refresh must still open the menu.
const VALID_WEATHER=['sun','rain','snow','night'],VALID_GRAPHICS=['auto','low','high','ultra','benchmark'];
const PARAMS=['dmstart','dmweather','dmgraphics','dmcorners','dmgas','dmbattle','dmtrial'];
export function circuitLaunchURL(input,trackId,{weather=null,graphics=null,cornerAssist=false,autoThrottle=false,championship=false,battle=false,timeTrial=false}={}){
 const u=new URL(input);
 u.searchParams.set('track',trackId);
 for(const k of ['qa','drive','frames','sample','weather','yaw','elev','zoom',...PARAMS])u.searchParams.delete(k);
 if(!championship)for(const k of ['cup','round'])u.searchParams.delete(k);
 u.searchParams.set('dmstart','1');
 if(!championship&&VALID_WEATHER.includes(weather))u.searchParams.set('dmweather',weather);
 if(VALID_GRAPHICS.includes(graphics))u.searchParams.set('dmgraphics',graphics);
 if(cornerAssist)u.searchParams.set('dmcorners','1');
 if(!championship&&timeTrial)u.searchParams.set('dmtrial','1');
 else if(!championship&&battle)u.searchParams.set('dmbattle','1');
 if(autoThrottle)u.searchParams.set('dmgas','1');
 return u.href;
}
export function readCircuitLaunch(input,actualTrackId,{qa=false,validCup=true}={}){
 const u=new URL(input),p=u.searchParams;
 if(qa||p.get('qa')||p.get('dmstart')!=='1'||p.get('track')!==actualTrackId||!validCup)return null;
 const weather=p.get('dmweather'),graphics=p.get('dmgraphics');
 return {...(p.get('dmtrial')==='1'&&!p.has('cup')?{timeTrial:true}:p.get('dmbattle')==='1'&&!p.has('cup')?{battle:true}:{}),weather:VALID_WEATHER.includes(weather)?weather:null,graphics:VALID_GRAPHICS.includes(graphics)?graphics:null,cornerAssist:p.get('dmcorners')==='1',autoThrottle:p.get('dmgas')==='1'};
}
export function clearCircuitLaunch(input){
 const u=new URL(input);for(const k of PARAMS)u.searchParams.delete(k);return u.href;
}
