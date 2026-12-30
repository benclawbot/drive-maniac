import test from 'node:test';
import assert from 'node:assert/strict';
import {flowerBankKit,fernKit,agaveKit,reedKit} from '../src/botanical-microkits.js';
for(const [name,make] of [
 ['sunflower',h=>flowerBankKit('sunflower',h)],['cherry',h=>flowerBankKit('zen',h)],
 ['alpine flowers',h=>flowerBankKit('alpine',h)],['autumn flowers',h=>flowerBankKit('autumn',h)],
 ['island flowers',h=>flowerBankKit('island',h)],['fern',fernKit],['agave',agaveKit],['reed',reedKit]
])test(name+' has genuine curved, colored fine geometry with lightweight distant LOD',()=>{
 const hi=make(true),lo=make(false);
 for(const g of [hi,lo]){
  assert.ok(g.index.count>24&&g.index.count%3===0);
  const p=g.attributes.position;
  for(const a of [p,g.attributes.normal,g.attributes.uv,g.attributes.color])assert.ok(a.array.every(Number.isFinite));
  assert.ok(g.index.array.every(i=>i>=0&&i<p.count));
  g.computeBoundingBox();const b=g.boundingBox;assert.ok(b.max.y>.25&&b.min.y>=-.05);
  assert.ok(b.max.x-b.min.x>.2&&b.max.z-b.min.z>.2);
  const colors=new Set();for(let i=0;i<g.attributes.color.count;i++)colors.add([g.attributes.color.getX(i),g.attributes.color.getY(i),g.attributes.color.getZ(i)].map(v=>v.toFixed(2)).join(','));
  assert.ok(colors.size>=5);
 }
 assert.ok(lo.index.count<hi.index.count*.8,'LOD must be genuinely cheaper');
 assert.ok(hi.index.count/3<1500,'one detail kit should remain affordable');
});
