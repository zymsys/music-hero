import './style.css';
import {demo,parseScore,noteName,type Song,type Part} from './score.ts';
import {defaults,fileId,library,preferences,savePreferences,type SavedSong,type Preferences} from './storage.ts';
import {Transport} from './transport.ts';
import {Highway} from './renderer.ts';
import {emptyFocus,validateFocus,measureAt,setIn,setOut,focusRange} from './focus.ts';
const app=document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML=`
<main class="workspace">
<aside class="sidebar"><header class="top"><div class="brand"><span class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span>Music Hero</span></div><button class="primary" id="import">＋ Import score</button><input id="file" type="file" accept=".gp,.gp3,.gp4,.gp5,.gpx,.musicxml,.xml,.mxl" multiple hidden></header><div class="section-header"><h2>Library</h2><span id="library-count"></span></div><div id="songs" class="songs"></div><div class="library-help">Import Guitar Pro or MusicXML scores. Files stay in this browser.</div></aside>
<section class="practice">
<div class="screen"><div class="screen-head"><div class="screen-status"><span id="state-dot"></span><span id="status">Ready</span></div><div id="measure">Measure 1</div><div class="tuning" id="tuning">E A D G</div></div><canvas id="highway" aria-label="Falling fret numbers on four bass string lanes"></canvas><div id="countdown" class="countdown" hidden></div></div>
</section>
<aside class="control-panel"><div class="songhead"><div><h1 id="title">Open-string warm-up</h1><p id="metadata"></p></div><label class="track-field">Practice track<select id="track"></select></label></div>
<div class="transport">
<div class="scrub-row"><span id="elapsed">0:00</span><div class="timeline"><input aria-label="Playback position" id="scrub" type="range" min="0" max="1" value="0" step=".001"><div id="range-overview" class="range-overview" aria-hidden="true"><span id="range-fill" hidden></span><i id="range-start" hidden></i><i id="range-end" hidden></i></div></div><span id="duration">0:00</span></div>
<div class="controls"><div class="playgroup"><button id="restart" class="icon" title="Restart (Home)" aria-label="Restart">↺</button><button id="prev" class="icon" title="Previous measure" aria-label="Previous measure">‹</button><button id="play" class="play" aria-label="Play">▶ <span>Play</span></button><button id="next" class="icon" title="Next measure" aria-label="Next measure">›</button></div><div class="tempo"><span class="fieldname">Practice tempo</span><div class="tempo-number"><button id="slower" aria-label="Decrease practice tempo">−</button><strong id="speedval">100%</strong><button id="faster" aria-label="Increase practice tempo">+</button></div><span id="bpm"></span></div><div class="look"><label for="look">Look ahead <strong id="lookval">3s</strong></label><input id="look" type="range" min="1.5" max="6" step=".5"></div></div>
</div>
<div class="options"><div class="checks"><label><input type="checkbox" id="metronome"> Metronome</label><label><input type="checkbox" id="countin"> One-bar count-in</label><label><input type="checkbox" id="reference"> Reference notes</label></div></div>
<section class="focus-panel" aria-labelledby="focus-heading"><div class="focus-heading"><h2 id="focus-heading">Practice range</h2><button id="clear-focus" title="Clear range (Esc)">Clear</button></div>
<div class="mark-buttons"><button id="mark-in" title="Mark the current measure as the start ([)"><kbd>[</kbd><span>Mark in<strong id="focus-in">—</strong></span></button><button id="mark-out" title="Mark the current measure as the end (])"><kbd>]</kbd><span>Mark out<strong id="focus-out">—</strong></span></button></div>
<p id="focus-status" class="focus-status" aria-live="polite">Mark the first and last measures.</p>
<label class="repeat-focus"><input type="checkbox" id="repeat-focus"> Repeat range</label>
</section>
<div id="other-tracks" class="other-tracks"></div><p class="keyboard">Space: play/pause · Home: restart<br>[ / ]: mark in/out · Esc: clear<br>←/→: measure</p>
<div id="error" class="error" role="alert" hidden></div>
</aside>
</main>`;
const byId=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const input=(id:string)=>byId<HTMLInputElement>(id);
const select=(id:string)=>byId<HTMLSelectElement>(id);
const transport=new Transport(), highway=new Highway(byId<HTMLCanvasElement>('highway'));
let currentId='demo', song:Song=demo(), part:Part=song.parts[0], prefs:Preferences={...defaults};
let saved:SavedSong[]=[];
let busy=false;let selectionEpoch=0;
const time=(s:number)=>{const n=Math.max(0,Math.floor(s));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
function error(message:string){byId('error').textContent=message;byId('error').hidden=!message;}
function persist(){try{savePreferences(currentId,part.index,prefs);localStorage.setItem('music-hero:last-song',currentId);localStorage.setItem('music-hero:last-track:'+currentId,String(part.index));}catch{error('Practice settings could not be saved in this browser.');}}
function applyPrefs(){
  transport.speed=prefs.speed/100;transport.metronome=prefs.metronome;transport.reference=prefs.reference;transport.countIn=prefs.countIn;
  input('metronome').checked=prefs.metronome;input('countin').checked=prefs.countIn;input('reference').checked=prefs.reference;
  input('look').value=String(prefs.lookAhead);byId('lookval').textContent=prefs.lookAhead+'s';updateTempo();
}
function updateTempo(){byId('speedval').textContent=prefs.speed+'%';byId('bpm').textContent=Math.round(song.tempo*prefs.speed/100)+' / '+song.tempo+' BPM';}
function setSong(id:string,next:Song,index?:number) {
  currentId=id;song=next;part=song.parts.find(p=>p.index===index)||song.parts[0];
  transport.load(song,part.index);
  prefs=preferences(currentId,part.index);prefs.speed=Math.max(25,Math.min(150,Number(prefs.speed)||100));prefs.lookAhead=Math.max(1.5,Math.min(6,Number(prefs.lookAhead)||3));
  byId('title').textContent=song.title;byId('metadata').textContent=[song.artist, song.measures.length+' measures',time(song.duration)+' at full speed'].filter(Boolean).join('  ·  ');
  byId('tuning').textContent=part.tuning.map(noteName).join('  ');
  select('track').replaceChildren(...song.parts.map(p=>new Option(p.name,p.index.toString(),false,p.index===part.index)));
  input('scrub').max=String(song.duration);
  prefs.focus=validateFocus(prefs.focus,song.measures.length);
  byId('duration').textContent=time(song.duration);applyPrefs();updateFocus();if(transport.selection)transport.seek(transport.selection[0]);persist();renderLibrary();renderOtherTracks();error('');
}
function renderOtherTracks(){
  const container=byId('other-tracks');container.replaceChildren();
  for(const track of song.tracks.filter(t=>t.index!==part.index)){
    const label=document.createElement('label'), box=document.createElement('input');
    box.type='checkbox';box.checked=!transport.muted.has(track.index);box.onchange=()=>{if(box.checked)transport.muted.delete(track.index);else transport.muted.add(track.index);transport.refresh();};
    label.append(box,document.createTextNode(' '+track.name));container.append(label);
  }
  container.hidden=!container.childElementCount;
}
function renderLibrary(){
  const items=byId('songs');items.replaceChildren();
  const add=(id:string,title:string,detail:string,isDemo=false)=>{
    const row=document.createElement('div');row.className='library-row'+(currentId===id?' selected':'');
    const button=document.createElement('button');button.className='song';button.type='button';
    const name=document.createElement('strong');name.textContent=title;const desc=document.createElement('small');desc.textContent=detail;
    button.append(name,desc);button.onclick=()=>void openSong(id);row.append(button);
    if(!isDemo){const remove=document.createElement('button');remove.textContent='×';remove.className='remove';remove.title='Remove from library';remove.setAttribute('aria-label','Remove '+title);remove.onclick=async()=>{if(!confirm('Remove “'+title+'” from the local library?'))return;try{await library.remove(id);saved=saved.filter(s=>s.id!==id);if(currentId===id)setSong('demo',demo());else renderLibrary();}catch(e){error(String(e));}};row.append(remove);}
    items.append(row);
  };
  add('demo','Open-string warm-up','Practice exercise',true);
  for(const s of saved)add(s.id,s.title,s.artist||s.name);
  byId('library-count').textContent=String(saved.length);
}
async function openSong(id:string){
  const epoch=++selectionEpoch;
  try {
    const last=Number(localStorage.getItem('music-hero:last-track:'+id)??'-1');
    const item=saved.find(s=>s.id===id);
    const next=id==='demo'?demo():item?parseScore(new Uint8Array(item.bytes),item.name):null;
    if(next && epoch===selectionEpoch)setSong(id,next,last);
  }catch(e){error('Could not open score: '+(e instanceof Error?e.message:String(e)));}
}
async function importFiles(files:FileList|File[]){
  if(busy)return;busy=true;byId<HTMLButtonElement>('import').disabled=true;
  const failures:string[]=[];
  for(const f of Array.from(files)){
    try{
      const bytes=await f.arrayBuffer(), id=await fileId(bytes), parsed=parseScore(new Uint8Array(bytes),f.name.replace(/\.[^.]+$/,''));
      const record:SavedSong={id,name:f.name,title:parsed.title,artist:parsed.artist,bytes,added:Date.now()};
      await library.save(record);saved=[record,...saved.filter(s=>s.id!==id)];setSong(id,parsed,Number(localStorage.getItem('music-hero:last-track:'+id)??'-1'));
    }catch(e){failures.push(f.name+': '+(e instanceof Error?e.message:String(e)));}
  }
  if(failures.length)error(failures.join('\n'));busy=false;byId<HTMLButtonElement>('import').disabled=false;input('file').value='';
}
byId('import').onclick=()=>input('file').click();input('file').onchange=()=>{if(input('file').files)void importFiles(input('file').files!);};
window.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault();});
window.addEventListener('drop',e=>{if(e.dataTransfer?.files.length){e.preventDefault();void importFiles(e.dataTransfer.files);}});
select('track').onchange=()=>setSong(currentId,song,Number(select('track').value));
async function toggle(){try{if(transport.playing)transport.pause();else await transport.play();}catch(e){error('Audio could not start: '+String(e));}}
byId('play').onclick=()=>void toggle();
async function restart(){
  try {
    if(transport.selection){transport.pause();transport.seek(transport.selection[0]);await transport.play();}
    else transport.seek(0);
  } catch(e){error('Audio could not start: '+String(e));}
}
byId('restart').onclick=()=>void restart();
function stepMeasure(dir:number){const pos=Math.max(0,transport.position);const list=song.measures;let idx=list.findLastIndex(m=>m.start<=pos+.005);idx=Math.max(0,idx);
  if(dir<0 && pos-list[idx].start>.2)transport.seek(list[idx].start);else transport.seek(list[Math.max(0,Math.min(list.length-1,idx+dir))].start);}
