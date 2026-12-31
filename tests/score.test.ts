import test from 'node:test';
import assert from 'node:assert/strict';
import {importer, exporter} from '@coderline/alphatab';
import {convertScore, parseScore, demo} from '../src/score.ts';

test('demo is a four-string exercise with correctly timed quarter notes',()=>{
  const song=demo();
  assert.deepEqual(song.parts[0].tuning,[28,33,38,43]);
  assert.deepEqual(song.parts[0].notes.slice(0,4).map(n=>n.lane),[0,1,2,3]);
  assert.equal(song.parts[0].notes[1].start,.75);
  assert.equal(song.duration,12);
});
test('real Guitar Pro format round trip preserves string, fret, rests and duration',()=>{
  const score=importer.ScoreLoader.loadAlphaTex('\\title "Test" \\tempo 120 \\tuning G2 D2 A1 E1 . :4 0.4 2.3 r 3.1 | :2 0.4 0.3');
  const bytes=new exporter.Gp7Exporter().export(score);
  const song=parseScore(bytes,'Fallback');
  assert.equal(song.title,'Test');
  assert.deepEqual(song.parts[0].notes.map(n=>[n.lane,n.fret,n.start,n.end]),[[0,0,0,.5],[1,2,.5,1],[3,3,1.5,2],[0,0,2,3],[1,0,3,4]]);
  assert.equal(song.duration,4);
  assert.equal(song.audio.length,5);
});
test('tempo change follows the generated score clock',()=>{
  const score=importer.ScoreLoader.loadAlphaTex('\\tempo 120 \\tuning G2 D2 A1 E1 . :4 0.4 0.4 0.4 0.4 | \\tempo 60 0.3 0.3 0.3 0.3');
  const song=convertScore(score);
  assert.deepEqual(song.measures.map(m=>[m.start,m.end]),[[0,2],[2,6]]);
  assert.equal(song.parts[0].notes[5].start,3);
});
test('unsupported six-string-only score reports useful error',()=>{
  assert.throws(()=>convertScore(importer.ScoreLoader.loadAlphaTex('0.6 1.6 2.6 3.6')), /No four-string/);
});
test('repeat bar occurrences produce distinct correctly ordered notes',()=>{
  const score=importer.ScoreLoader.loadAlphaTex('\\tempo 100 \\tuning G2 D2 A1 E1 . \\ro 0.4 0.4 0.4 0.4 | \\rc 2 1.3 1.3 1.3 1.3');
  const song=convertScore(score);
  assert.deepEqual(song.measures.map(m=>m.number),[1,2,1,2]);
  assert.equal(song.parts[0].notes.length,16);
  assert.equal(song.duration,9.6);
  assert.equal(song.parts[0].notes[8].start,4.8);
});
