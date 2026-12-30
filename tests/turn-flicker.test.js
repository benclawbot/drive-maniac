import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameResizeQueue} from '../src/render-resolution.js';

function fixture(){
 const log=[],renderer={
  width:390,height:820,ratio:1.7,
  getSize(t){return t.set(this.width,this.height);},
  getPixelRatio(){return this.ratio;},
  setDrawingBufferSize(w,h,r){Object.assign(this,{width:w,height:h,ratio:r});log.push(['clear',w,h,r]);},
  draw(){log.push(['draw']);},present(){log.push(['present']);}
 };
 const camera={aspect:390/820,updateProjectionMatrix(){log.push(['projection']);}};
 return {log,renderer,camera};
}
test('Busy turn requesting adaptive scale after a draw cannot clear the frame being presented',()=>{
 const {log,renderer,camera}=fixture(),queue=new FrameResizeQueue();
 renderer.draw();queue.request(1.496);renderer.present();
 assert.deepEqual(log,[['draw'],['present']]);
 queue.flush(renderer,camera,390,820,()=>log.push(['composer']));
 renderer.draw();renderer.present();
 assert.deepEqual(log,[['draw'],['present'],['clear',390,820,1.496],['composer'],['draw'],['present']]);
});
test('Rotation plus several rapid changes allocate one drawing buffer and update projection before painting',()=>{
 const {log,renderer,camera}=fixture(),queue=new FrameResizeQueue();
 renderer.draw();queue.request(1.2);queue.request(1.4);queue.request();renderer.present();
 assert.equal(queue.requestedRatio(renderer),1.4);
 assert.equal(queue.flush(renderer,camera,820,390,()=>log.push(['composer'])),true);
 renderer.draw();renderer.present();
 assert.deepEqual(log,[['draw'],['present'],['clear',820,390,1.4],['projection'],['composer'],['draw'],['present']]);
 assert.equal(camera.aspect,820/390);
 assert.equal(queue.flush(renderer,camera,820,390),false);
});
test('Unchanged control/viewport event does not clear or reallocate the visible canvas',()=>{
 const {log,renderer,camera}=fixture(),queue=new FrameResizeQueue();
 queue.request(1.7);
 assert.equal(queue.flush(renderer,camera,390,820,()=>log.push(['composer'])),false);
 assert.deepEqual(log,[]);
});
