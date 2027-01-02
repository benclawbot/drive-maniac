import test from 'node:test';import assert from 'node:assert/strict';
import {starterCircuit,saveCustomCircuit,listCustomCircuits,validateCustomCircuit,serializeCustomTrack,importCustomTrack,TRACK_SHARE_LIMIT} from '../src/circuit-editor.js';
const store=()=>{const m=new Map;return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
test('portable placement-only circuit roundtrip preserves exact geometry inputs; new id prevents overwrite',()=>{
 const st=store(),a=starterCircuit('island','technical');a.name='My circuit';a.stuntCount=3;a.stuntLevel=3;a.weather='rain';a.surface='mixed';
 const saved=saveCustomCircuit(a,st);assert(saved.ok);
 const json=serializeCustomTrack(saved.spec),data=JSON.parse(json);assert.equal(data.format,'drive-maniac-track');assert.equal(data.version,1);assert(!('id' in data.track));assert(!('assets' in data.track));
 const imported=importCustomTrack(json,st);assert(imported.ok);assert.notEqual(imported.spec.id,saved.spec.id);assert.equal(listCustomCircuits(st).length,2);
 for(const k of ['name','theme','weather','width','surface','stuntCount','stuntLevel','seed','points'])assert.deepEqual(imported.spec[k],saved.spec[k],k);
 if(saved.playable){assert(imported.playable);assert.equal(validateCustomCircuit(imported.spec).route.length,validateCustomCircuit(saved.spec).route.length);}
});
test('drafts can be shared, invalid and oversized/additional network data cannot enter saved records',()=>{
 const st=store(),draft=starterCircuit('island','oval');draft.points=draft.points.slice(0,2);
 const out=importCustomTrack(serializeCustomTrack(draft),st);assert(out.ok);assert.equal(out.playable,false);
 const base=JSON.parse(serializeCustomTrack(draft));for(const mutate of [x=>{x.version=9},x=>{x.track.theme='https://evil.invalid'},x=>{x.track.points=[[1000,0]]},x=>{x.track.points=[[0,'0']]},x=>{x.track.weather='bad'},x=>{x.track.points=Array(33).fill([0,0])}]){
 const f=structuredClone(base);mutate(f);assert.equal(importCustomTrack(JSON.stringify(f),st).ok,false);
 }
 assert.equal(importCustomTrack(' '.repeat(TRACK_SHARE_LIMIT+1),st).ok,false);
 const extra=structuredClone(base);extra.track.id=out.spec.id;extra.track.assetURL='https://evil.invalid/file.glb';const result=importCustomTrack(JSON.stringify(extra),st);assert(result.ok);assert.notEqual(result.spec.id,out.spec.id);assert(!('assetURL' in result.spec));
});
