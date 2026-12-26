import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {winterSurface,approximateSnowCap,createSeasonResponse,createPrecipitation} from '../src/weather-detail.js';
import {contactEffects,createRaceEffects} from '../src/race-effects.js';
import {prepareHeroRoute} from '../src/hero-route.js';
import {routePose} from '../src/race-engine.js';
const track=prepareHeroRoute(JSON.parse(readFileSync(new URL('../assets/hero/hero-route.json',import.meta.url))));
test('weather snow coats only eligible scenery; glazing, racing road and car finish are distinct systems',()=>{
 for(const [n,m,k] of [['','Hero terrain vertex color','earth'],['','Weathered layered stone','rock'],['','Leaf shade 5','canopy'],['','Curb red','paintedCurb'],['','Rounded graphite impact barrier','trackside'],['','Textured tread and bead rubber','trackside'],['','Grounded meadow grass and seed heads','meadow'],['','Meadow wildflower petals','meadow'],['Original autumn debris along road shoulders','','leafLitter'],['painted curb','Scanned asphalt • aggregate',null],['','GT3 clearcoat paint',null],['','Passenger train windows',null]])assert.equal(winterSurface(n,m),k);
 assert.ok(approximateSnowCap('earth',1,13)>.85);assert.equal(approximateSnowCap('earth',1,.10),0);
 assert.ok(approximateSnowCap('rock',.1,20)<.01);assert.ok(approximateSnowCap('paintedCurb',-.9,20)>.83);assert.equal(approximateSnowCap('trackside',-.9,20),0);
});
test('weather shaders compose with existing instanced dressing, respond to seasons and restore day lights',()=>{
 const s=new T.Scene(),m=new T.MeshStandardMaterial({name:'Leaf shade 0'}),a=new T.Mesh(new T.BoxGeometry(),m);
 m.onBeforeCompile=shader=>{shader.uniforms.previous={value:1};};s.add(a,new T.Mesh(new T.BoxGeometry(),m));
 const sun=new T.DirectionalLight(0xfed698,3),hemi=new T.HemisphereLight(0xb5dcff,0x56523b,.79);sun.name='Sun';s.add(sun,hemi);
 const orig=[sun.color.getHex(),hemi.color.getHex(),hemi.groundColor.getHex(),hemi.intensity],response=createSeasonResponse(s);assert.equal(response.materials,1);
 response.setWeather('snow');assert.equal(response.uniform.value,2);assert.notEqual(hemi.groundColor.getHex(),orig[2]);
 const sh={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};m.onBeforeCompile(sh);assert.equal(sh.uniforms.previous.value,1);assert.equal(sh.uniforms.wxSeason,response.uniform);assert.match(sh.vertexShader,/instanceMatrix\*wxP/);assert.ok(sh.fragmentShader.indexOf('wxCoverage=0.')>sh.fragmentShader.indexOf('#include <color_fragment>'));
 response.setWeather('rain');assert.equal(response.uniform.value,1);response.setWeather('sun');assert.deepEqual([sun.color.getHex(),hemi.color.getHex(),hemi.groundColor.getHex(),hemi.intensity],orig);
});
test('rain and powder emit during straight-line rotation, never stationary or airborne',()=>{
 for(const w of ['snow','rain']){assert.ok(contactEffects(14,0,w).spray);assert.ok(contactEffects(14,0,w).track);assert.equal(contactEffects(0,.7,w).spray,false);assert.equal(contactEffects(16,.2,w,false).spray,false);}
 assert.equal(contactEffects(18,0,'dry').spray,false);assert.equal(contactEffects(18,.34,'dry').spray,true);
});
test('one GPU batch moves with world-anchored layers and hides in dry/night',()=>{
 const s=new T.Scene();const w=createPrecipitation(s,true),p={x:2,y:19,z:3};assert.equal(s.children.length,1);assert.equal(w.quads.geometry.instanceCount,360);
 w.update(.05,p,'snow');assert.equal(w.quads.visible,true);assert.equal(w.quads.material.uniforms.wxMode.value,2);assert.equal(w.quads.material.depthWrite,false);
 w.update(.05,p,'rain');assert.equal(w.quads.material.uniforms.wxMode.value,1);w.update(.05,p,'night');assert.equal(w.quads.visible,false);
});
test('live tyre tracks and water beads come from the real wheel path; settings/air do not leave airborne lines',()=>{
 const s=new T.Scene(),fx=createRaceEffects(s,track,null,{mobile:true});const c={id:0,slip:0,air:false,finished:false};
 function advance(start,steps,w){for(let i=0;i<steps;i++){const p=start+i*.64,q=routePose(track,p);Object.assign(c,q,{progress:p,vx:Math.sin(q.yaw)*16,vz:Math.cos(q.yaw)*16});fx.update(1/60,[c],w,true);}}
 advance(250,70,'rain');assert.ok(fx.stats.trackSegments>50);assert.ok(fx.stats.beads>30&&fx.stats.liveParticles>0);
 const n=fx.stats.written;c.air=true;advance(295,12,'rain');assert.equal(fx.stats.written,n);
 c.air=false;advance(290,40,'snow');assert.ok(fx.stats.trackSegments>20);assert.equal(fx.stats.beads,0);
 fx.reset();assert.equal(fx.stats.trackSegments,0);assert.equal(fx.stats.liveParticles,0);
 advance(519,40,'dry');assert.equal(fx.stats.trackSegments,0);const marks=s.getObjectByName('Contact-written parallel wheel paths').geometry;assert.equal(marks.drawRange.count,0);
 // Sample 521 is below the upper road. The physical contact marks cannot
 // be pulled onto its overpass by a nearest-XZ-only surface query.
 advance(515,17,'snow');const vertices=marks.getAttribute('position');assert.ok(marks.drawRange.count>0);
 for(let i=0;i<marks.drawRange.count;i++)assert.ok(vertices.getY(i)<10,'snow marks stay on the lower road');
});
test('tyre fans are wheel-attached to slope, not camera-oriented smoke; hidden correctly in neutral/air',()=>{
 const s=new T.Scene(),fx=createRaceEffects(s,track,null,{mobile:true}),q=routePose(track,340),c={...q,id:0,progress:340,slip:0,air:false,finished:false,vx:Math.sin(q.yaw)*18,vz:Math.cos(q.yaw)*18};
 fx.update(.05,[c],'rain',true);const fan=s.getObjectByName('Fine sheets rising from each driven tyre'),pos=fan.geometry.getAttribute('position');assert.equal(fan.visible,true);assert.equal(fx.stats.fanCount,2);
 const rootL=new T.Vector3().fromBufferAttribute(pos,0),rootR=new T.Vector3().fromBufferAttribute(pos,12),end=new T.Vector3().fromBufferAttribute(pos,10);
 assert.ok(rootL.distanceTo(rootR)>1.25);assert.ok(rootL.distanceTo(end)>3);assert.equal(fan.material.depthWrite,false);
 c.air=true;fx.update(.05,[c],'rain',true);assert.equal(fan.visible,false);assert.equal(fx.stats.fanCount,0);
 c.air=false;fx.update(.05,[c],'dry',true);assert.equal(fan.visible,false);fx.reset();assert.equal(fx.stats.fanCount,0);
});
