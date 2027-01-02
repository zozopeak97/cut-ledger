import {compare,filterChanges,pairClips,toCSV,toSheet,toShotList,cleanNotes,timecode,searchChanges,countChanges} from './ledger.mjs'; import {before,after} from './sample.mjs';
import {readTimeline} from './otio.mjs';
const $=id=>document.getElementById(id), make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
let inputs=[before,after], staged=[before,after], rows=[], end=1;
const versions=[0,0];
// An Arabic or Hebrew name keeps its own word order inside an English line.
const iso=text=>/[\u0590-\u08FF]/.test(text)?`\u2068${text}\u2069`:text;
let cursors=[],activeLabels=[],selected=null;
// Per tab. Restored only when the same two timelines are loaded again.
const STORE='cut-ledger-view';let pair='';
const fingerprint=()=>{let x=2166136261;for(const ch of JSON.stringify(inputs))x=Math.imul(x^ch.codePointAt(0),16777619);return (x>>>0).toString(16);};
function save(){try{sessionStorage.setItem(STORE,JSON.stringify({pair,filter:$('filter').value,search:$('search').value,clip:selected}));}catch{}}
function restore(){
 let saved;try{saved=JSON.parse(sessionStorage.getItem(STORE));}catch{return;}
 if(saved?.pair!==pair||![...$('filter').options].some(o=>o.value===saved.filter))return;
 $('filter').value=saved.filter;$('search').value=typeof saved.search==='string'?saved.search:'';
 const row=visibleChanges().find(r=>r.id===saved.clip);
 selected=row?row.id:null;if(row)$('scrub').value=(row.to||row.from).start;
}

// Notes stay in this tab and return when the same two timelines are loaded again.
const NOTES='cut-ledger-notes';let notes=[];
const allNotes=()=>{try{const all=JSON.parse(sessionStorage.getItem(NOTES));return all&&typeof all==='object'?all:{};}catch{return {};}};
function keepNotes(){try{const all=allNotes();all[pair]=notes;sessionStorage.setItem(NOTES,JSON.stringify(all));}catch{}}
function renderNotes(){
 $('notes').replaceChildren(...notes.map(n=>{const li=make('li','');const jump=make('button',timecode(n.frame,inputs[0].fps));jump.type='button';jump.title=`Move playhead to frame ${n.frame}`;jump.addEventListener('click',()=>{hideBack();selected=null;$('scrub').value=n.frame;seek();mark();save();});const text=make('bdi',n.text);const del=make('button','Remove');del.type='button';del.setAttribute('aria-label',`Remove note: ${n.text}`);del.addEventListener('click',()=>{notes=notes.filter(x=>x!==n);keepNotes();renderNotes();$('note').focus();});li.append(jump,text,del);return li;}));
}
function describeMatching(){
 const untagged=inputs.some(t=>t.clips.some(c=>c.auto)),unclear=rows.filter(r=>r.unclear).length;
 $('matching').hidden=!untagged;
 $('matching').textContent=untagged?`Some clips have no Cut Ledger ID and were matched by name and source file. A renamed or relinked one shows as removed and added.${unclear?` ${unclear} ${unclear===1?'entry is':'entries are'} marked unclear: check by eye.`:''}`:'';
}
const skippedAudio=()=>inputs.flatMap((t,i)=>t.skipped?[`${i?'After':'Before'}: ${t.skipped.join(', ')}`]:[]);
function describeSkipped(){
 const parts=skippedAudio();
 $('skipped').hidden=!parts.length;
 $('skipped').textContent=parts.length?`Audio not compared (${parts.join('; ')}). Only video tracks are checked, so an audio-only change will not show here.`:'';
}
function display(){
 hideBack();
 rows=compare(...inputs);$('rate').textContent=inputs[0].fps; end=Math.max(1,...inputs.flatMap(x=>x.clips.map(c=>c.start+c.length))); $('scrub').max=end-1;
 pair=fingerprint();restore();
 notes=cleanNotes(allNotes()[pair]);renderNotes();
 renderChanges();
 renderTracks();
 describeMatching();
 describeSkipped();
 mark();
 seek();
}
const clipRange=c=>c?`T${c.track} · ${c.start}–${c.start+c.length}`:'—';
// Timecode sits on its own line, each range kept whole.
function timeLine(r){const line=make('small','');line.className='tc';const range=c=>make('bdi',c?`${timecode(c.start,inputs[0].fps)}–${timecode(c.start+c.length,inputs[0].fps)}`:'—');line.append('TC NDF ',range(r.from),' → ',range(r.to));return line;}
const visibleChanges=()=>searchChanges(filterChanges(rows,$('filter').value),$('search').value);
function renderChanges(){
 const changed=visibleChanges(); $('total').textContent=`(${changed.length})`;
 $('clear').disabled=$('filter').value==='All'&&!$('search').value;
 const counts=countChanges(searchChanges(filterChanges(rows),$('search').value));
 $('counts').hidden=!counts.length;
 const chosen=$('filter').value,focused=$('counts').contains(document.activeElement)?document.activeElement.dataset.type:null;
 $('counts').replaceChildren(...counts.map(([type,n])=>{const b=make('button',`${type==='Track'?'Track changed':type} ${n}`);b.type='button';b.dataset.type=type;b.setAttribute('aria-pressed',String(type===chosen));b.addEventListener('click',()=>{$('filter').value=chosen===type?'All':type;$('filter').dispatchEvent(new Event('change'));});return b;}),...($('search').value.trim()?[make('span','(matching the search)')]:[]));
 if(focused)$('counts').querySelector(`[data-type="${focused}"]`)?.focus();
 $('changes').replaceChildren(...changed.map(r=>{const li=make('li','');const jump=make('button',iso(r.name));jump.type='button';jump.className='jump';const frame=(r.to||r.from).start;jump.title=`Move playhead to frame ${frame}`;jump.setAttribute('aria-pressed',String(r.id===selected));jump.addEventListener('click',()=>{selected=r.id;$('scrub').value=frame;seek();mark();save();reveal(jump);});jump.dataset.id=r.id;const what=make('span',`${r.changes.join(' + ')}${r.unclear?' (unclear match)':''} · ${clipRange(r.from)} → ${clipRange(r.to)}`);what.append(timeLine(r));li.append(jump,what);return li;}));
 $('export').disabled=$('sheet').disabled=changed.length===0;
 if(!changed.length){const none=make('li',$('search').value.trim()?'No changes match this filter and search.':'No changes match this filter.');none.className='empty';$('changes').append(none);}
}

