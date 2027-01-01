import {test} from 'node:test'; import assert from 'node:assert/strict'; import {compare,filterChanges,toCSV,validate} from './ledger.mjs'; import {before,after} from './sample.mjs';
test('the shot list has every shot of the newer edit in order, lists removed ones and escapes names', async () => {
  const { toShotList } = await import('./ledger.mjs');
  const named = { ...after, clips: after.clips.map(c => c.id === 'bridge' ? { ...c, name: '<img> جسر' } : c) };
  const page = toShotList(compare(before, named), { before: before.title, after: after.title, fps: '24' });
  const body = page.split('<tbody>')[1].split('</tbody>')[0];
  assert.equal(body.split('<tr>').length - 1, named.clips.length);
  const starts = [...body.matchAll(/data-label="IN"><span class="tc">[\d:]+<\/span><br><small>frame (\d+)/g)].map(m => +m[1]);
  assert.deepEqual(starts, named.clips.map(c => c.start).sort((a, b) => a - b));
  assert.match(page, /No longer in the edit/);
  assert.match(page, /&lt;img&gt; جسر/);
  assert.doesNotMatch(page, /<img>|<script/);
});
test('notes land on one shot each in the shot list, loose ones are listed and text is escaped', async () => {
  const { toShotList, cleanNotes } = await import('./ledger.mjs');
  const notes = [{ frame: 100, text: '<img> أبطأ' }, { frame: 20, text: 'cut on the beat' }, { frame: 9000, text: 'after the end' }];
  const page = toShotList(compare(before, after), { before: 'A', after: 'B', fps: '24', notes });
  const cell = text => page.split('<tr>').find(r => r.includes(text));
  assert.match(cell('River bridge'), /&lt;img&gt; أبطأ/);
  assert.match(cell('Street lights'), /00:00:00:20<\/bdi> <bdi>cut on the beat/);
  assert.equal(page.split('cut on the beat').length, 2);
  assert.match(page, /Notes outside any shot[\s\S]*after the end/);
  assert.doesNotMatch(page, /<img>/);
  assert.deepEqual(cleanNotes([{ frame: 1, text: 'ok' }, { frame: -1, text: 'x' }, { frame: 2, text: ' ' }, null, { frame: 3, text: 4 }]), [{ frame: 1, text: 'ok' }]);
  assert.deepEqual(cleanNotes('junk'), []);
});
test('classifies additions, removals, moves, resize and unchanged by clip ID',()=>{const r=compare(before,after);assert.equal(r.length,5);assert.deepEqual(r.find(x=>x.id==='station').changes,['Moved','Resized']);assert.equal(r.find(x=>x.id==='bridge').state,'Added');assert.equal(r.find(x=>x.id==='sky').state,'Removed');assert.equal(r.find(x=>x.id==='street').state,'Unchanged');});
test('rejects mismatched rates, duplicates and half-written clips',()=>{assert.throws(()=>compare(before,{...after,fps:'25'}),/same FPS/);assert.doesNotThrow(()=>compare(before,{...after,fps:'48/2'}));assert.throws(()=>validate({...before,clips:[before.clips[0],before.clips[0]]}),/unique ID/);assert.throws(()=>validate({...after,clips:[{id:'bad'}]}),/unique ID/);});
test('CSV uses exclusive OUT, quotes values and escapes formula-like names',()=>{const edited={...after,clips:after.clips.map(x=>x.id==='bridge'?{...x,name:' =1+1, "sample"'}:x)}; const csv=toCSV(compare(before,edited));assert.match(csv,/OUT \(exclusive\)/);assert.match(csv,/"' =1\+1, ""sample"""/);assert.match(csv,/"94","128"/);assert.doesNotMatch(csv,/"street"/);});

test('type filters include multi-change clips once and export only the selected set',()=>{const rows=compare(before,after);assert.deepEqual(filterChanges(rows,'Moved').map(r=>r.id),['title','station']);const resized=filterChanges(rows,'Resized');assert.equal(resized.length,1);assert.match(toCSV(resized),/Empty station/);assert.doesNotMatch(toCSV(resized),/River bridge/);assert.deepEqual(filterChanges(rows,'Renamed'),[]);assert.throws(()=>filterChanges(rows,'unknown'),/Unknown/);});

