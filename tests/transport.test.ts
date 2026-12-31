import test from 'node:test';
import assert from 'node:assert/strict';
import {Transport} from '../src/transport.ts';
import {demo} from '../src/score.ts';

let audio:FakeAudioContext;
let callback:(()=>void)|undefined;
class FakeAudioContext {
  currentTime=0;
  destination={};
  constructor(){audio=this;}
  async resume(){}
  createGain(){return {gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
  createOscillator(){return {type:'sine',frequency:{value:0},connect(){},disconnect(){},start(){},stop(){},onended:null};}
}
Object.assign(globalThis,{AudioContext:FakeAudioContext,window:{setInterval(fn:()=>void){callback=fn;return 1;},clearInterval(){callback=undefined;}}});

test('selection starts at mark in, stops at mark out and can be replayed',async()=>{
  const t=new Transport();t.load(demo(),0);t.countIn=false;t.setSelection([3,6],false);
  t.seek(0);await t.play();assert.equal(t.playing,true);
  audio.currentTime=.04;assert.equal(t.position,3);
  audio.currentTime=3.05;callback?.();assert.equal(t.playing,false);assert.equal(t.position,6);
  await t.play();audio.currentTime+=.04;assert.ok(Math.abs(t.position-3)<.00001);t.pause();
});
test('repeat wraps to the selection start without a second count-in',async()=>{
  const t=new Transport();t.load(demo(),0);t.countIn=false;t.setSelection([3,6],true);
  await t.play();audio.currentTime=3.05;callback?.();assert.equal(t.playing,true);
  audio.currentTime+=.04;assert.ok(Math.abs(t.position-3)<.00001);t.pause();
});
test('one-bar count-in begins before the selected start and pauses at the target',async()=>{
  const t=new Transport();t.load(demo(),0);t.countIn=true;t.setSelection([3,6]);
  t.seek(3);await t.play();audio.currentTime=.04;
  assert.equal(t.countRemaining,4);assert.ok(Math.abs(t.position-0)<.00001);
  audio.currentTime=.8;assert.equal(t.countRemaining,3);
  t.pause();assert.equal(t.position,3);
});
test('seeking outside an active range during playback pauses to allow scouting',async()=>{
  const t=new Transport();t.load(demo(),0);t.countIn=false;t.setSelection([3,6]);await t.play();
  t.seek(9);assert.equal(t.playing,false);assert.equal(t.position,9);await t.play();
  audio.currentTime+=.04;assert.ok(Math.abs(t.position-3)<.00001);t.pause();
});