let origin=null;
function hideBack(){$('back').hidden=true;origin=null;}
const inView=e=>{const b=e.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight;};
function reveal(button){
 hideBack();
 const picked=[...document.querySelectorAll('.clip.selected')];
 if(!picked.length||picked.every(inView))return;
 const tracks=$('tracks');(tracks.getBoundingClientRect().height<=innerHeight?tracks:picked[0]).scrollIntoView({block:'center'});
 if(inView(button))return;
 origin=button;$('back').textContent=`Back to ${button.textContent} in list`;$('back').hidden=false;$('back').focus({preventScroll:true});
}

function step(by){
 const list=visibleChanges();if(!list.length)return;
 const at=list.findIndex(r=>r.id===selected);
 const next=list[at<0?(by>0?0:list.length-1):(at+by+list.length)%list.length];
 const returning=!$('back').hidden;
 selected=next.id;$('scrub').value=(next.to||next.from).start;seek();mark();save();
 const picked=[...document.querySelectorAll('.clip.selected')];
 if(!picked.every(inView))picked[0].scrollIntoView({block:'center'});
 if(returning){origin=[...document.querySelectorAll('.jump')].find(b=>b.dataset.id===selected);$('back').textContent=`Back to ${iso(next.name)} in list`;}
}

function mark(){
 const list=visibleChanges(),at=list.findIndex(r=>r.id===selected);
 $('prev').disabled=$('next').disabled=!list.length;
 $('position').textContent=!list.length?'No changes in this filter':at<0?`${list.length} ${list.length===1?'change':'changes'}`:`${at+1} of ${list.length} · ${iso(list[at].name)}`;
 for(const b of document.querySelectorAll('.jump'))b.setAttribute('aria-pressed',String(b.dataset.id===selected));
 for(const n of document.querySelectorAll('.clip'))n.classList.toggle('selected',n.dataset.id===selected);
}

function seek(){
 const f=+$('scrub').value; $('frame').textContent=`${f} / ${end-1} · ${timecode(f,inputs[0].fps)} NDF @ ${inputs[0].fps} FPS`;
 for(const [i,timeline] of inputs.entries()){
  const names=timeline.clips.filter(c=>f>=c.start&&f<c.start+c.length).map(c=>iso(c.name)).join(', ')||'No active clips';
  const text=`${i?'After':'Before'}: ${names}`;
  if(activeLabels[i].textContent!==text)activeLabels[i].textContent=text;
 }
 for(const cursor of cursors)cursor.style.left=`${f/end*100}%`;
}
function renderTracks(){
 const stateById=new Map(rows.map(r=>[r.id,r.state]));
 activeLabels=inputs.map(()=>make('p',''));$('active').replaceChildren(...activeLabels);
 cursors=[];
 $('tracks').replaceChildren(...inputs.map((t,i)=>{
  const group=make('div','');group.append(make('h3',`${i?'After':'Before'} · ${iso(t.title)}`));
  const tracks=new Map();
  for(const c of t.clips){if(!tracks.has(c.track))tracks.set(c.track,[]);tracks.get(c.track).push(c);}
  for(const [number,clips] of [...tracks].sort(([a],[b])=>a-b)){
   const lane=make('div','');lane.className='lane';
   const label=make('small',`T${number}`);label.className='track-label';label.title=`Track ${number}`;
   const line=make('div','');line.className='line';line.dataset.track=number;
   const cursor=make('span','');cursor.className='cursor';cursors.push(cursor);line.append(cursor);
   for(const c of clips){
    const n=make('span',c.name);n.className='clip';n.dir='auto';n.dataset.status=stateById.get(c.id);n.style.left=`${c.start/end*100}%`;n.style.width=`${c.length/end*100}%`;n.title=c.name;n.dataset.id=c.id;line.append(n);
   }
   lane.append(label,line);group.append(lane);
  }
  return group;
 }));
}

