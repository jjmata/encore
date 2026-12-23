(async()=>{
'use strict';
const $=id=>document.getElementById(id), canvas=$('arena'),stage=$('stage'),box=$('manual');
const C=EncoreCam,{sin,cos,hypot,max,min,PI}=Math,clamp=(a,l,h)=>max(l,min(h,a));
const viewButtons=Array.from($('views').children),lights=Array.from($('swatches').children);
const tactile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0||/OculusBrowser|Quest|Meta Horizon/i.test(navigator.userAgent||'');
const status=$('msg');let delay;
function tell(text){clearTimeout(delay);status.textContent=text;status.hidden=false;delay=setTimeout(()=>status.hidden=true,2100)}
function fatal(text){$('loading').hidden=false;$('loading').querySelector('span').textContent=text}
const gl=canvas.getContext('webgl2',{alpha:false,antialias:!/OculusBrowser|Quest/i.test(navigator.userAgent||''),depth:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
if(!gl){fatal('Encore needs WebGL 2. Open this file in a browser with hardware acceleration enabled.');return}
let images,scene;
try{
 images=await Promise.all(['audience.webp','botany.webp','crowd.webp','petals.webp','sunset.webp','fans.webp','dusk.webp','field.webp'].map(src=>new Promise((ok,no)=>{
   const img=new Image();img.onload=()=>ok(img);img.onerror=no;img.src=src;
 })));
 scene=createEncore(gl,images);
}catch(e){console.error(e);fatal('The stage could not load. Open the complete file in Quest Browser, Chrome or Safari.');return}
let cam,view=0,clock=1.25,look=0,colors=scene.moods[0].map(q=>q.slice()),playing=!matchMedia('(prefers-reduced-motion:reduce)').matches;
let walking=false,sound=false,clean=false,stick=null,stickX=0,stickY=0,step=0,amp=0,walkPhase=0;
let aspect=1,pixelRatio=1,quality=1,dirty=true,alive=true,session=null,space,last=0,work=0,samples=0;
const keys=new Set(),pointers=new Map();
let prevTap=0,prevPos=[0,0],vx=0,vz=0;
function stop(){
 pointers.clear();keys.clear();stick=null;stickX=stickY=vx=vz=0;
 $('joystick').firstElementChild.style.transform='';
}
// Entering the stage or VR starts a single mic. The mixer only adjusts it.
const mix=$('mix'),micButton=$('voice'),muteButton=$('micMute'),level=$('level'),echo=$('echo');
const echoDelay=$('echoDelay');
const tests=window.EncoreTests;
if(tests?.pa)echoDelay.value='6';
const xrMixer=createEncoreXRMixer(gl,[level,echo,echoDelay],setMix);
let mixStatus='Mic off';
const micState=$('micState'),range=$('micRange'),readout=$('micDistance');
let voice=null,waiting=null,muted=false,meter=0,lastText='',lastMeterAt=-1,blocked=false;
function setMicLamp(on,amount=0){
 scene.setMic?.(on,amount);
}
function voiceDisplay(){
 const on=!!voice,active=on&&!muted&&!blocked&&!voice.track.muted;
 mixStatus=on?(muted?'Muted':active?'Live':'Paused'):waiting?'Starting':'Mic off';
 micButton.setAttribute('aria-label',on?(active?'Live mic settings':'Muted mic settings'):'Stage microphone settings');
 micButton.setAttribute('data-state',on?(active?'live':'muted'):'off');
 $('micName').textContent=on?(active?'Live':'Muted'):'Mic';
 $('micMini').hidden=!on;
 $('mixLight').setAttribute('data-on',String(active));
 muteButton.hidden=!on;
 muteButton.textContent=muted?'Unmute':'Mute';
 muteButton.setAttribute('aria-label',muteButton.textContent+' microphone');
 muteButton.title=muteButton.textContent+' microphone (Shift+V)';
 if(on)micState.textContent=muted?'Mic muted.':active?'Mic live. Step back to fade out.':'Mic paused.';
 if(!active)$('miniFill').style.transform=$('meterFill').style.transform='scaleX(0)';
 if(!on){
  range.textContent='';readout.textContent='Off';lastText='';
 }
 setMicLamp(on?(active?1:-1):0);dirty=true;
 hall.vocal?.(active);
}
function setMix(){
 const volume=Number(level.value),depth=Number(echo.value),ms=Number(echoDelay.value);
 $('levelVal').textContent=volume+'%';$('echoVal').textContent=depth+'%';
 const timing=ms?ms+' ms':'0 ms · Direct';
 $('echoDelayVal').textContent=timing;
 echoDelay.setAttribute('aria-valuetext',timing);
 if(voice)voice.graph.set(volume,depth,ms);
}
function release(v){
 if(!v)return;
 if(v.stream)for(const t of v.stream.getTracks())t.stop();
 try{v.graph?.cut()}catch{}
 if(v.ac&&v.ac.state!=='closed')v.ac.close().catch(()=>{});
}
function micOff(message='Microphone off.'){
 const old=voice||waiting;
 voice=waiting=null;meter=0;muted=false;blocked=false;
 release(old);voiceDisplay();micState.textContent=message;
}
function setAudible(){
 if(!voice)return;
 const listen=!muted&&!blocked;
 for(const t of voice.stream.getAudioTracks())t.enabled=listen;
 voice.graph.audible(listen);meter=0;
}
function muteMic(){
 if(!voice&&!waiting)return;
 muted=!muted;setAudible();voiceDisplay();
}
function sampleVoice(now,eye,pitch,head,heading){
 if(!voice)return;
 const p=EncorePA.pickup(eye,cam.yaw,pitch,head,heading);
 voice.graph.track(p);
 if(now-lastMeterAt<34&&now>=lastMeterAt)return;
 lastMeterAt=now;
 const silent=muted||blocked||voice.track.muted;
 meter=silent?0:max(voice.graph.level(),meter*.81);
 const scaled='scaleX('+meter.toFixed(3)+')';
 $('meterFill').style.transform=scaled;$('miniFill').style.transform=scaled;
 const str=p.d<1?Math.round(p.d*100)+' cm':p.d.toFixed(1)+' m';
 if(str!==lastText){
  lastText=str;range.textContent=str;readout.textContent=str+' from mic';
 }
 setMicLamp(silent?-1:1,meter);
 if(!playing)dirty=true;
}
function micMessage(err){
 if(err.name==='NotAllowedError'||err.name==='SecurityError')return 'Mic access was blocked. Allow microphone access in the browser and headset settings. If local files are restricted, open this page over HTTPS.';
 if(err.name==='NotFoundError')return 'No microphone found. Connect or enable a microphone and try again.';
 if(err.name==='NotReadableError'||err.name==='AbortError')return 'The mic is busy. Close other apps using it and try again.';
 return 'Could not start live audio. Check your microphone and audio output, then try again.';
}
function closeMix(){
 if(mix.open)mix.close();
}
function openMix(){
 stop();if(box.open)box.close();
 if(!mix.open)mix.showModal();
}
// Unlock Web Audio on the click. Do not await anything before requestSession.
function prepareMic(forVR){
 if(voice||waiting)return;
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!navigator.mediaDevices?.getUserMedia||!Audio){
   micState.textContent='Microphone access is unavailable in this view. Try a full browser with mic permission or open this file over HTTPS.';
   return;
 }
 const task={forVR};
 try{
   task.ac=new Audio({latencyHint:'interactive'});
   task.resumed=task.ac.resume().then(()=>true,()=>false);
 }catch(e){
   release(task);micState.textContent=micMessage(e);return;
 }
 waiting=task;voiceDisplay();
 return task;
}
async function startMic(task){
 if(!task||waiting!==task)return;
 micState.textContent='Allow the microphone when your browser asks.';
 try{
   const capture=await navigator.mediaDevices.getUserMedia({
     video:false,audio:{channelCount:{ideal:1},echoCancellation:{ideal:true},autoGainControl:{ideal:false},
     noiseSuppression:{ideal:false},latency:{ideal:.01}}
   });
   if(waiting!==task){capture.getTracks().forEach(t=>t.stop());return}
   task.stream=capture;
   const track=capture.getAudioTracks()[0];
   if(!track||track.readyState==='ended')throw new Error('Capture ended');
   track.enabled=false;
   track.addEventListener('ended',()=>{
     if(voice===task||waiting===task){micOff('Microphone disconnected.');tell('Microphone disconnected')}
   });
   track.addEventListener('mute',()=>{
     if(voice!==task)return;
     if(xrAudio&&!muted&&!blocked)xrAudio.deviceMutes++;
     voiceDisplay();
   });
   track.addEventListener('unmute',()=>{if(voice===task)voiceDisplay()});
   if(!await task.resumed)throw new Error('Audio suspended');
   if(waiting!==task)return;
   task.track=track;
   task.graph=EncorePA.mixGraph(task.ac,capture);
   voice=task;waiting=null;meter=0;
   // A prompt may return after focus or tracking is lost. Only a focused,
   // tracked XR frame can open the PA, using the performer's current pose.
   blocked=!!session||!!document.hidden;
   if(blocked||muted)setAudible();
   else track.enabled=true;
   setMix();voiceDisplay();
   if(!session){
     sampleVoice(performance.now(),cam.eye,cam.pitch);
     if(!muted&&!blocked)tell('Mic live · Step back to fade out');
   }
   window.EncoreStats?.micEnabled();
 }catch(e){
   if(waiting===task||voice===task){
     micOff(micMessage(e));
     if(!session)tell('Mic unavailable · See Mic settings');
   }
 }
}
micButton.onclick=openMix;
$('mixClose').onclick=closeMix;
muteButton.onclick=muteMic;
level.oninput=echo.oninput=echoDelay.oninput=setMix;
window.addEventListener('pagehide',()=>{if(voice||waiting)micOff()});
document.addEventListener('visibilitychange',()=>{
 if(!session&&!busy)gateMic(!!document.hidden);
});
setMix();voiceDisplay();

const monitor=window.EncoreMonitor,camera=window.EncoreCamera;
let wall=null;
if(camera)camera.changed=()=>{
 dirty=true;
 if(!camera.live){wall?.dispose();wall=null}
};
// The monitor can sample the same texture even when the rear wall is out of view.
function paintWall(vp,eye){
 if(!camera?.live)return;
 try{
   if(!wall)wall=window.createEncoreWall(gl);
   if(!wall){camera.disconnect('The rear screen is unavailable on this device.');return}
   if(wall.render(vp,eye,camera.source,camera.onUpload,colors,venue,camera.rotation,desk.mirrorWall)===false)camera.failed();
 }catch(err){
   console.error(err);
   camera.disconnect('The rear screen could not start.');
 }
}
function paintDisplays(vp,eye){
 paintWall(vp,eye);
 desk.paint(gl,vp,eye,wall?.frame);
}
const nods=window.createEncoreRhythm(),jumps=window.createEncoreJump();
let lastNodBpm=0,jumpCount=0;
function resetCrowd(){
 nods.reset();scene.setRhythm(0,0);
 jumps.reset();scene.jumpCrowd.reset();
}
function followNods(now,pitch){
 if(!playing)return;
 const {beat,strength,bpm}=nods.update(now*.001,pitch);
 scene.setRhythm(beat,strength);
 if(session&&bpm)lastNodBpm=bpm;
}
if(monitor)monitor.invalidate=()=>{dirty=true};
const desk=EncoreDesk.makeDesk({
 $,freeze:stop,redraw:()=>{dirty=true},go:perform=>choose(1,perform),showMix:openMix,
 quiet:()=>{if(voice||waiting)micOff('Mic off while listening.');if(sound)toggleAudio()}
});
const venueButton=$('venue'),venueName=$('venueName');
let venue;
const query=new URLSearchParams(location.search);
let dusk=query.get('time')==='dusk'?1:0;
function setVenue(next){
 if(venue===next)return;
 C.setVenue(next);
 scene.setVenue(next,dusk);
 venue=next;
 if(venueName)venueName.textContent=venue==='sunset'?'Sunset':'Bloom';
 if(venueButton){
  venueButton.title=venue==='sunset'?'Switch to Bloom (T)':'Switch to Sunset (T)';
  venueButton.setAttribute('aria-label',venueButton.title);
 }
 dirty=true;
 if(!cam)return;
 // Keep the same audio graph, paired displays and headset reference space.
 // A runway can end over the crowd in the other venue. Only then re-seat
 // the singer at the mic, without turning them.
 if(!walking)choose(view);
 else if(!C.onStage(cam.eye[0],cam.eye[2])){
  const {yaw,pitch}=cam;
  choose(1);
  cam.yaw=yaw;cam.pitch=pitch;
 }
}
function toggleVenue(){setVenue(venue==='sunset'?'bloom':'sunset')}
function choose(n,perform=false){
 resetCrowd();stop();view=n;cam=C.startCamera(n,aspect);walking=n===1||n===2;
 // Pairing previews and camera resets can also call choose without a user gesture.
 if(perform&&walking&&!session&&!busy)startMic(prepareMic(false));
 desk.atMic(n===1);
 if(n===1&&monitor?.fit?.mount==='mic')cam=C.look(cam.eye,[0,1.39-C.mic.drop,C.mic.z],cam.fov);
 // Frame the wide monitor on desktop. Let the singer look down at it in VR.
 const wide=monitor?.fit&&monitor.fit===monitor.wideFit&&(monitor.owner===monitor.phone||(!session&&tests?.youtube));
 if(n===1&&(wide||(desk.mirrorWall&&!session))){
  const {x,y,z}=monitor.wideFit;
  cam=C.look(cam.eye,[x,y+.10,z],cam.fov);
 }
 if(venue==='bloom'&&!monitor?.active&&!desk.mirrorWall&&!desk.enabled&&n===1)cam=(voice||waiting)?C.look([.045,1.63,-9.665],[-.66,.32,2.6],74):C.look([.095,1.63,-10.11],[-1.48,.04,2],74);
 cam.baseFov=cam.fov;cam.y=cam.eye[1];
 if(!walking){
   cam.center??=n===0?[0,1.69,-3.4]:[0,0,-4.52];
   cam.radius=hypot(...cam.eye.map((k,i)=>k-cam.center[i]));
 }
 viewButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
 $('instruction').innerHTML=walking?'WASD to walk<br>Drag to look':'Drag to orbit<br>Scroll to zoom';
 $('joystick').hidden=!(walking&&tactile);
 dirty=true;amp=0;step=0
}
function cue(n){
 look=n;lights.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
 $('look').textContent=lights[n].title;dirty=true
}
function lightTick(dt){
 if(playing){
  clock+=dt;
  // Accumulate only active Sunset time. Keep the final light on stage changes.
  if(venue==='sunset'&&dusk<1){
   dusk=min(1,dusk+dt/180);
   scene.setDusk(dusk);
  }
 }
 const t=1-Math.exp(-4.6*dt);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const dif=scene.moods[look][i][j]-colors[i][j];
  if(Math.abs(dif)>.001){dirty=true;colors[i][j]+=dif*t}
 }
}
function rotate(dx,dy){
 if(walking){
  cam.yaw+=dx;cam.pitch=clamp(cam.pitch+dy,-1.38,1.32)
 }else{
  cam.yaw-=dx;
  if(view===0)cam.yaw=clamp(cam.yaw,-1.05,1.05);
  cam.pitch=clamp(cam.pitch+dy,view===0?-.528:-1.531,view===0?-.115:-1.18);
  const r=cam.radius;
  cam.eye=[cam.center[0]-sin(cam.yaw)*r*cos(cam.pitch),cam.center[1]-sin(cam.pitch)*r,cam.center[2]+cos(cam.yaw)*r*cos(cam.pitch)];
  if(view===0)cam.eye[1]=min(18.7,cam.eye[1]);
 }
 dirty=true
}
function zoom(f){cam.fov=clamp(cam.fov*f,max(22,cam.baseFov*.44),min(129,cam.baseFov*1.39));dirty=true}
function move(dt,x,z,yaw=cam.yaw,vr=false){
 const gap=voice?hypot(cam.eye[0],cam.eye[2]-C.mic.center[2]):4;
 const fine=voice&&gap<1.1 ? .42+.58*clamp((gap-.4)/.7,0,1) : 1;
 const speed=fine*(vr?1.6:keys.has('ShiftLeft')||keys.has('ShiftRight')?4.25:2.28)/max(1,hypot(x,z));
 const fade=1-Math.exp(-dt*13);
 vx+=((x*cos(yaw)+z*sin(yaw))*speed-vx)*fade;
 vz+=((x*sin(yaw)-z*cos(yaw))*speed-vz)*fade;
 const wasX=cam.eye[0],wasZ=cam.eye[2];
 if(hypot(vx,vz)>.002)C.step(cam.eye,vx*dt,vz*dt);
 const travel=hypot(cam.eye[0]-wasX,cam.eye[2]-wasZ);
 step+=travel;walkPhase+=travel*4.3;
 if(step>.94){step%=.94;hall.step()}
 amp+=(min(travel*17,1)-amp)*fade;
 if(!vr)cam.eye[1]=cam.y+(playing?.025*amp*sin(walkPhase*2):0);
 if(travel>.00001||amp>.0001)dirty=true;
}
function layout(reset=true){
 aspect=innerWidth/innerHeight;
 pixelRatio=min(devicePixelRatio||1,1.65,Math.sqrt(2420000/(innerWidth*innerHeight)))*quality;
 canvas.width=Math.round(innerWidth*pixelRatio);canvas.height=Math.round(innerHeight*pixelRatio);
 if(!walking&&reset)choose(view);
 dirty=true;
}
let pageFrame=0;
function update(now){
 if(session)return;
 pageFrame=requestAnimationFrame(update);
 if(monitor?.live&&!document.hidden)monitor.tick?.();
 if(camera?.live&&!document.hidden)camera.tick();
 if(!alive||document.hidden||box.open||desk.shown||tests?.shown){last=now;return}
 const dt=clamp((now-last)*.001,.0001,.083);last=now;
 const held=code=>Number(keys.has(code));
 const dx=held('ArrowRight')-held('ArrowLeft'),dy=held('ArrowUp')-held('ArrowDown');
 if(dx||dy)rotate(dx*dt*1.51,dy*dt*1.23);
 if(walking)move(dt,held('KeyD')-held('KeyA')+stickX,held('KeyW')-held('KeyS')-stickY);
 if(voice)sampleVoice(now,cam.eye,cam.pitch);
 lightTick(dt);
 if(walking)followNods(now,cam.pitch);
 if(!dirty&&!playing&&!monitor?.live&&!camera?.live)return;
 const vp=C.multiply(C.projection(cam.fov,aspect),C.view(cam.eye,cam.yaw,cam.pitch));
 gl.viewport(0,0,canvas.width,canvas.height);
 scene.render(vp,cam.eye,clock,colors);paintDisplays(vp,cam.eye);
 dirty=false;
 if(playing&&samples++>8)work+=dt;
 if(samples>=90){
  if(work/81>.034&&quality>.65){quality*=.85;layout(false)}
  samples=work=0;
 }
}
function distance(){
 const [a,b]=[...pointers.values()];return a&&b?hypot(a.x-b.x,a.y-b.y):0;
}
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:0,born:performance.now()});
 if(pointers.size>1)for(const p of pointers.values())p.moved=99;
});
canvas.addEventListener('pointermove',e=>{
 const p=pointers.get(e.pointerId);if(!p)return;
 const d=distance(),dx=e.clientX-p.x,dy=e.clientY-p.y;
 p.x=e.clientX;p.y=e.clientY;p.moved+=Math.abs(dx)+Math.abs(dy);
 if(d>10&&distance()>10)zoom(d/distance());
 else{
   const factor=clamp(cam.fov/innerHeight*.019,.0012,.009);
   rotate(dx*factor,-dy*factor);
 }
});
canvas.addEventListener('pointerup',e=>{
 const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);
 if(!p||p.moved>7||performance.now()-p.born>380)return;
 const now=performance.now();
 if(now-prevTap<370&&hypot(prevPos[0]-p.x,prevPos[1]-p.y)<44){toggleHUD();prevTap=0}
 else{prevTap=now;prevPos=[p.x,p.y]}
});
canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-150,150)*.0014))},{passive:false});
const joystick=$('joystick');
function track(e){
 if(e.pointerId!==stick)return;
 const r=joystick.getBoundingClientRect(),mx=e.clientX-r.x-r.width/2,my=e.clientY-r.y-r.height/2;
 const h=r.width*.34,d=max(h,hypot(mx,my));
 stickX=mx/d;stickY=my/d;
 joystick.firstElementChild.style.transform='translate('+stickX*h+'px,'+stickY*h+'px)'
}
joystick.onpointerdown=e=>{stick=e.pointerId;joystick.setPointerCapture(stick);track(e)};
joystick.onpointermove=track;
joystick.onpointercancel=joystick.onpointerup=joystick.onlostpointercapture=e=>{
 if(stick===e.pointerId){stick=null;stickX=stickY=0;joystick.firstElementChild.style.transform=''}
};
function icon(id,ref,label){
 const b=$(id);b.querySelector('use').setAttribute('href','#'+ref);
 b.setAttribute('aria-label',label);b.title=label;
}
function toggleAudio(){
 const before=sound;sound=hall.set(!sound);
 if(!before&&!sound)tell('Audience audio is unavailable in this browser.');
 icon('audio',sound?'soundOn':'soundOff',sound?'Mute audience (M)':'Enable audience sound (M)');
 $('audio').setAttribute('aria-pressed',String(sound));
}
function toggleHUD(){
 clean=!clean;stage.classList.toggle('clean',clean);
 for(const h of document.querySelectorAll('.hud'))h.inert=clean;
 if(clean)tell('Double-tap or press H to show controls');
 else status.hidden=true;
}
function pause(){
 playing=!playing;dirty=true;resetCrowd();
 $('freeze').textContent=playing?'Pause lights':'Resume lights';
 if(!box.open)tell(playing?'Lights moving':'Lights paused');
}
function toggleHelp(){stop();if(box.open)box.close();else box.showModal()}
async function full(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await stage.requestFullscreen()}
 catch{tell('Fullscreen is unavailable in this browser.')}
}
if(!document.fullscreenEnabled)$('full').hidden=true;
document.addEventListener('fullscreenchange',()=>icon('full',document.fullscreenElement?'contract':'expand',document.fullscreenElement?'Exit fullscreen (F)':'Enter fullscreen (F)'));
$('audio').onclick=toggleAudio;$('help').onclick=toggleHelp;$('close').onclick=toggleHelp;
$('freeze').textContent=playing?'Pause lights':'Resume lights';$('freeze').onclick=pause;
$('hide').onclick=()=>{toggleHelp();if(!clean)toggleHUD()};
$('full').onclick=full;
if(venueButton)venueButton.onclick=toggleVenue;
viewButtons.forEach((b,n)=>b.onclick=()=>choose(n,true));
lights.forEach((b,i)=>b.onclick=()=>cue(i));
window.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||session||desk.shown||tests?.shown)return;
 if(!mix.open&&!box.open&&!e.repeat){
  if(e.code==='KeyB'){e.preventDefault();desk.open();return}
  if(e.code==='KeyT'){e.preventDefault();toggleVenue();return}
  if(desk.enabled&&(e.code==='BracketLeft'||e.code==='BracketRight')){
   e.preventDefault();desk.step(e.code==='BracketRight'?1:-1);return;
  }
 }
 if(e.code==='KeyV'&&!e.repeat){
  e.preventDefault();
  if(e.shiftKey)muteMic();
  else if(mix.open)closeMix();else openMix();
  return;
 }
 if(mix.open)return;
 if(box.open){if(e.key==='?')toggleHelp();return}
 const k=e.code;
 if(k==='Space'||k.startsWith('Arrow'))e.preventDefault();
 if(e.repeat)return;
 if(k==='KeyW'||k==='KeyA'||k==='KeyS'||k==='KeyD'){
   if(!walking)choose(1,true)
 }
 keys.add(k);
 if(k==='Space')pause();
 if(k==='KeyG'){C.mic.cycleHeight();dirty=true}
 if(k==='KeyJ'&&playing&&walking)scene.jumpCrowd.cue(clock,cam.eye[0],cam.eye[2]);
 if(k==='KeyM')toggleAudio();if(k==='KeyH'||k==='Escape'&&clean)toggleHUD();
 if(k==='KeyF')full();if(k==='KeyL')cue((look+1)%4);
 if(/^Digit[1-4]$/.test(k))choose(Number(k.at(-1))-1,true);
 if(e.key==='?')toggleHelp()
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',stop);
$('labBtn').addEventListener('click',stop);
document.addEventListener('visibilitychange',()=>{stop();dirty=true;last=performance.now();if(sound)hall.set(!document.hidden||!!session)});
window.addEventListener('resize',()=>{if(!session)layout()});
canvas.onwebglcontextlost=e=>{e.preventDefault();wall=null;if(voice||waiting)micOff();alive=false;fatal('Restoring stage lighting…')};
canvas.onwebglcontextrestored=()=>{scene=createEncore(gl,images);scene.setVenue(venue,dusk);desk.restore();xrMixer.restore();alive=dirty=true;$('loading').hidden=true};
setVenue(query.get('stage')==='sunset'?'sunset':'bloom');
layout();choose(venue==='sunset'||monitor?.active||tests?.phone?1:0);$('loading').hidden=true;
pageFrame=requestAnimationFrame(update);
// Let the stage appear first. A visitor who already started playing or
// opened a control should never have a delayed dialog take over.
if(tests?.choice==='youtube'||(monitor?.phone&&(tests?.dev||tests?.phone))){
 const intro=new AbortController();
 const cancel=()=>{clearTimeout(timer);intro.abort()};
 const timer=setTimeout(()=>{
  cancel();
  if(!alive||document.hidden||busy||session||voice||waiting||monitor.active)return;
  if(!desk.shown&&!box.open&&!mix.open&&!tests.shown)desk.open();
 },tests.dev?3000:0);
 for(const event of ['pointerdown','keydown','click','pagehide']){
  window.addEventListener(event,cancel,{capture:true,signal:intro.signal});
 }
}
// Keep the two eye buffers separate even for wide light sprites. The stage origin
// follows the tracked centre so a snap turn never moves the listener sideways.
const vr=$('vr'),info=$('xrDetails'),entry=$('xrLabel'),report=$('xrReport');

