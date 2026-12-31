import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyFocus,validateFocus,measureAt,setIn,setOut,focusRange,countInPlan} from '../src/focus.ts';
import type {Measure} from '../src/score.ts';
const bar=(number:number,start:number,end:number,meterBeats=4,beatUnit=4,bpm=120):Measure=>({number,start,end,bpm,beats:meterBeats,meterBeats,beatUnit,beatTimes:[]});
const measures=[bar(1,0,2),bar(2,2,4),bar(3,4,6),bar(2,6,8)];
test('mark in alone permits playback; mark out includes the entire current bar',()=>{
  const inOnly=setIn(emptyFocus(),measureAt(measures,2.2));
  assert.equal(focusRange(inOnly,measures),null);
  const selected=setOut(inOnly,measureAt(measures,4.4));
  assert.deepEqual(focusRange(selected,measures),[2,6]);
});
test('whole bar boundaries and repeated measures use distinct occurrences',()=>{
  const section=setOut(setIn(emptyFocus(),measureAt(measures,6)),measureAt(measures,7.9));
  assert.deepEqual(focusRange(section,measures),[6,8]);
  assert.equal(measureAt(measures,4),2);
});
test('starting a new range clears the old out point; out-first also works',()=>{
  const old={in:0,out:2};
  assert.deepEqual(setIn(old,1),{in:1,out:null});
  const outFirst=setOut(emptyFocus(),3);
  assert.deepEqual(setIn(outFirst,1),{in:1,out:3});
  assert.deepEqual(setOut({in:3,out:null},1),{in:null,out:1});
});
test('invalid saved range is safely cleared or made incomplete',()=>{
  assert.deepEqual(validateFocus({in:3,out:99},4),{in:3,out:null});
  assert.deepEqual(validateFocus({in:2,out:1},4),{in:2,out:null});
  assert.deepEqual(validateFocus(undefined,4),emptyFocus());
});
test('count-in uses the meter, including compound and triple time',()=>{
  assert.deepEqual(countInPlan(bar(1,0,2),100),{beats:4,beatDuration:.5,duration:2});
  assert.deepEqual(countInPlan(bar(1,0,1.5,3,4),100),{beats:3,beatDuration:.5,duration:1.5});
  assert.deepEqual(countInPlan(bar(1,0,1.5,6,8),100),{beats:6,beatDuration:.25,duration:1.5});
});
