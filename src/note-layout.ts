import type { VisualNote } from './score.ts';

/** Limit each note head to the available time between adjacent attacks in its own lane.
 * Heads remain centered at their exact attack time rather than shifting their timing. */
export function noteHeadHeights(notes: VisualNote[], pixelsPerSecond: number, idealHeight: number, gap = 3): number[] {
  const heights = notes.map(() => idealHeight);
  const lanes = new Map<number, number[]>();
  notes.forEach((n,i) => { const lane = lanes.get(n.lane) ?? []; lane.push(i); lanes.set(n.lane,lane); });
  for (const lane of lanes.values()) {
    lane.sort((a,b) => notes[a].start-notes[b].start);
    for (let i=1;i<lane.length;i++) {
      const a=lane[i-1], b=lane[i], distance=(notes[b].start-notes[a].start)*pixelsPerSecond;
      // Simultaneous attacks on the same physical string need no additional spatial slot.
      if (distance <= 0.001) continue;
      const available=Math.max(.5,distance-gap);
      heights[a]=Math.min(heights[a],available);
      heights[b]=Math.min(heights[b],available);
    }
  }
  return heights;
}
