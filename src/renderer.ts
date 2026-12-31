import { noteName, type Part, type Song } from './score.ts';
import { noteHeadHeights } from './note-layout.ts';
const colors=['#f3bd73','#65cbd1','#a8d996','#c5a3f3'];
export class Highway {
  private ctx: CanvasRenderingContext2D;
  private width=0; private height=0;
  private cachedPart?: Part; private cachedScale=0; private cachedHeight=0;
  private headHeights:number[]=[];
  constructor(private canvas:HTMLCanvasElement) {
    this.ctx=canvas.getContext('2d')!;
    new ResizeObserver(()=>this.resize()).observe(canvas);this.resize();
  }
  private resize(){
    const {width,height}=this.canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
    this.width=width;this.height=height;
    this.canvas.width=Math.max(1,Math.round(width*dpr));this.canvas.height=Math.max(1,Math.round(height*dpr));
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  render(song:Song,part:Part,position:number,lookAhead:number,speed:number,playing:boolean,selection:[number,number]|null=null,countTarget?:number) {
    const c=this.ctx,w=this.width,h=this.height;if(!w||h<100)return;
    const side=Math.min(54,w*.1),gap=5,laneW=(w-side*2-gap*3)/4,top=8,now=h-69;
    const pixels=(now-top)/Math.max(.2,lookAhead*speed);
    const laneX=(i:number)=>side+i*(laneW+gap);
    const y=(t:number)=>now-(t-position)*pixels;
    const noteW=Math.max(10,Math.min(76,laneW-8)),idealH=Math.min(38,Math.max(20,noteW*.54));
    if(this.cachedPart!==part||this.cachedScale!==pixels||this.cachedHeight!==idealH){
      this.headHeights=noteHeadHeights(part.notes,pixels,idealH);this.cachedPart=part;this.cachedScale=pixels;this.cachedHeight=idealH;
    }
    c.clearRect(0,0,w,h);c.fillStyle='#101a26';c.fillRect(0,0,w,h);
    for(let i=0;i<4;i++){
      const x=laneX(i);
      c.fillStyle=i%2?'#1a2938':'#182635';c.fillRect(x,top,laneW,now-top+20);
      c.strokeStyle='#26394b';c.lineWidth=1;c.beginPath();c.moveTo(x+laneW/2,top);c.lineTo(x+laneW/2,now+20);c.stroke();
    }
    c.save();c.beginPath();c.rect(0,top,w,now-top+20);c.clip();
    c.textBaseline='middle';
    if(selection){
      const topY=Math.max(top,y(selection[1])),bottomY=Math.min(now+20,y(selection[0]));
      if(bottomY>topY){c.fillStyle='#efbd7912';c.fillRect(side,topY,w-2*side,bottomY-topY);}
      for(const [index,label] of [[0,'IN'],[1,'OUT']] as const){
        const yy=y(selection[index]);
        if(yy<top||yy>now+20)continue;
        c.strokeStyle='#efbd79';c.lineWidth=1.5;c.setLineDash([5,4]);c.beginPath();c.moveTo(side,yy);c.lineTo(w-side,yy);c.stroke();c.setLineDash([]);
        if(Math.abs(yy-now)>16){c.fillStyle='#efbd79';c.font='bold 10px system-ui';c.textAlign='left';c.fillText(label,w-side+4,yy);}
      }
    }
    const visibleNote=(note:Part['notes'][number])=>
      !(playing&&selection&&(note.start<selection[0]-.00001||note.start>=selection[1]-.00001))&&
      !(countTarget!==undefined&&note.start<countTarget-.00001);
    for(const measure of song.measures){
      if(measure.end<position-.5||measure.start>position+lookAhead*speed+.5)continue;
      measure.beatTimes.forEach((time,i)=>{
        const yy=y(time);
        c.strokeStyle=i===0?'#637487':'#314253';c.lineWidth=i===0?1.4:1;
        c.beginPath();c.moveTo(side,yy);c.lineTo(w-side,yy);c.stroke();
        // Keep the fixed NOW label clear of passing bar numbers.
        if(i===0&&Math.abs(yy-now)>16){c.fillStyle='#9eafbd';c.font='11px system-ui';c.textAlign='right';c.fillText('m. '+measure.number,side-6,yy);}
      });
    }
    // Draw all sustain tails before the heads so tails never obscure another attack.
    for(let i=0;i<part.notes.length;i++){
      const note=part.notes[i];if(!visibleNote(note)||note.end<position-.14||note.start>position+lookAhead*speed+.3)continue;
      const x=laneX(note.lane)+laneW/2,yy=y(note.start),endY=y(note.end),half=this.headHeights[i]/2;
      const tailEnd=Math.min(now,yy-half);
      if(tailEnd-endY>4){
        c.fillStyle=colors[note.lane]+'75';c.beginPath();c.roundRect(x-4,endY,8,tailEnd-endY,4);c.fill();
      }
    }
    // The play line sits behind the note heads so it never cuts through the fret numerals.
    c.strokeStyle='#f1f5f4';c.lineWidth=2;c.beginPath();c.moveTo(side-5,now);c.lineTo(w-side+5,now);c.stroke();
    for(let i=0;i<part.notes.length;i++){
      const note=part.notes[i];if(!visibleNote(note)||note.end<position-.14||note.start>position+lookAhead*speed+.3)continue;
      const x=laneX(note.lane)+laneW/2,yy=y(note.start),headH=this.headHeights[i],half=headH/2;
      // Only introduce completely visible heads. Don't show chopped lettering at the entrance.
      if(yy-half<top||yy+half>now+20)continue;
      c.fillStyle=colors[note.lane];c.beginPath();c.roundRect(x-noteW/2,yy-half,noteW,headH,Math.min(7,headH/3));c.fill();
      if(headH>=7){
        const fontSize=Math.min(26,headH*.78,noteW*.45);
        c.fillStyle='#142030';c.font='800 '+fontSize+'px system-ui';c.textAlign='center';c.textBaseline='middle';
        c.fillText(note.dead?'×':String(note.fret),x,yy,Math.max(1,noteW-4));
      }
    }
    c.restore();
    c.font='bold 10px system-ui';c.fillStyle='#c9d5de';c.textAlign='right';c.textBaseline='middle';c.fillText('NOW',side-8,now);
    for(let i=0;i<4;i++){
      const x=laneX(i)+laneW/2,active=playing&&part.notes.some(n=>visibleNote(n)&&n.lane===i&&n.start<=position&&n.end>position);
      const badgeW=Math.min(48,laneW-5);
      c.strokeStyle=colors[i];c.lineWidth=active?3:1.2;c.fillStyle=active?colors[i]:'#132233';
      c.beginPath();c.roundRect(x-badgeW/2,now+25,badgeW,34,8);c.fill();c.stroke();
      c.textAlign='center';c.fillStyle=active?'#142030':colors[i];c.font='800 18px system-ui';c.fillText(noteName(part.tuning[i]),x,now+42);
    }
  }
}
