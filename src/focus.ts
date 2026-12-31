import type { Measure } from './score.ts';

/** Zero-based indices into the expanded playback timeline, not written bar numbers. */
export interface Focus { in: number | null; out: number | null }
export const emptyFocus = (): Focus => ({in:null,out:null});
export function validateFocus(value: Partial<Focus> | undefined, count: number): Focus {
  const valid=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<count;
  const start=valid(value?.in)?value.in:null;
  const end=valid(value?.out)?value.out:null;
  return {in:start,out:start!==null&&end!==null&&end<start?null:end};
}
export function measureAt(measures: Measure[], position: number): number {
  return Math.max(0,measures.findLastIndex(m=>m.start<=Math.max(0,position)));
}
export function setIn(focus: Focus, index: number): Focus { return {in:index,out:focus.in===null&&focus.out!==null&&focus.out>=index?focus.out:null}; }
export function setOut(focus: Focus, index:number): Focus {
  // If the out point precedes the in point, keep the new endpoint and make
  // the range incomplete, rather than silently selecting a different span.
  return {in:focus.in!==null&&focus.in>index?null:focus.in,out:index};
}
export function focusRange(focus: Focus, measures: Measure[]): [number,number] | null {
  if(focus.in===null||focus.out===null||focus.in>focus.out)return null;
  const first=measures[focus.in],last=measures[focus.out];
  return first&&last?[first.start,last.end]:null;
}
/** One full measure in the target meter and its starting tempo. */
export function countInPlan(measure: Measure | undefined, fallbackTempo: number) {
  const beats=measure?.meterBeats||measure?.beats||4, denominator=measure?.beatUnit||4;
  const beatDuration=60/(measure?.bpm||fallbackTempo)*4/denominator;
  return {beats,beatDuration,duration:beats*beatDuration};
}
