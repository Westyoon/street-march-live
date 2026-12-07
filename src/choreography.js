'use strict';
// The original arrangement is four 20-second verses. Extra time extends the middle.
function score(duration) {
  const rate=Math.max(1,80/duration);
  const length=duration*rate;
  return {rate,length,closeupEnd:5,response:25,march:44,child:length-5,empty:length-.12};
}
function clamp01(x) {return Math.max(0,Math.min(1,x));}
function interpolate(a,b,t) {return a+(b-a)*clamp01(t);}
function easeCamera(t,maxZoom) {
  const p=clamp01(t);
  return 1+(maxZoom-1)*p*p*(3-2*p);
}
// loopFrom is the number of one-shot entrance frames before the repeating motion.
function animationFrame(spec,ageMs,stepMs) {
  const step=Math.floor(Math.max(0,ageMs)/stepMs);
  const loopFrom=spec.loopFrom || 0;
  if(step<loopFrom)return step;
  return loopFrom+(step-loopFrom)%(spec.frames.length-loopFrom);
}
function planMarch(cast,extras,leader,cue,stage,motion) {
  const tracks=new Map();
  const speed=motion.walkSpeed;
  for(const a of cast)tracks.set(a,{slot:a.slot,enter:0,arrival:0});
  const child=extras.find(a=>a.spec.child);
  for(const place of stage.crowdPlaces) {
    const a=extras[place.person-1];
    const enter=cue.response+place.at;
    let from=[place.fromX,-2], arrival=enter;
    const entry=[];
    for(const to of place.via ? [place.via,place.to] : [place.to]){
      const start=arrival;
      arrival+=Math.hypot(to[0]-from[0],to[1]-from[1])/motion.entrySpeed;
      entry.push({from,to,start,end:arrival});
      from=to;
    }
    tracks.set(a,{slot:place.to,enter,entry,arrival,forward:place.forward ?? 0});
  }
  const bottom=stage.height+Math.max(...[...cast,...extras].map(a=>a.spec.height))+motion.walkLift+2;
  const firstEnd=cue.march+(bottom-leader.slot[1])/speed;
  function assign(a,lineX,gone,endY,hold=0) {
    const track=tracks.get(a),[x,y]=track.slot;
    const depart=gone-hold-(endY-y)/speed;
    Object.assign(track,{lineX,speed,hold,holdStart:cue.child,gone,depart,
      align:depart-Math.abs(lineX-x)/speed});
  }
  assign(leader,leader.slot[0],firstEnd,bottom);
  // Keep the left-to-right order as the crowd divides into equally sized files.
  const followers=[...cast,...extras].filter(a=>a!==leader && a!==child)
    .sort((a,b)=>tracks.get(a).slot[0]-tracks.get(b).slot[0]);
  const queues=stage.lanes.map((_,lane)=>followers.slice(
    Math.floor(lane*followers.length/stage.lanes.length),
    Math.floor((lane+1)*followers.length/stage.lanes.length)));
  const musicianHeight=Math.max(...cast.map(a=>a.spec.height));
  queues.forEach((queue,lane)=>{
    if(!queue.length)return;
    queue.sort((a,b)=>tracks.get(b).slot[1]-tracks.get(a).slot[1]);
    // Let the front marcher cover the approach from their waiting place after the cue.
    const [frontX,frontY]=tracks.get(queue[0]).slot;
    const firstArrival=cue.march+(Math.abs(frontX-stage.lanes[lane])+bottom-frontY)/speed;
    const stagger=lane*.6/Math.max(1,queues.length-1);
    const laneStart=Math.max(firstEnd+2.5+stagger,firstArrival);
    // Taller marchers need more headroom for the next person in their file.
    let weight=0;
    const offsets=queue.map((a,i)=>{
      if(i){
        const previous=queue[i-1].spec;
        weight+=(previous.crowd ? previous.height : musicianHeight)+6;
      }
      return weight;
    });
    queue.forEach((a,i)=>{
      const gone=interpolate(laneStart,cue.child-1+stagger,offsets[i]/Math.max(1,weight));
      assign(a,stage.lanes[lane],gone,bottom);
    });
  });
  const childBottom=stage.height+child.spec.height+motion.walkLift+2;
  assign(child,leader.slot[0],cue.empty,childBottom,2.5);
  return tracks;
}
function marchPose(track,t) {
  const [x,y]=track.slot;
  if(t<track.enter)return {x:track.entry?.[0].from[0] ?? x,y:-2,visible:false,walking:false};
  if(t<track.arrival) {
    const leg=track.entry.find(leg=>t<leg.end);
    const progress=(t-leg.start)/(leg.end-leg.start);
    return {x:interpolate(leg.from[0],leg.to[0],progress),
      y:interpolate(leg.from[1],leg.to[1],progress),visible:true,walking:true};
  }
  if(t<track.align)return {x,y,visible:true,walking:false};
  const mergeY=y+(track.forward ?? 0);
  const advance=(mergeY-y)/track.speed;
  if(t<track.align+advance)return {x,y:y+(t-track.align)*track.speed,visible:true,walking:true};
  if(t<track.depart+advance) {
    const progress=(t-track.align-advance)/(track.depart-track.align);
    return {x:interpolate(x,track.lineX,progress),y:mergeY,visible:true,walking:true};
  }
  const held=Math.max(0,Math.min(track.hold,t-track.holdStart));
  const travel=(t-track.depart-held)*track.speed;
  const singing=track.hold>0 && t>=track.holdStart && t<track.holdStart+track.hold;
  return {x:track.lineX,y:y+travel,visible:t<track.gone,walking:!singing};
}