test('track-only edits count and CSV retains old and new tracks',()=>{const a={title:'A',fps:'24',clips:[{id:'one',name:'First',track:1,start:10,length:2}]};const b={...a,clips:[{...a.clips[0],track:3}]};const only=filterChanges(compare(a,b),'Track');assert.equal(only.length,1);assert.deepEqual(only[0].changes,['Track']);assert.match(toCSV(only),/"1","10","12","3","10","12"/);});

test('the change sheet escapes names, flags skipped audio and unclear matches, and loads nothing',async()=>{const {toSheet}=await import('./ledger.mjs');
 const rows=[{name:'<img src=x>',changes:['Added'],unclear:true,to:{track:1,start:0,length:5}},{name:'same',changes:[],from:{track:1,start:5,length:5},to:{track:1,start:5,length:5}}];
 const page=toSheet(rows,{before:'A & "B"',after:'<script>',skipped:['After: A1']});
 assert.match(page,/&lt;img src=x&gt;/);assert.doesNotMatch(page,/<img|<script|<link|src="|href="|>same</);assert.match(page,/A &amp; &quot;B&quot;/);assert.match(page,/unclear match/);assert.match(page,/Audio not compared \(After: A1\)/);assert.match(page,/1 change\./);assert.match(page,/default-src 'none'/);
 assert.match(toSheet([],{before:'a',after:'b'}),/No changes match this filter/);});

test('timecode follows the frame rate and is added to CSV and sheet after the frame numbers',async()=>{const {timecode,toCSV,toSheet}=await import('./ledger.mjs');
 assert.equal(timecode(0,'24'),'00:00:00:00');assert.equal(timecode(94,'24'),'00:00:03:22');assert.equal(timecode(24*3661+5,'24'),'01:01:01:05');assert.equal(timecode(30,'30000/1001'),'00:00:01:00');assert.equal(timecode(125,'120'),'00:00:01:005');
 const rows=[{id:'a',name:'n',changes:['Added'],to:{track:1,start:24,length:48}}];
 assert.match(toCSV(rows,'24'),/"1","24","72","","","00:00:01:00","00:00:03:00"/);assert.doesNotMatch(toCSV(rows),/TC IN/);
 assert.match(toSheet(rows,{before:'a',after:'b',fps:'24'}),/00:00:01:00 – 00:00:03:00[\s\S]*non-drop/);});

test('every timecode export says NDF with its rate, and search narrows by old or new name',async()=>{const {toCSV,toSheet,searchChanges}=await import('./ledger.mjs');
 const rows=[{id:'a',name:'River Bridge',changes:['Renamed'],from:{track:1,start:30,length:30,name:'Old walk'},to:{track:1,start:30,length:30}},{id:'b',name:'لقطة الميدان',changes:['Added'],to:{track:1,start:0,length:5}}];
 const csv=toCSV(rows,'30000/1001');assert.match(csv,/Before TC IN \(NDF\).*TC frame rate \(FPS\)/);assert.match(csv,/"00:00:01:00","00:00:02:00","00:00:01:00","00:00:02:00","30000\/1001"/);assert.match(csv,/"1","30","60"/);
 assert.match(toSheet(rows,{before:'a',after:'b',fps:'30000/1001',search:'<x>'}),/Name contains: <bdi>&lt;x&gt;[\s\S]*NDF[\s\S]*non-drop \(NDF\), counted from zero at 30000\/1001 FPS/);
 assert.deepEqual(searchChanges(rows,' river ').map(r=>r.id),['a']);assert.deepEqual(searchChanges(rows,'OLD').map(r=>r.id),['a']);assert.deepEqual(searchChanges(rows,'الميدان').map(r=>r.id),['b']);assert.equal(searchChanges(rows,'  ').length,2);assert.equal(searchChanges(rows,'zzz').length,0);});

test('change counts cover each type, count a clip once per type and skip empty types',async()=>{const {countChanges}=await import('./ledger.mjs');
 assert.deepEqual(countChanges([{changes:['Moved','Resized']},{changes:['Moved']},{changes:['Added']},{changes:[]}]),[['Added',1],['Moved',2],['Resized',1]]);assert.deepEqual(countChanges([]),[]);});
