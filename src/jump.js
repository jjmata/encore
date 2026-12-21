// Detect a short hop from physical headset height in metres, before locomotion.
window.createEncoreJump=function(){
 'use strict';
 let last,y,standing,speed,ready,cooldown,start,takeoff,peak,top;
 function reset(){last=start=null}
 function update(now,height){
  if(!Number.isFinite(height)){reset();return false}
  const dt=now-last;
  if(last!==null&&dt===0)return false;
  // Learn a fresh resting height after tracking gaps or recentering.
  if(last===null||dt<0||dt>.12||Math.abs(height-y)>.008+3.4*dt){
   last=now;y=standing=height;speed=0;ready=now+.45;cooldown=now;start=null;
   return false;
  }
  speed+=((height-y)/dt-speed)*(1-Math.exp(-dt/.024));
  last=now;y=height;
  // Keep the landing and its rebound out of the resting height estimate.
  if(now<cooldown)return false;
  if(start===null){
   // Follow the upper end of walking motion. A dip before a hop should
   // barely lower the reference, even when the knees bend quite deeply.
   if(now<ready||speed<.75||y<standing){
    standing=y>=standing?y:standing+(y-standing)*(1-Math.exp(-dt/2));
    return false;
   }
   start=top=now;takeoff=peak=y;
  }
  if(y>peak){peak=y;top=now}
  const rise=peak-standing,age=now-start;
  // Require a fast return towards the starting height. A rise or a
  // sustained change of posture alone should never fire the response.
  if(age>.55||now-top>.30||rise>.5){
   standing=peak;start=null;
  }else if(speed<-.65&&y<standing+.05){
   start=null;
   if(peak-takeoff>.025&&now-top>.05&&rise>=.095){
    cooldown=now+Math.max(.12,.42-age);
    return true;
   }
   standing=peak;
  }
  return false;
 }
 reset();
 return {update,reset};
};

// Twelve wedges each in the pit and stands. Each has four groups with their
// own timing. Send just their vertical displacements to the GPU for both eyes.
window.createEncoreJumpCrowd=function(random){
 'use strict';
 random??=Math.random;
 const offsets=new Float32Array(24*4);
 const groups=Array.from(offsets,(_,i)=>{
  const a=(Math.floor(i/4)%12+.5)*Math.PI/6-Math.PI;
  const pit=i<48,r=pit?6:28;
  return {x:r*Math.sin(a),z:-r*Math.cos(a),pit,
   eagerness:(pit ? .94 : .53)*(.55+.45*random()),recovery:3+random()*5};
 });
 let lastCue,pressure,until;
 function reset(){
  lastCue=until=-Infinity;pressure=0;offsets.fill(0);
  for(const g of groups){g.end=-Infinity;g.fatigue=0}
 }
 function cue(time,x,z){
  const gap=time-lastCue;
  if(gap<.36)return;
  // Interest wanes across the room. Only those who jump get tired.
  pressure*=Math.exp(-gap/4);
  for(const g of groups){
   g.fatigue*=Math.exp(-gap/g.recovery);
   if(time<g.end||random()>g.eagerness*(1-g.fatigue)/(1+.48*pressure))continue;
   const distance=Math.hypot(g.x-x,g.z-z);
   g.start=time+.05+.011*distance+.21*random();
   g.height=(g.pit ? .16 : .09)*(1+random())*(1-.45*g.fatigue);
   g.flight=Math.sqrt(8*g.height/9.81);
   // A few enthusiastic groups carry on for another hop on their own.
   g.again=random()<.16*(1-g.fatigue)/(1+pressure);
   g.end=g.start+(.3+g.flight)*(g.again?2:1);
   g.fatigue=Math.min(1,g.fatigue+(g.again ? .85 : .58));
   until=Math.max(until,g.end);
  }
  lastCue=time;pressure++;
 }
 function sample(time){
  if(until===-Infinity)return offsets;
  if(time>=until){until=-Infinity;offsets.fill(0);return offsets}
  for(let i=0;i<groups.length;i++){
   const g=groups[i];
   let t=time-g.start;
   if(time>=g.end||t<0){offsets[i]=0;continue}
   const duration=.3+g.flight;
   if(g.again&&t>=duration)t-=duration;
   // Knees flex before takeoff and absorb the landing. The whole body
   // travels on a ballistic arc for the intervening flight.
   t-=.12;
   if(t<0)offsets[i]=-.065*Math.sin(Math.PI*(-t)/.12);
   else if(t<g.flight)offsets[i]=4.905*t*(g.flight-t);
   else offsets[i]=-.085*Math.sin(Math.PI*(t-g.flight)/.18);
  }
  return offsets;
 }
 reset();
 return {cue,sample,reset};
};
