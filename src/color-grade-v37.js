// Filmic, weather-specific grading baked into a compact log-HDR RGB lookup.
// The offline and analytic paths share the same coefficients. All values are
// display-referred sRGB after the curve; never apply another sRGB transform.
export const GRADE_SIZE=48, GRADE_MAX=32, GRADE_SHAPER=32;
export const GRADES=Object.freeze({
 sun:{exposure:1.03,saturation:1.48,contrast:1.14,bloom:.25,threshold:1.24,vignette:.045,shadows:[.982,1.0,1.026],highlights:[1.020,1.008,.986]},
 rain:{exposure:1.00,saturation:1.32,contrast:1.12,bloom:.26,threshold:1.28,vignette:.055,shadows:[.978,1.0,1.034],highlights:[.995,1.005,1.015]},
 snow:{exposure:.94,saturation:1.24,contrast:1.10,bloom:.14,threshold:1.48,vignette:.045,shadows:[.984,1.0,1.025],highlights:[1.,1.,1.]},
 night:{exposure:1.08,saturation:1.32,contrast:1.13,bloom:.47,threshold:.94,vignette:.075,shadows:[.955,.99,1.065],highlights:[1.021,1.004,.980]}
});
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const LUMA=[.2126,.7152,.0722];
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const fit=v=>(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
const srgb=x=>x<=.0031308?x*12.92:1.055*Math.pow(x,1/2.4)-.055;
function softScale(boost,limit){
 const k=.78,q=boost/Math.max(limit,1e-5);
 if(q<=k)return boost;
 const t=q-k;return limit*(k+(1-k)*t/(t+1-k));
}
function compress(c,l,boost=1,margin=1){
 const d=c.map(x=>x-l),hi=Math.max(...d),lo=-Math.min(...d);
 const limit=Math.min((1-l)/Math.max(hi,1e-4),l/Math.max(lo,1e-4));
 return d.map(x=>clamp(l+x*softScale(boost,limit*margin)));
}
export function gradeColor(rgb,g){
 let [r,a,b]=rgb.map(x=>Math.max(0,x)*g.exposure/.6);
 const h=[fit(.59719*r+.35458*a+.04823*b),fit(.076*r+.90834*a+.01566*b),fit(.0284*r+.13383*a+.83777*b)];
 const raw=[dot(h,[1.60475,-.53108,-.07367]),dot(h,[-.10208,1.10813,-.00605]),dot(h,[-.00327,-.07276,1.07602])];
 // Compress along the achromatic axis before clipping so a strong livery or
 // a lamp highlight retains its hue and luminance instead of hard RGB cuts.
 let l=clamp(dot(raw,LUMA)),c=compress(raw,l,1);
 c=c.map((v,i)=>v*mix(g.shadows[i],g.highlights[i],smooth(0,.65,l)));
 l=clamp(dot(c,LUMA));c=compress(c,l,1).map(srgb);
 l=dot(c,LUMA);
 const shaped=clamp(l+(g.contrast-1)*(l-.5)*4*l*(1-l));
 const chroma=c.map(v=>v-l),hi=Math.max(...chroma),lo=-Math.min(...chroma);
 const gamut=Math.min((1-shaped)/Math.max(hi,1e-4),shaped/Math.max(lo,1e-4));
 const boost=mix(g.saturation,1,smooth(.78,.99,l));
 return chroma.map(x=>clamp(shaped+x*softScale(boost,gamut*.98)));
}
export function hdrToGradeCoordinate(x){return clamp(Math.log2(1+Math.max(0,x)*GRADE_SHAPER)/Math.log2(1+GRADE_MAX*GRADE_SHAPER));}
export function gradeCoordinateToHDR(x){return (Math.pow(1+GRADE_MAX*GRADE_SHAPER,clamp(x))-1)/GRADE_SHAPER;}
export function bakeGrade(weather,size=GRADE_SIZE){
 const g=GRADES[weather]||GRADES.sun,out=new Uint8Array(size**3*4);
 const h=Array.from({length:size},(_,i)=>gradeCoordinateToHDR(i/(size-1)));
 for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const rgb=gradeColor([h[x],h[y],h[z]],g),i=4*(x+size*(y+size*z));
  out[i]=Math.round(rgb[0]*255);out[i+1]=Math.round(rgb[1]*255);out[i+2]=Math.round(rgb[2]*255);out[i+3]=255;
 }
 return out;
}
export const GRADE_ASSETS=Object.freeze(Object.fromEntries(Object.keys(GRADES).map(w=>[w,'./assets/pbr/grade-v37/'+w+'.rgba'])));
