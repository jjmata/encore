// One beat per nod. Only pitch (radians, positive up) and elapsed seconds are used.
window.createEncoreRhythm=function(){
 'use strict';
 const state={beat:0,strength:0,bpm:0};
 let last,pitch,high,low,trough,previous,interval,period,locked,correction;
 function forgetPitch(){
  pitch=low=null;previous=-Infinity;interval=0;
 }
 function reset(){
  forgetPitch();
  last=null;period=.5;locked=-Infinity;correction=0;
  state.beat=state.strength=state.bpm=0;
 }
 function nod(now){
  // Wait for three downward turns with two similar intervals. Allow for
  // irregular frame delivery at either edge of the 50–180 BPM range.
  const gap=trough-previous;
  previous=trough;
  if(gap<.29||gap>1.32){interval=0;return}
  const mean=(gap+interval)/2,consistent=Math.abs(gap-interval)<.2*mean;
  interval=gap;
  if(!consistent)return;
  period=Math.max(1/3,Math.min(1.2,state.bpm?period*.6+mean*.4:mean));
  locked=trough;
  // Align the downbeat to the low point, allowing for the pitch filter.
  // While moving, ease phase errors away instead of snapping the crowd.
  const phase=(now-trough+.02)/period;
  if(!state.bpm)state.beat=Math.ceil(state.beat)+phase;
  const error=phase-state.beat;
  correction=error-Math.round(error);
  state.bpm=Math.round(60/period);
 }
 function update(now,angle){
  const dt=last===null?0:Math.max(0,now-last);
  last=now;
  const shift=correction*(1-Math.exp(-1.5*dt/period));
  state.beat+=dt/period+shift;
  correction-=shift;
  if(dt>.2||!Number.isFinite(angle))forgetPitch();
  if(Number.isFinite(angle)){
   if(pitch===null)pitch=high=angle;
   pitch+=(angle-pitch)*(1-Math.exp(-dt/.026));
   // Require a downward sweep of about 2.5 degrees and a clear reversal.
   if(low===null){
    high=Math.max(high,pitch);
    if(high-pitch>.044){low=pitch;trough=now}
   }else if(pitch<low){
    low=pitch;trough=now;
   }else if(pitch-low>.022){
    nod(now);
    high=pitch;low=null;
   }
  }
  // Coast for two beats, then let the sections settle over the next three.
  const age=(now-locked)/period;
  state.strength=Math.min(1,state.strength+dt/.4,Math.max(0,(5-age)/3));
  if(age>=5)state.bpm=0;
  return state;
 }
 reset();
 return {update,reset};
};
