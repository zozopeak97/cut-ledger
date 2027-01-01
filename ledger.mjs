const status = ['Added', 'Removed', 'Changed', 'Unchanged'];
export function validate(t) {
  if (!t || typeof t.title !== 'string' || !t.title.trim() || t.title.length > 120 || typeof t.fps !== 'string' || !/^\d{1,5}(?:\/\d{1,5})?$/.test(t.fps)) throw Error('Set a title and a positive FPS or fraction, written as text such as "24".');
  if (t.fps.split('/').some(n => +n <= 0)) throw Error('FPS must be positive.');
  if (!Array.isArray(t.clips) || t.clips.length > 500) throw Error('Use a clips array with at most 500 clips.');
  const ids = new Set();
  for (const [n, c] of t.clips.entries()) {
    if (!c || typeof c.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(c.id) || ids.has(c.id) || typeof c.name !== 'string' || !c.name || c.name.length > 120 || !Number.isSafeInteger(c.start) || c.start < 0 || !Number.isSafeInteger(c.length) || c.length < 1 || c.start+c.length>1e7 || !Number.isSafeInteger(c.track) || c.track < 1 || c.track > 8) throw Error(`Clip ${n+1}: each clip needs a unique ID, short name, positive length, start ≥ 0 and track 1–8.`);
    ids.add(c.id);
  }
  return t;
}
const hash = text => [2166136261, 33554467].map(seed => { let x=seed; for(const ch of text) x=Math.imul(x^ch.codePointAt(0),16777619); return (x>>>0).toString(16).padStart(8,'0'); }).join('');
// Gives untagged clips an ID both versions share, only where name and source file point to one clip on each side.
// Repeats pair only when their source segment tells them apart. Everything else stays unpaired and is marked unclear.
export function pairClips(before, after) {
  validate(before); validate(after);
  const sides = [before, after].map(t => ({...t, clips: t.clips.map(c => ({...c}))}));
  const groups = new Map();
  sides.forEach((t, side) => t.clips.forEach(c => {
    if (typeof c.auto?.name !== 'string') return;
    const key = JSON.stringify([c.auto.name, c.auto.source]);
    if (!groups.has(key)) groups.set(key, [[], []]);
    groups.get(key)[side].push(c);
  }));
  for (const [key, [a, b]] of groups) {
    const known = Boolean((a[0] ?? b[0]).auto.source);
    const give = (clips, id) => clips.forEach(c => { c.id=id; delete c.unclear; });
    if (known && a.length<=1 && b.length<=1) { give([...a, ...b], `auto-${hash(key)}`); continue; }
    // First pair repeats that are identical in place, then ones whose source segment is unique on both sides,
    // so a ripple edit earlier in the timeline does not make them unclear.
    const segment = c => JSON.stringify([c.auto.sourceStart, c.length]);
    const exact = c => JSON.stringify([c.start, c.track, c.auto.sourceStart, c.length]);
    let rest=[...a]; const left=[...b]; let n=0;
    const pair = (c, o) => { give([c, o], `auto-${hash(key)}-${++n}`); rest.splice(rest.indexOf(c),1); left.splice(left.indexOf(o),1); };
    if (known) {
      for (const c of [...rest]) { const o=left.find(x => exact(x)===exact(c)); if (o) pair(c,o); }
      for (const c of [...rest]) { const mine=rest.filter(x => segment(x)===segment(c)), theirs=left.filter(x => segment(x)===segment(c)); if (mine.length===1 && theirs.length===1) pair(c,theirs[0]); }
    }
    const onlyOneSide = !a.length || !b.length || (known && (!rest.length || !left.length));
    [rest, left].forEach((clips, side) => clips.forEach((c, i) => { c.id=`${side?'new':'old'}-${hash(key)}-${i+1}`; if (onlyOneSide) delete c.unclear; else c.unclear=true; }));
  }
  return sides;
}
export function compare(before, after) {
  [before, after] = pairClips(before, after);
  const ratio = rate => rate.split('/').map(Number).concat(1).slice(0,2);
  const a=ratio(before.fps), b=ratio(after.fps);
  if(a[0]*b[1]!==b[0]*a[1]) throw Error('Both timelines must have the same FPS.');
  const old = new Map(before.clips.map(c => [c.id,c])), next = new Map(after.clips.map(c => [c.id,c]));
  return [...new Set([...old.keys(), ...next.keys()])].map(id => {
    const from=old.get(id), to=next.get(id);
    const changes = !from ? ['Added'] : !to ? ['Removed'] : [from.start!==to.start&&'Moved',from.length!==to.length&&'Resized',from.track!==to.track&&'Track',from.name!==to.name&&'Renamed'].filter(Boolean);
    return {id,name:to?.name ?? from.name,from,to,changes,unclear:Boolean((from??to).unclear),state: !from ? 'Added' : !to ? 'Removed' : changes.length ? 'Changed' : 'Unchanged'};
  }).sort((a,b)=>status.indexOf(a.state)-status.indexOf(b.state) || (a.to??a.from).start-(b.to??b.from).start || a.id.localeCompare(b.id));
}
const filters=new Set(['All','Added','Removed','Moved','Resized','Track','Renamed']);
export function filterChanges(rows,type='All'){
 if(!filters.has(type))throw Error('Unknown change filter.');
 return rows.filter(r=>type==='All'?r.changes.length>0:r.changes.includes(type));
}
// Non-drop timecode counted at the nearest whole frame rate. For 29.97 and 23.976 it drifts from clock time.
export function timecode(frame,fps){
 const [n,d=1]=String(fps).split('/').map(Number),base=Math.max(1,Math.round(n/d)),two=v=>String(v).padStart(2,'0'),s=Math.floor(frame/base);
 return `${two(Math.floor(s/3600))}:${two(Math.floor(s/60)%60)}:${two(s%60)}:${String(frame%base).padStart(String(base-1).length<2?2:String(base-1).length,'0')}`;
}
// Counted from the clips that match the search, before the type filter. One clip can have several types.
export function countChanges(rows){
 return ['Added','Removed','Moved','Resized','Track','Renamed'].map(type=>[type,rows.filter(r=>r.changes.includes(type)).length]).filter(([,n])=>n);
}
export function searchChanges(rows,query=''){
 const fold=v=>String(v).normalize('NFC').toLocaleLowerCase().trim(),q=fold(query);
 return q?rows.filter(r=>fold(r.name).includes(q)||r.from&&fold(r.from.name).includes(q)):rows;
}
export function toCSV(rows,fps){
 const csv=v=>{const s=String(v??'');return '"'+(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'};
 const bounds=c=>c?[c.track,c.start,c.start+c.length]:['','',''];
 const times=c=>c?[timecode(c.start,fps),timecode(c.start+c.length,fps)]:['',''];
 return [['ID','Clip','Changes','Before track','Before IN','Before OUT (exclusive)','After track','After IN','After OUT (exclusive)',...(fps?['Before TC IN (NDF)','Before TC OUT (NDF)','After TC IN (NDF)','After TC OUT (NDF)','TC frame rate (FPS)']:[])],...rows.filter(r=>r.changes.length).map(r=>[r.id,r.name,r.changes.join(' + ')+(r.unclear?' (unclear match)':''),...bounds(r.from),...bounds(r.to),...(fps?[...times(r.from),...times(r.to),fps]:[])])].map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n';
}
// A page to read or print. It follows the same filtered list as the CSV and loads nothing.
export function toSheet(rows,{before,after,filter='All',search='',skipped=[],fps}){
 const h=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const at=c=>c?`T${c.track} · ${c.start}–${c.start+c.length}${fps?`<br><small>${timecode(c.start,fps)} – ${timecode(c.start+c.length,fps)} NDF</small>`:''}`:'—', list=rows.filter(r=>r.changes.length);
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Cut Ledger changes</title><style>body{font:16px system-ui;max-width:860px;margin:auto;padding:20px;color:#17191f;background:#fff;line-height:1.5}table{border-collapse:collapse;width:100%}th,td{text-align:start;vertical-align:top;padding:8px;border-bottom:1px solid #ccd0da;overflow-wrap:anywhere}small{white-space:nowrap}.note{border:1px solid #b98a2e;border-radius:6px;padding:8px 12px}@media(max-width:520px){thead{display:none}tr{display:block;border-bottom:1px solid #999;padding:8px 0}td{display:block;border:0;padding:1px 0}td::before{content:attr(data-label) ": ";color:#555}}</style>
<h1>Cut Ledger changes</h1><p>Before: <bdi>${h(before)}</bdi><br>After: <bdi>${h(after)}</bdi><br>Change type: ${h(filter)}.${search?` Name contains: <bdi>${h(search)}</bdi>.`:''} ${list.length} ${list.length===1?'change':'changes'}.</p>${skipped.length?`<p class="note">Audio not compared (${h(skipped.join('; '))}). An audio-only change does not show here.</p>`:''}${list.length?`<table><thead><tr><th>Clip</th><th>Change</th><th>Before</th><th>After</th></tr></thead><tbody>${list.map(r=>`<tr><td data-label="Clip"><bdi>${h(r.name)}</bdi></td><td data-label="Change">${h(r.changes.join(' + '))}${r.unclear?' (unclear match, check by eye)':''}</td><td data-label="Before">${at(r.from)}</td><td data-label="After">${at(r.to)}</td></tr>`).join('')}</tbody></table>`:`<p>No changes match this filter${search?' and search':''}.</p>`}<p>T is the track number. Frame ranges are IN inclusive and OUT exclusive.${fps?` Timecode is non-drop (NDF), counted from zero at ${h(fps)} FPS.`:''}</p></html>`;
}
// A note belongs to one shot of the newer edit: the one on the lowest track that covers its frame.
export function placeNotes(shots,notes){
 const on=new Map(),loose=[];
 for(const note of [...notes].sort((a,b)=>a.frame-b.frame)){
  const shot=shots.filter(r=>note.frame>=r.to.start&&note.frame<r.to.start+r.to.length).sort((a,b)=>a.to.track-b.to.track)[0];
  if(!shot){loose.push(note);continue;}
  if(!on.has(shot))on.set(shot,[]);on.get(shot).push(note);
 }
 return {on,loose};
}
// Stored notes are read back as untrusted: anything that is not a frame and a short line of text is dropped.
export function cleanNotes(list){
 return Array.isArray(list)?list.filter(n=>n&&Number.isSafeInteger(n.frame)&&n.frame>=0&&typeof n.text==='string'&&n.text.trim()&&n.text.length<=200).slice(0,200).map(n=>({frame:n.frame,text:n.text})):[];
}
// Every shot of the newer edit in playing order, with a box to tick and room to write. Not filtered.
export function toShotList(rows,{before,after,skipped=[],fps,notes=[]}){
 const h=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const order=side=>(a,b)=>a[side].start-b[side].start||a[side].track-b[side].track;
 const shots=rows.filter(r=>r.to).sort(order('to')),gone=rows.filter(r=>!r.to).sort(order('from'));
 const {on,loose}=placeNotes(shots,notes),said=n=>`<bdi>${timecode(n.frame,fps)}</bdi> <bdi>${h(n.text)}</bdi>`;
 const at=frame=>`<span class="tc">${timecode(frame,fps)}</span><br><small>frame ${frame}</small>`;
 const note=r=>(r.state==='Added'?'New':r.changes.join(' + ')||'Same')+(r.unclear?' (unclear match, check by eye)':'');
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Cut Ledger shot list</title><style>@page{margin:12mm}body{font:15px system-ui;max-width:980px;margin:auto;padding:20px;color:#17191f;background:#fff;line-height:1.4}table{border-collapse:collapse;width:100%}th,td{border:1px solid #8a90a0;padding:6px;text-align:start;vertical-align:top}td.name{overflow-wrap:break-word;min-width:7em}.tc{white-space:nowrap}thead{display:table-header-group}tr{break-inside:avoid}small{color:#4a5060;white-space:nowrap}.box{display:inline-block;width:14px;height:14px;border:1.5px solid #17191f}.notes{width:22%}@media screen and (max-width:640px){thead{display:none}tr{display:block;border:1px solid #8a90a0;border-radius:6px;margin-bottom:10px;padding:8px}td,td.name{display:block;border:0;padding:1px 0;min-width:0;overflow-wrap:anywhere}td::before{content:attr(data-label) ": ";color:#4a5060}td br{display:none}td small{margin-inline-start:6px}}@media print{body{padding:0;font-size:9.5pt;max-width:none}th,td{padding:4px}}</style>
<h1>Shot list</h1><p><bdi>${h(after)}</bdi>, compared with <bdi>${h(before)}</bdi>. ${shots.length} ${shots.length===1?'shot':'shots'} in playing order.</p>${skipped.length?`<p>Audio not compared (${h(skipped.join('; '))}).</p>`:''}<table><thead><tr><th>Done</th><th>#</th><th>Shot</th><th>Track</th><th>IN</th><th>OUT (exclusive)</th><th>Frames</th><th>Since before</th><th class="notes">Notes</th></tr></thead><tbody>${shots.map((r,i)=>`<tr><td data-label="Done"><span class="box"></span></td><td data-label="#">${i+1}</td><td class="name" data-label="Shot"><bdi>${h(r.to.name)}</bdi></td><td data-label="Track">T${r.to.track}</td><td data-label="IN">${at(r.to.start)}</td><td data-label="OUT (exclusive)">${at(r.to.start+r.to.length)}</td><td data-label="Frames">${r.to.length}</td><td data-label="Since before">${h(note(r))}</td><td data-label="Notes">${(on.get(r)||[]).map(said).join('<br>')}</td></tr>`).join('')}</tbody></table>${loose.length?`<h2>Notes outside any shot</h2><ul>${loose.map(n=>`<li>${said(n)}</li>`).join('')}</ul>`:''}${gone.length?`<h2>No longer in the edit</h2><ul>${gone.map(r=>`<li><bdi>${h(r.from.name)}</bdi> (was T${r.from.track}, ${timecode(r.from.start,fps)})${r.unclear?', unclear match, check by eye':''}</li>`).join('')}</ul>`:''}<p>Timecode is non-drop (NDF), counted from zero at ${h(fps)} FPS. Print from your browser menu or with Ctrl+P.</p></html>`;
}
