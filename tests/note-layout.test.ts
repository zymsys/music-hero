import test from 'node:test';
import assert from 'node:assert/strict';
import type {VisualNote} from '../src/score.ts';
import {noteHeadHeights} from '../src/note-layout.ts';
const n=(start:number,lane:number):VisualNote=>({id:String(start)+':'+lane,start,end:start+.1,lane,fret:0,pitch:28,dead:false});
test('rapid same-string attacks get individual nonoverlapping heads',()=>{
  const notes=[n(0,0),n(.1,0),n(.2,0),n(.2,1),n(.3,0)];
  const pixels=180; const heads=noteHeadHeights(notes,pixels,38);
  assert.equal(heads[0],15);assert.equal(heads[3],38);
  for(const [a,b] of [[0,1],[1,2],[2,4]])assert.ok((heads[a]+heads[b])/2+2.99<=(notes[b].start-notes[a].start)*pixels);
});
test('different strings at the same instant can retain full-sized heads',()=>{
  assert.deepEqual(noteHeadHeights([n(0,0),n(0,1)],180,38),[38,38]);
});