byId('prev').onclick=()=>stepMeasure(-1);byId('next').onclick=()=>stepMeasure(1);
input('scrub').oninput=()=>transport.seek(Number(input('scrub').value));
input('scrub').addEventListener('pointerup',()=>input('scrub').blur());
function adjustSpeed(amount:number){prefs.speed=Math.max(25,Math.min(150,prefs.speed+amount));transport.setSpeed(prefs.speed/100);updateTempo();persist();}
byId('slower').onclick=()=>adjustSpeed(-5);byId('faster').onclick=()=>adjustSpeed(5);
input('look').oninput=()=>{prefs.lookAhead=Number(input('look').value);byId('lookval').textContent=prefs.lookAhead+'s';persist();};
for(const [id,key] of [['metronome','metronome'],['countin','countIn'],['reference','reference']] as const){
  input(id).onchange=()=>{prefs[key]=input(id).checked;transport[key]=prefs[key];if(key!=='countIn')transport.refresh();persist();};
}
function displayBar(index:number|null) {
  if(index===null)return '—';
  const m=song.measures[index];
  const repeated=song.measures.some((other,i)=>i!==index&&other.number===m.number);
  return repeated?'Measure '+m.number+' · pass '+(song.measures.slice(0,index+1).filter(b=>b.number===m.number).length):'Measure '+m.number;
}
function updateFocus(){
  const range=focusRange(prefs.focus,song.measures);
  transport.setSelection(range,!!prefs.repeatFocus);
  byId('focus-in').textContent=displayBar(prefs.focus.in);
  byId('focus-out').textContent=displayBar(prefs.focus.out);
  byId('mark-in').classList.toggle('marked',prefs.focus.in!==null);
  byId('mark-out').classList.toggle('marked',prefs.focus.out!==null);
  byId<HTMLButtonElement>('clear-focus').disabled=prefs.focus.in===null&&prefs.focus.out===null;
  input('repeat-focus').checked=!!prefs.repeatFocus;input('repeat-focus').disabled=!range;
  const count=range?prefs.focus.out!-prefs.focus.in!+1:0;
  byId('focus-status').textContent=range?(count+' '+(count===1?'measure':'measures')+' selected'):(prefs.focus.in!==null?'Play freely to the end of the section, then mark out.':prefs.focus.out!==null?'Mark the first measure of the section.':'Mark the first and last measures.');
  const start=byId('range-start'),end=byId('range-end'),fill=byId('range-fill');
  const percent=(seconds:number)=>100*seconds/Math.max(.001,song.duration);
  start.hidden=prefs.focus.in===null;end.hidden=prefs.focus.out===null;
  if(prefs.focus.in!==null)start.style.left=percent(song.measures[prefs.focus.in].start)+'%';
  if(prefs.focus.out!==null)end.style.left=percent(song.measures[prefs.focus.out].end)+'%';
  fill.hidden=!range;if(range){fill.style.left=percent(range[0])+'%';fill.style.width=(percent(range[1])-percent(range[0]))+'%';}
}
function mark(which:'in'|'out'){
  const pos=transport.isCountingIn?transport.countInTarget:transport.position;
  // The endpoint of a completed range belongs to the last included measure.
  const index=measureAt(song.measures,transport.finished&&transport.selection?Math.min(pos,transport.selection[1]-.00001):pos);
  prefs.focus=which==='in'?setIn(prefs.focus,index):setOut(prefs.focus,index);
  const range=focusRange(prefs.focus,song.measures);
  if(range){transport.pause();transport.setSelection(range,prefs.repeatFocus);transport.seek(range[0]);}
  updateFocus();persist();
}
function clearFocus(){
  prefs.focus=emptyFocus();updateFocus();persist();
}
byId('mark-in').onclick=()=>mark('in');
byId('mark-out').onclick=()=>mark('out');
byId('clear-focus').onclick=clearFocus;
for(const id of ['mark-in','mark-out','clear-focus'])byId(id).addEventListener('pointerup',()=>byId(id).blur());
input('repeat-focus').onchange=()=>{prefs.repeatFocus=input('repeat-focus').checked;updateFocus();persist();};
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  const target=e.target as HTMLElement;
  if(target.closest('textarea,select,[contenteditable=true],input:not([type=range]):not([type=checkbox])'))return;
  if(e.code==='BracketLeft'||e.code==='BracketRight'){
    e.preventDefault();if(!e.repeat)mark(e.code==='BracketLeft'?'in':'out');return;
  }
  if(e.code==='Escape'){e.preventDefault();clearFocus();return;}
  if(e.code==='Home'){e.preventDefault();void restart();return;}
  if(target.closest('button,input'))return;
  switch(e.code){case'Space':e.preventDefault();void toggle();break;case'ArrowLeft':e.preventDefault();stepMeasure(-1);break;case'ArrowRight':e.preventDefault();stepMeasure(1);break;}
});
function frame(){
  const position=transport.position;const remaining=transport.countRemaining;const countdown=byId('countdown');countdown.hidden=!remaining;countdown.textContent=remaining?String(remaining):'';const m=song.measures.findLast(v=>v.start<=Math.max(0,position))||song.measures[0];
  highway.render(song,part,position,prefs.lookAhead,prefs.speed/100,transport.playing,transport.selection,remaining?transport.countInTarget:undefined);
  byId('measure').textContent='Measure '+(m?.number??1)+(song.measures.length!==(song.measures.at(-1)?.number??0)?' · '+(song.measures.indexOf(m)+1)+' / '+song.measures.length:' / '+song.measures.length);
  byId('status').textContent=remaining?'Count-in':transport.playing?'Playing':transport.finished?(transport.selection?'Range complete':'Finished'):position>0?'Paused':'Ready';
  byId('state-dot').classList.toggle('active',transport.playing);
  const play=byId('play'),label=transport.playing?'Pause':'Play';if(play.getAttribute('aria-label')!==label){play.setAttribute('aria-label',label);play.innerHTML=transport.playing?'Ⅱ <span>Pause</span>':'▶ <span>Play</span>';}
  input('scrub').value=String(Math.max(0,Math.min(song.duration,position)));byId('elapsed').textContent=time(position);
  requestAnimationFrame(frame);
}
const restoreId=localStorage.getItem('music-hero:last-song');
setSong('demo',song);requestAnimationFrame(frame);
library.list().then(list=>{saved=list.sort((a,b)=>b.added-a.added);renderLibrary();if(restoreId&&saved.some(s=>s.id===restoreId))void openSong(restoreId);}).catch(()=>error('The browser could not open the local library. Imported files may not persist.'));
