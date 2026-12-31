import type { Song } from './score.ts';
import { countInPlan, measureAt } from './focus.ts';
type Event = { time: number; end?: number; pitch?: number; velocity?: number; track?: number; accent?: boolean };
export class Transport {
  song!: Song;
  track = 0;
  speed = 1;
  metronome = true;
  reference = false;
  countIn = true;
  selection: [number,number] | null = null;
  repeatSelection = false;
  get limit() { return this.selection?.[1] ?? this.song.duration; }
  get finished() { return !this.playing && Math.abs(this.position-this.limit)<.001; }
  get isCountingIn() { return this.countRemaining>0; }
  get countInTarget() { return this.countTarget; }
  muted = new Set<number>();
  playing = false;
  private ctx?: AudioContext;
  private bus?: GainNode;
  private timer?: number;
  private anchor = 0;
  private positionAtAnchor = 0;
  private cursor = 0;
  private events: Event[] = [];
  private sources = new Set<OscillatorNode>();
  onEnd = () => {};
  get position() {
    return this.playing && this.ctx ? this.positionAtAnchor + (this.ctx.currentTime - this.anchor) * this.speed : this.positionAtAnchor;
  }
  load(song: Song, track: number) {
    this.pause(); this.song = song; this.track = track; this.positionAtAnchor = 0; this.countTarget=0; this.counting=false; this.selection = null; this.repeatSelection=false; this.muted.clear();
  }
  private buildEvents() {
    const events: Event[] = this.song.audio.filter(n=> !this.muted.has(n.track) && (n.track!==this.track || this.reference)).map(n=>({time:n.start,end:n.end,pitch:n.pitch,velocity:n.velocity,track:n.track}));
    if (this.metronome) for (const m of this.song.measures) m.beatTimes.forEach((time,i)=>events.push({time,accent:i===0}));
    if (this.counting) {
      for (let i=events.length-1;i>=0;i--) if(events[i].time < this.countTarget-.001)events.splice(i,1);
      const {beats,beatDuration,duration}=this.countPlan();
      for (let i=0;i<beats;i++) events.push({time:this.countTarget-duration+i*beatDuration,accent:i===0});
    }
    this.events = events.sort((a,b)=>a.time-b.time);
    this.cursor = this.events.findIndex(e=>e.time >= this.positionAtAnchor - 0.005);
    if(this.cursor<0)this.cursor=this.events.length;
  }
  private countTarget = 0;
  private counting = false;
  private countPlan() {
    return countInPlan(this.song.measures[measureAt(this.song.measures,this.countTarget)],this.song.tempo);
  }
  get countRemaining() {
    if (!this.playing || !this.counting || this.position >= this.countTarget) return 0;
    const {beats,beatDuration}=this.countPlan();
    return Math.min(beats,Math.ceil((this.countTarget-this.position)/beatDuration));
  }
  setSelection(range:[number,number]|null, repeat=false) {
    this.selection=range;this.repeatSelection=repeat;
  }
  async play(withCount = true) {
    if (this.playing) return;
    this.ctx ??= new AudioContext();
    await this.ctx.resume();
    if(this.positionAtAnchor>=this.song.duration-.001) this.positionAtAnchor=0;
    if(this.selection && (this.positionAtAnchor < this.selection[0] || this.positionAtAnchor >= this.selection[1]-.001)) this.positionAtAnchor=this.selection[0];
    this.counting = withCount && this.countIn;
    if (this.counting) {
      this.countTarget = Math.max(0,this.positionAtAnchor);
      this.positionAtAnchor = this.countTarget - this.countPlan().duration;
    }
    this.startClock();
  }
  private startClock() {
    if (!this.ctx) return;
    this.bus = this.ctx.createGain(); this.bus.gain.value=.7; this.bus.connect(this.ctx.destination);
    this.anchor=this.ctx.currentTime + .04;
    this.playing=true; this.buildEvents(); this.schedule();
    this.timer=window.setInterval(()=>this.schedule(),25);
  }
  pause() {
    if(this.playing) this.positionAtAnchor=Math.max(this.counting ? this.countTarget : 0,this.position);
    this.counting=false;
    this.playing=false;
    if(this.timer!==undefined) window.clearInterval(this.timer);
    this.timer=undefined;
    for(const source of this.sources) { try{source.stop();}catch{} }
    this.sources.clear(); this.bus?.disconnect(); this.bus=undefined;
  }
  seek(time: number) {
    const wasPlaying=this.playing;
    this.pause(); this.positionAtAnchor=Math.max(0,Math.min(this.song.duration,time)); this.countTarget=this.positionAtAnchor;
    if(wasPlaying && (!this.selection || (this.positionAtAnchor>=this.selection[0] && this.positionAtAnchor<this.selection[1])))this.startClock();
  }
  setSpeed(speed: number) {
    const wasPlaying=this.playing; const at=this.countRemaining ? this.countTarget : this.position;
    this.pause(); this.positionAtAnchor=Math.max(0,at); this.speed=speed; this.countTarget=this.positionAtAnchor;
    if(wasPlaying)this.startClock();
  }
  refresh() { const p=this.countRemaining ? this.countTarget : this.position; if(this.playing){this.pause();this.positionAtAnchor=Math.max(0,p);this.startClock();} }
  private schedule() {
    if(!this.ctx || !this.playing || !this.bus) return;
    const now=this.ctx.currentTime, pos=this.position, limit=this.limit;
    if(pos >= limit) {
      if(this.selection&&this.repeatSelection){ this.seek(this.selection[0]); } else { this.pause(); this.positionAtAnchor=limit; this.onEnd(); }
      return;
    }
    while(this.cursor<this.events.length && this.events[this.cursor].time<=pos+.13*this.speed) {
      const e=this.events[this.cursor];
      // Keep events beyond the current out point queued in case the range is cleared mid-play.
      if(e.time >= limit)break;
      this.cursor++;
      if(e.time < pos-.1*this.speed)continue;
      this.tone(e,Math.max(now+.003,this.anchor+(e.time-this.positionAtAnchor)/this.speed),
        e.pitch===undefined ? .048 : Math.max(.04,(Math.min(limit,e.end??e.time+.1)-e.time)/this.speed));
    }
  }
  private tone(e: Event, time: number, duration: number) {
    const ctx=this.ctx!, bus=this.bus!;
    const osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.type=e.pitch===undefined?'sine':'triangle';
    osc.frequency.value=e.pitch===undefined?(e.accent?1300:900):440*Math.pow(2,(e.pitch-69)/12);
    const volume=e.pitch===undefined?.13:.12*(e.velocity??.7);
    gain.gain.setValueAtTime(.0001,time); gain.gain.exponentialRampToValueAtTime(volume,time+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration+.025);
    osc.connect(gain);gain.connect(bus);osc.start(time);osc.stop(time+duration+.035);
    this.sources.add(osc);osc.onended=()=>{this.sources.delete(osc);osc.disconnect();gain.disconnect();};
  }
}
