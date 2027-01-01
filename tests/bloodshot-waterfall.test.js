import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
const r=JSON.parse(fs.readFileSync(new URL('../tools/bloodshot-waterfall/report.json',import.meta.url)));
test('native Bloodshot liquid-web bakes retain real mesh topology and regenerated texture hashes',()=>{
 assert.equal(r.sheets.length,3);for(const s of r.sheets){assert.ok(s.vertices>1000);assert.ok(s.indices>6000&&s.indices%3===0);}
 for(const [name,meta] of Object.entries(r.assets)){
  const b=fs.readFileSync(new URL('../assets/pbr/'+name,import.meta.url));assert.equal(b.readUInt32BE(16),512);assert.equal(b.readUInt32BE(20),1024);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),meta.sha256);
  assert.ok(meta.seam_mean_x<1.0 && meta.seam_mean_y<1.0);assert.ok(meta.bytes<1024*1024);
 }
});
test('waterfall assets use actual existing mesh, are prebaked and retain legacy fall fallback',()=>{
 const m=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),n=fs.readFileSync(new URL('../src/nature-motion.js',import.meta.url),'utf8');
 assert.ok(m.includes('fallNormal||fineWater')&&m.includes('ior:1.333'));assert.ok(n.includes("'bloodshot-waterfall-v1.png','waterfall-v10.png'"));assert.ok(n.includes('bloodshot-waterfall-normal-v1.png'));assert.ok(m.includes('configureWater(water,ocean,waterfall,fallNormal)')&&m.includes('waterfall:()=>waterfallTexture()')&&m.includes('fallNormal:()=>waterfallNormalTexture()')&&/await Promise\.all\(\[startAssetJobs\(jobs,progress,.*?\),routeReady\]\)/.test(m));
});