function err(text){$('error').textContent=text;$('error').hidden=!text;}
$('note-form').addEventListener('submit',e=>{e.preventDefault();const text=$('note').value.trim();if(!text)return;notes=[...notes,{frame:+$('scrub').value,text}].sort((a,b)=>a.frame-b.frame);keepNotes();renderNotes();$('note').value='';});
$('back').addEventListener('click',()=>{const b=origin;hideBack();b.scrollIntoView({block:'center'});b.focus({preventScroll:true});});
$('prev').addEventListener('click',()=>step(-1));
$('next').addEventListener('click',()=>step(1));
// Active only while focus is inside the comparison panel. Physical keys, so an Arabic layout works too.
$('compare').addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target===$('note'))return;const by={BracketLeft:-1,BracketRight:1}[e.code];if(!by)return;e.preventDefault();step(by);});
$('scrub').addEventListener('input',()=>{hideBack();selected=null;mark();seek();save();});
$('search').addEventListener('input',()=>{hideBack();if(!visibleChanges().some(r=>r.id===selected))selected=null;renderChanges();mark();save();});
// The button disables itself once used, so focus moves to the search box instead of being lost.
$('clear').addEventListener('click',()=>{$('search').value='';$('filter').value='All';$('filter').dispatchEvent(new Event('change'));$('search').focus();});
$('filter').addEventListener('change',()=>{hideBack();if(!visibleChanges().some(r=>r.id===selected))selected=null;renderChanges();mark();save();});
$('reset').addEventListener('click',()=>{selected=null;try{sessionStorage.removeItem(STORE);}catch{}inputs=staged=[before,after];versions[0]++;versions[1]++;$('before').value=$('after').value='';$('scrub').value=42;$('filter').value='All';$('search').value='';err('');display();});
async function load(i,f){const version=++versions[i];try{if(f.size>500000)throw Error('Timeline file exceeds 500 KB.');const source=await f.text();if(!source.trim())throw Error('The file is empty.');let data;try{data=JSON.parse(source);}catch{throw Error('The file is not valid JSON.');}const t=readTimeline(data);if(version!==versions[i])return;staged=[...staged];staged[i]=t;compare(...staged);inputs=pairClips(...staged);selected=null;display();err('');}catch(e){if(version===versions[i])err(`Could not compare ${iso(f.name)}: ${e.message} The last usable pair is still shown.`);}}
// A file dropped beside the boxes must not open in the tab, which would throw the comparison away.
const hasFiles=e=>Boolean(e.dataTransfer?.types.includes('Files'));
window.addEventListener('dragover',e=>{if(!hasFiles(e)||e.defaultPrevented)return;e.preventDefault();e.dataTransfer.dropEffect='none';});
window.addEventListener('drop',e=>{if(hasFiles(e))e.preventDefault();});
for(const [i,id] of ['before','after'].entries()){
 const input=$(id),box=input.closest('label');
 input.addEventListener('change',e=>{const f=e.target.files[0];if(f)load(i,f);});
 box.addEventListener('dragover',e=>{if(!hasFiles(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';box.classList.add('over');});
 box.addEventListener('dragleave',e=>{if(!box.contains(e.relatedTarget))box.classList.remove('over');});
 box.addEventListener('drop',e=>{if(!hasFiles(e))return;e.preventDefault();box.classList.remove('over');const files=e.dataTransfer.files;
  if(files.length!==1){err('Drop one file on each box. The last usable pair is still shown.');return;}
  // The file button then shows the name of what is on screen, as it does after choosing a file.
  const one=new DataTransfer();one.items.add(files[0]);input.files=one.files;load(i,files[0]);});
}
function download(body,type,name){const url=URL.createObjectURL(new Blob([body],{type}));const a=make('a','');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
$('export').addEventListener('click',()=>download('\uFEFF'+toCSV(visibleChanges(),inputs[0].fps),'text/csv;charset=utf-8','cut-ledger-changes.csv'));
$('sheet').addEventListener('click',()=>download(toSheet(visibleChanges(),{before:inputs[0].title,after:inputs[1].title,filter:$('filter').selectedOptions[0].textContent,search:$('search').value.trim(),skipped:skippedAudio(),fps:inputs[0].fps}),'text/html;charset=utf-8','cut-ledger-changes.html'));
$('shots').addEventListener('click',()=>download(toShotList(rows,{before:inputs[0].title,after:inputs[1].title,skipped:skippedAudio(),fps:inputs[0].fps,notes}),'text/html;charset=utf-8','cut-ledger-shot-list.html'));
display();
