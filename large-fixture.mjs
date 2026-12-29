export function largeFixture(moved){
 return {title:moved?'500 clips after':'500 clips before',fps:'24',clips:Array.from({length:500},(_,i)=>({id:`shot-${i}`,name:`Shot ${i}`,track:i%8+1,start:i*12+(moved&&i===250?1:0),length:10}))};
}
