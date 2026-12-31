import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {firstGamepad,nextSpatialControl,createMenuNavigation} from '../src/menu-navigation.js';

function fakeDoc(){
 let doc;
 const make=(tag='div',box={left:0,top:0,right:100,bottom:40,width:100,height:40})=>{
  const attrs=new Map();return {tagName:tag.toUpperCase(),type:'',value:'0',hidden:false,disabled:false,isConnected:true,children:[],parentElement:null,style:{},dataset:{},clicks:0,events:[],getBoundingClientRect:()=>box,
   getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,String(v)),removeAttribute:k=>attrs.delete(k),
   closest(sel){return this.hidden||this.parentElement?.hidden?this:null},focus(){doc.activeElement=this;},scrollIntoView(){},click(){this.clicks++;this.onclick?.();},
   append(...els){for(const e of els){e.parentElement=this;this.children.push(e);}},remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this);},
   querySelectorAll(){return this.children.filter(e=>['BUTTON','SELECT','INPUT','SUMMARY','A'].includes(e.tagName))},querySelector(sel){return this.children.find(e=>e.id&&sel==='#'+e.id)??null;},
   addEventListener(){},dispatchEvent(e){this.events.push(e.type);if(e.type==='change')this.onchange?.(e);},
   stepUp(){this.value=String(Math.min(+this.max||100,+this.value+(+this.step||1)))},stepDown(){this.value=String(Math.max(+this.min||0,+this.value-(+this.step||1)))}};
 };
 doc={activeElement:null,body:make('body'),defaultView:{Event},createElement:tag=>make(tag),addEventListener(){},hidden:false};
 return {doc,make};
}
function box(x,y,w=90,h=36){return{left:x,top:y,right:x+w,bottom:y+h,width:w,height:h}}
function pad(dir='',button=-1,index=2){
 const axes={left:[-.8,0],right:[.8,0],up:[0,-.8],down:[0,.8]}[dir]||[0,0];
 return {index,connected:true,mapping:'standard',axes,buttons:Array.from({length:16},(_,i)=>({pressed:i===button,value:i===button?1:0}))};
}
function rig(){
 const {doc,make}=fakeDoc(),root=make(),a=make('button',box(0,0)),b=make('button',box(100,0)),select=make('select',box(0,55)),range=make('input',box(100,55)),disabled=make('button',box(195,0)),hidden=make('button',box(0,105));
 a.id='a';b.id='b';disabled.disabled=true;hidden.hidden=true;select.options=[{textContent:'One'},{textContent:'Disabled',disabled:true},{textContent:'Three'}];select.selectedIndex=0;range.type='range';range.value='10';range.min='0';range.max='100';range.step='5';root.append(a,b,select,range,disabled,hidden);
 let back=0;const scope={root,defaultSelector:'#a',onBack:()=>back++};const nav=createMenuNavigation(doc);
 const poll=(g,dt=.016)=>nav.poll(g,dt,scope);const release=()=>poll(pad());const move=d=>{release();poll(pad(d));};const accept=()=>{release();poll(pad('',0));};const cancel=()=>{release();poll(pad('',1));};return {doc,make,root,a,b,select,range,nav,poll,scope,release,move,accept,cancel,getBack:()=>back};
}
test('finds controller at a nonzero browser index and prefers standard mapping',()=>{
 assert.equal(firstGamepad([null,pad('',-1,1)]).index,1);assert.equal(firstGamepad([{connected:false},null]),null);
 assert.equal(firstGamepad([{index:1,connected:true,mapping:''},pad('',-1,2)]).index,2);
});
test('left stick and D-pad move spatially, held stick repeats but A activates only once',()=>{
 const r=rig();r.poll(pad('right'));assert.equal(r.doc.activeElement,null,'new screen must be neutral');
 r.release();r.poll(pad('right'));assert.equal(r.doc.activeElement,r.b);
 r.accept();r.poll(pad('',0));assert.equal(r.b.clicks,1);
 r.release();r.poll(pad('',13));assert.equal(r.doc.activeElement,r.range);
 r.move('left');assert.equal(r.doc.activeElement,r.select);
 r.move('up');assert.equal(r.doc.activeElement,r.a);
 r.cancel();assert.equal(r.getBack(),1);
 // No jump into disabled/hidden controls.
 r.move('right');r.move('right');assert.equal(r.doc.activeElement,r.b);
});
test('row overlap takes precedence over a diagonally closer narrow control',()=>{
 const {make}=fakeDoc(),a=make('select',box(488,388,310,40)),diag=make('select',box(647,456,151,40)),slider=make('input',box(816,391,356,28));
 assert.equal(nextSpatialControl([a,diag,slider],a,'right'),slider);
});
test('dropdown presents usable options; B cancels and A confirms one change',()=>{
 const r=rig();r.release();r.move('down');assert.equal(r.doc.activeElement,r.select);r.accept();assert.equal(r.nav.picker.buttons.length,2);
 r.move('down');assert.equal(r.nav.picker.index,1);r.cancel();assert.equal(r.select.selectedIndex,0);assert.deepEqual(r.select.events,[]);
 r.accept();r.move('down');r.accept();assert.equal(r.select.selectedIndex,2);assert.deepEqual(r.select.events,['input','change']);assert.equal(r.nav.picker,null);
});
test('slider adjusts with repeat, B restores, A keeps, and moving again works',()=>{
 const r=rig();r.release();r.move('right');r.move('down');r.accept();assert.equal(r.nav.editing,true);
 r.move('right');assert.equal(r.range.value,'15');for(let i=0;i<8;i++)r.poll(pad('right'),.1);assert.ok(+r.range.value>15);
 r.cancel();assert.equal(r.range.value,'10');assert.equal(r.nav.editing,false);
 r.accept();r.move('right');r.accept();assert.equal(r.range.value,'15');r.move('up');assert.equal(r.doc.activeElement,r.b);
});
test('new overlay requires release, back closes one layer, playing input has no menu action',()=>{
 const r=rig();r.release();r.accept();assert.equal(r.a.clicks,1);const other=r.make(),x=r.make('button',box(0,0));other.append(x);
 const scope={root:other,onBack:()=>{x.clicks++}};r.nav.poll(pad('',0),.016,scope);assert.equal(x.clicks,0);
 r.nav.poll(pad(),.016,scope);r.nav.poll(pad('',0),.016,scope);assert.equal(x.clicks,1);
 r.nav.poll(pad(),.016,scope);r.nav.poll(pad('',1),.016,scope);assert.equal(x.clicks,2);
 r.nav.poll(pad('',0),.016,null);assert.equal(x.clicks,2);
});
test('production registers controller on every live overlay and retains native keyboard events',()=>{
 const s=fs.readFileSync(new URL('../src/main.js',import.meta.url),'utf8'),html=fs.readFileSync(new URL('../dist/game.html',import.meta.url),'utf8');
 for(const id of ['menu','editorContainer','championshipContainer','replayHud','tiltPanel','advancedSettings'])assert.ok(s.includes("show('"+id+"')"),id);
 assert.match(s,/const pads=navigator\.getGamepads\?\.\(\),primary=firstGamepad\(pads\),gamepad=playing\?\(drivePad=selectDrivingGamepad\(pads,drivePad\|\|primary\)\):primary/);
 assert.match(s,/menuNavigation\.poll\(gamepad,raw,menuScope\)/);
 assert.ok(html.includes('pad-picker-backdrop'));assert.ok(html.includes('[data-pad-focus=true]'));
});
