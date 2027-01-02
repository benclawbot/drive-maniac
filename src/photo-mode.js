// Actual canvas capture, no preserveDrawingBuffer and no second scene render.
// Capture is copied synchronously immediately after rendering, before WebGL
// clears its drawing buffer. Encoding then happens on an independent canvas.
export const PHOTO_ASPECTS=Object.freeze({screen:0,wide:16/9,square:1,portrait:9/16});
export function photoCrop(width,height,aspect='screen',pixelCap=8_294_400){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)return null;
 const r=PHOTO_ASPECTS[aspect]||width/height;
 const sw=Math.min(width,height*r),sh=Math.min(height,width/r);
 const scale=Math.min(1,Math.sqrt(pixelCap/(sw*sh)));
 return {sx:(width-sw)/2,sy:(height-sh)/2,sw,sh,width:Math.max(1,Math.floor(sw*scale)),height:Math.max(1,Math.floor(sh*scale))};
}
export function captureScene(doc,source,aspect='screen'){
 const c=photoCrop(source?.width,source?.height,aspect);
 if(!c)return Promise.reject(new Error('The game view is not ready.'));
 const target=doc.createElement('canvas');target.width=c.width;target.height=c.height;
 const ctx=target.getContext('2d',{alpha:false});if(!ctx)return Promise.reject(new Error('Photo capture is unavailable.'));
 try{ctx.drawImage(source,c.sx,c.sy,c.sw,c.sh,0,0,c.width,c.height);}
 catch(e){return Promise.reject(e);}
 return new Promise((resolve,reject)=>market(target,resolve,reject,c));
}
function market(target,resolve,reject,c){
 try{target.toBlob(blob=>{target.width=target.height=1;if(blob)resolve({blob,width:c.width,height:c.height});else reject(new Error('Could not encode the photo.'));},'image/png');}
 catch(e){reject(e);}
}
export function photoFileName(course,now=new Date()){
 const name=String(course||'Circuit').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,45)||'circuit';
 return 'drive-maniac-'+name+'-'+now.toISOString().replace(/[:.]/g,'-')+'.png';
}