let busy=false,rightHeld=false,heading=0,previous=null,lift=0,useFloor=true;
let anchor=true,xrCount=0,xrFirst=0,xrLast=0,seenEyes=0,seenPads=0,issue='';
let xrMicSeen=false;
// Local diagnostics count state transitions, never samples or sound levels.
let xrAudio=null;
function gateMic(suspend){
 if(!voice||blocked===suspend)return;
 if(xrAudio&&xrCount&&suspend&&!muted)xrAudio.pauses++;
 blocked=suspend;setAudible();voiceDisplay();
}
function lostPose(s){
 xrMixer.reset();
 if(s.visibilityState!=='visible'||xrAudio.inGap)return;
 xrAudio.inGap=true;xrAudio.gaps++;gateMic(true);
}
function visibilityXR(s){
 if(s!==session||xrAudio.state===s.visibilityState)return;
 xrAudio.state=s.visibilityState;xrAudio.inGap=false;
 monitor?.xrState?.(s.visibilityState);
 camera?.xrState(s.visibilityState);
 xrAudio.grips=new WeakMap();
 if(s.visibilityState==='visible-blurred')xrAudio.blurs++;
 if(s.visibilityState==='hidden')resetCrowd();
 if(s.visibilityState!=='visible'){xrMixer.reset();gateMic(true)}
 // Only a visible frame with valid tracking may reopen the gate. Manual mute wins.
 last=0;previous=null;vx=vz=0;rightHeld=false;
}
// WebXR squeeze events and xr-standard button 1 can describe the same grip.
// Latch each input until release. A held grip at entry or refocus is ignored.
function grip(s,source,event){
 if(session!==s||s.visibilityState!=='visible'||source.hand)return;
 if(source.handedness!=='left'&&source.handedness!=='right')return;
 const pad=source.gamepad;
 const button=pad?.mapping==='xr-standard'&&pad.buttons?.[1];
 const grips=xrAudio.grips,prior=grips.get(source);
 const down=button&&(button.pressed||button.value>=.75);
 if(event==='end'){
  grips.set(source,down?'down':'ready');return;
 }
 if(event==='start'){
  if(prior&&prior!=='ready')return;
  grips.set(source,down?'down':'event');
 }else{
  if(!button)return;
  if(!down){
   // Some browsers deliver the event a frame before the gamepad state.
   // Two neutral samples also recover if squeezeend was dropped.
   if((button.value??0)<=.3)grips.set(source,prior==='event'?'releasing':'ready');
   return;
  }
  grips.set(source,'down');
  if(prior!=='ready')return;
 }
 if(source.handedness==='left')C.mic.cycleHeight();
 else if(voice||waiting){muteMic();xrAudio.toggles++}
}
let canEnter=false;
function showState(label,description,ok=false){
 canEnter=ok;
 vr.hidden=false;
 vr.disabled=false;
 entry.textContent=label;
 vr.title=ok?'Enter VR with microphone':'View VR compatibility';
 vr.setAttribute('aria-label',vr.title);
 info.textContent=description;
}
function flat(reason){
 showState('VR info',reason+' You can still explore in 3D here. Select On stage or Runway, then use the thumbstick on the page to walk.');
}
async function checkVR(){
 if(!window.isSecureContext&&!navigator.xr)return flat('This page did not open in a secure browser context. For immersive VR, use the same file on HTTPS in Quest Browser.');
 if(!navigator.xr||typeof XRWebGLLayer==='undefined')return flat('This browser view does not expose WebXR. Try opening the page directly in Quest Browser.');
 try{
  if(!await navigator.xr.isSessionSupported('immersive-vr'))return flat('This browser view does not offer immersive VR. Check WebXR permissions in the headset.');
  showState('Enter VR + mic','VR starts the mic automatically. Allow access if asked. Choose Runway first to start there, or enter at the mic.',true);
 }catch(e){flat('The browser blocked the VR check. Check site permissions or try HTTPS.')}
}
function resetTracking(){xrMixer.reset();resetCrowd();rightHeld=false;previous=null;last=0;vx=vz=0;anchor=true}
function endVR(s){
 if(session!==s)return;
 const details=$('focusReport');
 if(details&&xrCount){
  const {toggles,blurs,gaps,pauses,deviceMutes}=xrAudio;
  details.textContent='Right grip toggles '+toggles+' · Focus losses '+blurs+
   ' · Tracking gaps '+gaps+' · Encore mic pauses '+pauses+' · Device mutes '+deviceMutes;
  details.hidden=false;
 }
 xrAudio=null;
 if(voice||waiting)micOff('Mic off after leaving VR.');
 monitor?.stop?.();camera?.stop();session=null;space=null;resetTracking();stop();
 gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 last=performance.now();layout(false);samples=work=0;
 if(xrCount){
  const fps=xrCount>1&&xrLast>xrFirst?' · '+Math.round((xrCount-1)*1000/(xrLast-xrFirst))+' frames/s':'';
  report.textContent='Last session · '+(seenEyes===2?'stereo':seenEyes+' view')+fps+' · '+seenPads+' controller'+(seenPads===1?'':'s')+' · '+(useFloor?'floor tracked':'estimated height');
  report.textContent+=lastNodBpm?' · Last nod tempo '+lastNodBpm+' BPM':' · No steady nods detected';
  report.textContent+=' · Jumps detected '+jumpCount;
  report.hidden=false;
 }
 if(issue){info.textContent=issue;tell(issue)}
 else if(xrCount)tell(report.textContent);
 vr.disabled=false;busy=false;
 cancelAnimationFrame(pageFrame);pageFrame=requestAnimationFrame(update);
}
vr.onclick=async()=>{
 if(busy||session)return;
 if(!canEnter){toggleHelp();return}
 busy=true;vr.disabled=true;issue='';
 prepareMic(true);
 let s;
 try{
  s=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor']});
  session=s;cancelAnimationFrame(pageFrame);
  xrFirst=xrLast=xrCount=seenEyes=seenPads=0;
  xrMicSeen=false;lastNodBpm=jumpCount=0;
  xrAudio={state:null,inGap:false,toggles:0,
    blurs:0,gaps:0,pauses:0,deviceMutes:0};
  s.addEventListener('end',()=>endVR(s));
  s.addEventListener('visibilitychange',()=>visibilityXR(s));
  visibilityXR(s);
  gateMic(true); // Wait for the first tracked view before monitoring a desktop stream in VR.
  stop();
  // Don't anchor VR to the desktop monitor close-up or move a singer off the runway.
  if(!walking||monitor?.active||(view===1&&desk.mirrorWall))choose(1);
  resetTracking();
  if(!gl.getContextAttributes()?.xrCompatible&&gl.makeXRCompatible)await gl.makeXRCompatible();
  if(session!==s)return;
  let room;
  try{room=await s.requestReferenceSpace('local-floor');useFloor=true}
  catch{room=await s.requestReferenceSpace('local');useFloor=false}
  if(session!==s)return;
  space=room;lift=0;
  space.addEventListener('reset',()=>{
   if(session===s)resetTracking();
  });
  s.addEventListener('squeezestart',e=>grip(s,e.inputSource,'start'));
  s.addEventListener('squeezeend',e=>grip(s,e.inputSource,'end'));
  s.addEventListener('selectstart',e=>{
   if(session!==s||s.visibilityState!=='visible')return;
   if(e.inputSource.handedness==='left'){choose(view===1?2:1);resetTracking()}
   else cue((look+1)%scene.moods.length);
  });
  const layer=new XRWebGLLayer(s,gl,{antialias:false,alpha:false,depth:true,stencil:false,framebufferScaleFactor:.72});
  try{if('fixedFoveation' in layer)layer.fixedFoveation=.5}catch{}
  s.updateRenderState({baseLayer:layer,depthNear:.05,depthFar:115});
  last=0;s.requestAnimationFrame(xrFrame);
 }catch(e){
  if(waiting?.forVR)micOff();
  const denied=e.name==='NotAllowedError'||e.name==='SecurityError';
  issue=denied?'VR permission was declined. Allow VR for this page, then try Enter VR again.':
   'Could not start VR ('+(e.name||'startup error')+'). Try opening the file in Quest Browser over HTTPS.';
  if(s&&session===s){try{await s.end()}catch{}endVR(s)}
  else{busy=false;gateMic(!!document.hidden);vr.disabled=false;info.textContent=issue;tell(issue)}
 }
};
function xrFrame(now,frame){
 const s=frame.session;if(s!==session)return;
 try{
  visibilityXR(s);
  if(alive&&s.visibilityState!=='hidden'){
   monitor?.tick?.();
   if(camera?.live)camera.tick();
   paintXR(now,frame);
  }
  if(session===s)s.requestAnimationFrame(xrFrame);
 }catch(e){
  issue='VR paused because the headset could not render the stage ('+(e.name||'render error')+'). You can retry with Enter VR.';
  console.error(e);s.end().catch(()=>endVR(s));
 }
}
function paintXR(now,frame){
 const s=frame.session,layer=s.renderState.baseLayer;
 const pose=frame.getViewerPose(space);
 if(!pose||!layer){
  followNods(now,null);jumps.reset();
  lostPose(s);previous=null;last=0;vx=vz=0;return;
 }
 xrAudio.inGap=false;
 const visible=s.visibilityState==='visible';
 const dt=last?clamp((now-last)*.001,0,.048):0;last=now;
 lightTick(dt);
 const h=pose.transform.matrix,px=h[12],py=h[13],pz=h[14];
 // Read pitch and physical height once per stereo frame, independently of mic state.
 followNods(now,Math.asin(clamp(-h[9],-1,1)));
 if(playing&&jumps.update(now*.001,pose.emulatedPosition?null:py)){
  jumpCount++;scene.jumpCrowd.cue(clock,cam.eye[0],cam.eye[2]);
 }
 const localYaw=Math.atan2(-h[8],h[10]);
 if(anchor){
   heading=cam.yaw-localYaw;anchor=false;
   lift=useFloor?0:1.63-py;
 }
 if(previous){
   const x=px-previous[0],z=pz-previous[1];
   if(hypot(x,z)<.6)C.step(cam.eye,x*cos(heading)-z*sin(heading),x*sin(heading)+z*cos(heading));
 }
 previous=visible?[px,pz]:null;
 let dx=0,dy=0,pads=0,right=null,rx=0,ry=0;
 if(visible)for(const c of s.inputSources){
  grip(s,c);
  const a=c.gamepad?.axes;if(!a||a.length<2)continue;
  const j=a.length>=4?2:0;pads++;
  if(c.handedness==='right'){right=c;rx=a[j];ry=a[j+1]}
  else{dx=a[j];dy=-a[j+1]}
 }
 // One action per deflection, even if it sweeps from one axis to the other.
 // The mic mixer keeps ownership until the stick is released and centered.
 const deflection=max(Math.abs(rx),Math.abs(ry));
 if(deflection<.28)rightHeld=false;
 if(visible&&!xrMixer.input(right,rx,ry,now,h)&&!rightHeld&&deflection>.72){
  rightHeld=true;
  if(Math.abs(rx)>=Math.abs(ry)){heading+=Math.sign(rx)*PI/6;vx=vz=0}
  else if(desk.manualLyrics)desk.step(Math.sign(ry));
  else setVenue(ry<0?'sunset':'bloom');
 }
 cam.yaw=heading+localYaw;
 if(visible)move(dt,Math.abs(dx)>.15?dx:0,Math.abs(dy)>.15?dy:0,cam.yaw,true);
 if(voice&&visible){
  gateMic(false);
  sampleVoice(now,[cam.eye[0],py+lift,cam.eye[2]],0,h,heading);
 }
 const cs=cos(heading),sn=sin(heading);
 const origin=[cam.eye[0]-px*cs+pz*sn,lift,cam.eye[2]-px*sn-pz*cs];
 const base=C.view(origin,heading,0);
 gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
 gl.enable(gl.SCISSOR_TEST);
 let drewView=false;
 try{
  for(const v of pose.views){
   const port=layer.getViewport(v),p=v.transform.position;
   if(!port)continue;
   gl.viewport(port.x,port.y,port.width,port.height);
   gl.scissor(port.x,port.y,port.width,port.height);
   const vp=C.multiply(v.projectionMatrix,C.multiply(v.transform.inverse.matrix,base));
   const eye=[origin[0]+p.x*cs-p.z*sn,lift+p.y,origin[2]+p.x*sn+p.z*cs];
   scene.render(vp,eye,clock,colors,port.height,true,true);
   paintDisplays(vp,eye);
   xrMixer.paint(v,mixStatus);
   drewView=true;
  }
 }finally{gl.disable(gl.SCISSOR_TEST)}
 if(drewView&&s.visibilityState==='visible'){
  if(!xrCount){
   xrFirst=now;
   // Request once, only after a successful VR launch. Keep rendering while
   // the browser prompts and leave the stage usable if permission is denied.
   if(waiting?.forVR)startMic(waiting);
   window.EncoreStats?.vrEntered();
  }
  if(!xrMicSeen&&voice&&!muted&&!blocked&&voice.track.enabled&&
     !voice.track.muted&&voice.track.readyState==='live'){
   xrMicSeen=true;window.EncoreStats?.vrWithMic();
  }
  xrCount++;xrLast=now;
  seenEyes=max(seenEyes,pose.views.length);seenPads=max(seenPads,pads);
 }
}
await checkVR();
})();
