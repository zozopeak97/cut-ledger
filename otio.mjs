import {validate} from './ledger.mjs';
const tag=(o,name)=>o?.OTIO_SCHEMA===name;
const label=o=>typeof o?.name==='string'&&o.name?` "${o.name.slice(0,40)}"`:'';
const has=o=>Array.isArray(o)&&o.length>0;
// skipped lists what an OTIO import left out, so a hand-written JSON file cannot set it.
export function readTimeline(t){if(tag(t,'Timeline.1'))return fromOTIO(t);validate(t);const {skipped,...rest}=t;return rest;}
export function fromOTIO(t){
 // where names the first blocking track or item. Names are shown as plain text.
 let where='';
 const unsupported=msg=>{throw Error(`Unsupported OTIO: ${where}${msg}`);};
 if(!tag(t,'Timeline.1')||!tag(t.tracks,'Stack.1')||!Array.isArray(t.tracks.children))unsupported('expected a Timeline.1 containing Stack.1 tracks.');
 if(t.tracks.source_range||has(t.tracks.effects))unsupported('trimmed or retimed stacks are not supported.');
 let fps;
 function rt(x){if(!tag(x,'RationalTime.1')||!Number.isSafeInteger(x.value)||x.value<0||!Number.isSafeInteger(x.rate)||x.rate<1||x.rate>99999)unsupported('time values must use nonnegative integral frames at an integer rate.');if(fps===undefined)fps=x.rate;if(fps!==x.rate)unsupported('all times in each OTIO timeline must use the same rate.');return x.value;}
 if(t.global_start_time&&rt(t.global_start_time)!==0)unsupported('only zero timeline origins are supported.');
 const tracks=t.tracks.children;
 if(!tracks.length||tracks.length>32)unsupported('expected one to 32 tracks.');
 // Audio is left out of the comparison and reported. Video tracks are numbered among themselves.
 const skipped=[];let video=0;
 const clips=[];
 for(const [i,tr] of tracks.entries()){
  where=`track ${i+1}${label(tr)}: `;
  if(!tag(tr,'Track.1'))unsupported(`it is a ${String(tr?.OTIO_SCHEMA).slice(0,30)}, not a track.`);
  if(tr.kind==='Audio'){skipped.push(typeof tr.name==='string'&&tr.name?tr.name.slice(0,40):`track ${i+1}`);continue;}
  if(tr.kind!=='Video')unsupported(`its kind is ${String(tr.kind).slice(0,20)}. Only Video tracks are compared, and Audio tracks are skipped.`);
  if(++video>8)unsupported('at most eight Video tracks are supported.');
  if(tr.source_range||has(tr.effects)||!Array.isArray(tr.children))unsupported('only untrimmed Video tracks without effects are supported.');
  let cursor=0;
  for(const [n,item] of tr.children.entries()){
   where=`track ${i+1}${label(tr)}, item ${n+1}${label(item)}: `;
   const gap=tag(item,'Gap.1');
   if(!gap&&!tag(item,'Clip.1')&&!tag(item,'Clip.2'))unsupported(`it is a ${String(item?.OTIO_SCHEMA).slice(0,30)}. Only Clip.1, Clip.2 and Gap.1 items are supported; no transitions or nesting.`);
   if(has(item.effects)||!tag(item.source_range,'TimeRange.1'))unsupported('each item must specify a source range and have no effects.');
   const sourceStart=rt(item.source_range.start_time);
   const duration=rt(item.source_range.duration);
   if(duration<1||cursor+duration>1e7)unsupported('duration must be positive and the track must end by frame 10,000,000.');
   if(!gap){
    const tag_=item.metadata?.cut_ledger?.clip_id;
    const placed={name:item.name,start:cursor,length:duration,track:video};
    if(typeof tag_==='string')clips.push({id:tag_,...placed});
    else{
     if(tag_!==undefined)unsupported('metadata.cut_ledger.clip_id must be text.');
     if(typeof item.name!=='string'||!item.name)unsupported('a clip without metadata.cut_ledger.clip_id needs a name.');
     // Matched later by name and source file. The file is never opened.
     const media=item.media_references?.[item.active_media_reference_key??'DEFAULT_MEDIA']??item.media_reference;
     const source=typeof media?.target_url==='string'?media.target_url:'';
     clips.push({id:`untagged-${clips.length+1}`,...placed,auto:{name:item.name,source,sourceStart}});
    }
   }
   cursor+=duration;
  }
 }
 where='';
 if(!video)unsupported('there is no Video track to compare.');
 if(fps===undefined)unsupported('at least one item or a zero-frame global start time is required.');
 return validate({title:t.name||'Untitled',fps:String(fps),clips,...(skipped.length&&{skipped})});
}
