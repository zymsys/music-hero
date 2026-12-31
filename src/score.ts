import { importer, midi, type model } from '@coderline/alphatab';

export interface VisualNote { id: string; start: number; end: number; lane: number; fret: number; pitch: number; dead: boolean }
export interface AudioNote { track: number; start: number; end: number; pitch: number; velocity: number }
export interface Measure { number: number; start: number; end: number; bpm: number; beats: number; meterBeats: number; beatUnit: number; beatTimes: number[] }
export interface Part { index: number; name: string; tuning: number[]; notes: VisualNote[] }
export interface Song { title: string; artist: string; parts: Part[]; tracks: {index: number; name: string}[]; measures: Measure[]; audio: AudioNote[]; duration: number; tempo: number }
export const noteName = (pitch: number) => ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][((pitch % 12)+12)%12];

export function parseScore(data: Uint8Array, fallback: string): Song {
  return convertScore(importer.ScoreLoader.loadScoreFromBytes(data), fallback);
}
export function convertScore(score: model.Score, fallback = 'Untitled'): Song {
  const file = new midi.MidiFile();
  const generator = new midi.MidiFileGenerator(score, null, new midi.AlphaSynthMidiFileHandler(file));
  generator.generate();
  const lookup = generator.tickLookup;
  lookup.updateSyncPoints(generator.syncPoints);
  const seconds = (tick: number) => lookup.tickToTime(tick, false) / 1000;
  const tracks = score.tracks.map(t => ({ index: t.index, name: t.name || 'Track ' + (t.index + 1) }));
  const parts: Part[] = score.tracks.flatMap(t => {
    const staff = t.staves.find(s => s.tuning.length === 4 && !s.isPercussion);
    return staff ? [{ index: t.index, name: tracks[t.index].name, tuning: [...staff.tuning].reverse(), notes: [] }] : [];
  });
  const measures: Measure[] = [];
  for (const occurrence of lookup.masterBars) {
    const bar = occurrence.masterBar;
    const beatTicks = 960 * 4 / bar.timeSignatureDenominator;
    const beatTimes: number[] = [];
    for (let tick = occurrence.start; tick < occurrence.end - 0.01; tick += beatTicks) beatTimes.push(seconds(tick));
    const start = seconds(occurrence.start);
    const end = seconds(occurrence.end);
    measures.push({ number: bar.index + 1, start, end, bpm: occurrence.tempoChanges[0]?.tempo || score.tempo, beats: beatTimes.length, meterBeats: bar.timeSignatureNumerator, beatUnit: bar.timeSignatureDenominator, beatTimes });
    const seen = new Set<number>();
    for (let slice = occurrence.firstBeat; slice; slice = slice.nextBeat) {
      for (const item of slice.highlightedBeats) {
        const beat = item.beat;
        if (seen.has(beat.id) || beat.voice.bar.masterBar.index !== bar.index) continue;
        seen.add(beat.id);
        const staff = beat.voice.bar.staff;
        const part = parts.find(p => p.index === staff.track.index);
        if (!part || staff !== staff.track.staves.find(s => s.tuning.length === 4 && !s.isPercussion)) continue;
        const startTick = occurrence.start + item.playbackStart;
        const noteStart = seconds(startTick);
        const noteEnd = seconds(startTick + beat.playbackDuration);
        for (const note of beat.notes) {
          if (note.string < 1 || note.string > 4 || note.fret < 0) continue;
          const previous = part.notes.findLast(n => n.lane === note.string - 1);
          if (note.isTieDestination && previous && previous.pitch === note.realValue) {
            previous.end = Math.max(previous.end, noteEnd);
            continue;
          }
          part.notes.push({ id: measures.length + ':' + note.id, start: noteStart,
            end: Math.max(noteStart + .025, noteEnd), lane: note.string - 1, fret: note.fret,
            pitch: note.realValue, dead: note.isDead });
        }
      }
    }
  }
  for (const part of parts) part.notes.sort((a,b) => a.start-b.start || a.lane-b.lane);
  const audio: AudioNote[] = [];
  const active = new Map<string, { tick: number; velocity: number }[]>();
  for (const e of file.events) {
    if (!(e instanceof midi.NoteOnEvent || e instanceof midi.NoteOffEvent)) continue;
    const key = e.track + ':' + e.channel + ':' + e.noteKey;
    if (e instanceof midi.NoteOnEvent && e.noteVelocity > 0) {
      const queue = active.get(key) || [];
      queue.push({tick: e.tick, velocity: e.noteVelocity});
      active.set(key, queue);
    } else {
      const on = active.get(key)?.shift();
      if (on) audio.push({ track: e.track, start: seconds(on.tick), end: seconds(e.tick),
        pitch: e.noteKey, velocity: on.velocity / 127 });
    }
  }
  audio.sort((a,b) => a.start - b.start);
  if (!parts.some(p => p.notes.length)) throw new Error('No four-string tablature with playable frets was found in this file.');
  return { title: score.title?.trim() || fallback, artist: score.artist || '', parts: parts.filter(p=>p.notes.length), tracks,
    measures, audio, duration: Math.max(measures.at(-1)?.end || 0, ...parts.flatMap(p=>p.notes.map(n=>n.end))), tempo: score.tempo || 120 };
}
export const demo = () => convertScore(importer.ScoreLoader.loadAlphaTex(
  '\\title "Open-string warm-up" \\tempo 80 \\tuning G2 D2 A1 E1 . :4 0.4 0.3 0.2 0.1 | 0.1 0.2 0.3 0.4 | :2 0.4 0.3 | 0.2 0.1'
));
