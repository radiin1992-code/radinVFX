const EPSILON=1e-9;
export function advanceTimelinePlayback(time,step,duration,mode='once',direction=1,maxSegments=128){
 const length=Math.max(.1,Number(duration)||10),start=Math.max(0,Math.min(length,Number(time)||0));
 let remaining=Math.max(0,Number(step)||0),cursor=start,travel=Number(direction)<0?-1:1;
 const segments=[],boundaries=[],steps=[];let completed=false,dropped=false;
 const limit=Math.max(1,Math.min(4096,Math.trunc(Number(maxSegments)||128)));
 if(mode==='loop'){
  travel=1;
  while(remaining>EPSILON&&segments.length<limit){
   const distance=length-cursor;
   if(distance<=EPSILON){cursor=0;boundaries.push(0);steps.push({type:'boundary',time:0});continue}
   const move=Math.min(remaining,distance),next=cursor+move;
   if(move>EPSILON){const segment={from:cursor,to:next,reverse:false};segments.push(segment);steps.push({type:'segment',...segment})}
   cursor=next;remaining-=move;
   if(distance-move<=EPSILON){cursor=0;boundaries.push(0);steps.push({type:'boundary',time:0})}
  }
  if(remaining>EPSILON){cursor=(cursor+remaining)%length;dropped=true}
 }else if(mode==='pingpong'){
  while(remaining>EPSILON&&segments.length<limit){
   const distance=travel>0?length-cursor:cursor;
   if(distance<=EPSILON){travel*=-1;continue}
   const move=Math.min(remaining,distance),next=cursor+travel*move;
   if(move>EPSILON){const segment={from:cursor,to:next,reverse:travel<0};segments.push(segment);steps.push({type:'segment',...segment})}
   cursor=next;remaining-=move;
   if(distance-move<=EPSILON)travel*=-1;
  }
  if(remaining>EPSILON){const phaseStart=travel>0?cursor:length*2-cursor,phase=((phaseStart+remaining)%(length*2)+length*2)%(length*2);cursor=phase<=length?phase:length*2-phase;travel=phase<length?1:-1;dropped=true}
 }else{
  travel=1;const next=Math.min(length,cursor+remaining);
  if(next>cursor){const segment={from:cursor,to:next,reverse:false};segments.push(segment);steps.push({type:'segment',...segment})}
  cursor=next;completed=cursor>=length-EPSILON;
 }
 return {time:cursor,direction:travel,segments,boundaries,steps,completed,dropped};
}
