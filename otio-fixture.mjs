const wrap=(OTIO_SCHEMA,fields)=>({OTIO_SCHEMA,...fields});
const time=(value,rate=24)=>wrap('RationalTime.1',{value,rate});
const range=(duration,source=0)=>wrap('TimeRange.1',{start_time:time(source),duration:time(duration)});
const clip=(name,id,length)=>wrap('Clip.2',{name,metadata:{cut_ledger:{clip_id:id}},source_range:range(length,100),effects:[]});
const gap=length=>wrap('Gap.1',{source_range:range(length),effects:[]});
const track=(...children)=>wrap('Track.1',{kind:'Video',children,effects:[]});
function timeline(name,...tracks){return wrap('Timeline.1',{name,global_start_time:time(0),tracks:wrap('Stack.1',{children:tracks,effects:[]})});}
export const otioBefore=timeline('Signal · OTIO A',track(clip('Station','station',42),gap(6),clip('Bridge','bridge',20)),track(gap(12),clip('Title','title',24)));
export const otioAfter=timeline('Signal · OTIO B',track(gap(3),clip('Station','station',39),clip('Bridge','bridge',20)),track(gap(12),clip('Title','title',24)));
