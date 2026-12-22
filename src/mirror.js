// One already-authorized video track. No new picker, audio, recording or network.
// The XR render loop can outlive the browser's 2D video presentation loop.
window.createMirrorFeed = function(config) {
  'use strict';
  const {monitor,track,video,finish,report,phone}=config;
  const retryPreview = phone || config.retryPreview;
  const now = () => performance.now();
  const waiting = {videoWidth:0,videoHeight:0,readyState:0};
  const stats = () => ({ms:0, mutedMs:0, direct:0, grabs:0, uploads:0, ticks:0, pausedMs:0});
  const focus=stats(), panel=stats();
  let state='', bucket=null, since=0, events=0, hidden=0, hiddenAt=0, hiddenTimer;
  let closed=false, silent=!!track.muted, frame=null, reader=null, grabber=null;
  let lastFrame=0, lastPlay=-Infinity, lastGrab=-Infinity, grabbing=false, failures=0;
  let videoBad=false, playing=false, epoch=0;
  let retryAt=0, retryDelay=250, uploadErrors=0, previewErrors=0, rejectedFrames=0;
  const methods=new Set();
  const sourceKind=track.getSettings?.().displaySurface;
  function count(t){
    if(bucket){
      const span=Math.max(0,t-since);
      bucket.ms+=span;
      if(silent)bucket.mutedMs+=span;
      if(video.paused)bucket.pausedMs+=span;
    }
    since=t;
  }
  function describe(label,b){
    const sec=ms=>(ms/1000).toFixed(1)+'s';
    return label+' '+sec(b.ms)+' · '+b.ticks+' XR frames\n'+
      b.direct+' direct · '+b.grabs+' snapshots · '+b.uploads+' uploads\n'+
      'Source muted '+sec(b.mutedMs)+' · Preview paused '+sec(b.pausedMs);
  }
  function close(reason){
    if(closed)return;
    closed=true;epoch++;
    clearTimeout(hiddenTimer);
    count(now());
    cancelReader();
    frame?.close();frame=grabber=null;
    track.removeEventListener('mute',onMute);
    track.removeEventListener('unmute',onUnmute);
    video.onerror=null;
    monitor.source=null;
    if(state||phone){
      const source=phone?config.label||'Phone':({browser:'Tab',window:'Window'})[sourceKind]||'Video';
      const lines=[source+' mirror · '+(Array.from(methods).join(' / ')||'preview'),
        describe('In VR',focus)];
      if(panel.ms||panel.ticks)lines.push(describe('Switcher',panel));
      if(retryPreview)lines.push('Failed uploads '+uploadErrors+' · Preview errors '+previewErrors);
      lines.push('Mute events '+events+' · Hidden '+hidden+' · '+reason);
      report(lines.join('\n'));
    }
  }
  // Keep the authorized stream through a transient XR setup error. Only
  // the preview or texture upload needs to restart.
  function deferPreview(){
    if(!frame)monitor.source=waiting;
    if(retryAt)return;
    retryAt=now()+retryDelay;
    retryDelay=Math.min(2000,retryDelay*2);
  }
  function previewError(){
    videoBad=true;
    if(retryPreview){previewErrors++;deferPreview()}
    else if(!reader&&!grabber)finish('Video unavailable');
  }
  function resume(){
    if(closed||silent||state==='hidden'||videoBad||playing)return;
    lastPlay=now();playing=true;
    try{
      Promise.resolve(video.play()).catch(e=>{
        if(!closed&&!silent&&e.name!=='AbortError'){
          if(retryPreview)previewError();
          else if(!state)finish('Video unavailable');
        }
      }).finally(()=>{playing=false});
    }catch{playing=false;previewError()}
  }
  function onMute(){
    count(now());silent=true;events++;
    // Do not replace the last valid texture with a temporary blank signal.
    monitor.source=waiting;
  }
  function onUnmute(){
    count(now());silent=false;
    if(state!=='hidden'){monitor.source=frame||(retryAt?waiting:video);resume()}
  }
  function present(next,kind){
    if(closed||silent||track.muted||state==='hidden'){next.close();return}
    frame?.close();frame=next;
    monitor.source=frame;
    if(bucket)bucket[kind]++;
  }
  function cancelReader(){
    const old=reader;reader=null;
    if(old)old.cancel().catch(()=>{});
  }
  async function readFrames(active){
    try{
      while(active===reader){
        const {done,value}=await active.read();
        if(done)break;
        if(active!==reader){value.close();break}
        lastFrame=now();
        present(value,'direct');
      }
    }catch{
      // A driver may expose the API but reject a display track.
    }finally{
      if(reader===active)reader=null;
      active.releaseLock();
    }
  }
  function beginXR(){
    lastFrame=now();
    if(typeof window.MediaStreamTrackProcessor==='function'){
      try{
        const processor=new window.MediaStreamTrackProcessor({track,maxBufferSize:1});
        reader=processor.readable.getReader();
        methods.add('direct');readFrames(reader);
      }catch{}
    }
    if(typeof window.ImageCapture==='function'){
      try{grabber=new window.ImageCapture(track)}catch{}
    }
    if(!reader&&!grabber)methods.add('preview');
  }
  // Only sample the same live track if direct frames aren't arriving.
  // At most one snapshot can be in flight, and a late result cannot take
  // precedence over a newer direct frame or survive a visibility change.
  async function grab(t){
    const current=epoch;
    grabbing=true;lastGrab=t;methods.add('snapshot');
    try{
      const bitmap=await grabber.grabFrame();
      if(current!==epoch||closed||(reader&&lastFrame>=t))bitmap.close();
      else{present(bitmap,'grabs');failures=0}
    }catch{
      if(current===epoch&&++failures>=3)grabber=null;
    }finally{grabbing=false}
  }
  function preview(){
    if(videoBad&&!retryPreview){finish('Video unavailable');return}
    if(frame){frame.close();frame=null}
    monitor.source=retryAt?waiting:video;
    methods.add('preview');
    if(video.paused)resume();
  }
  function tick(){
    if(closed||state==='hidden'||(!bucket&&!retryAt))return;
    const t=now();
    if(bucket){count(t);bucket.ticks++}
    if(track.readyState==='ended'){finish('Source ended');return}
    if(!!track.muted!==silent){if(track.muted)onMute();else onUnmute()}
    if(silent)return;
    if(retryAt&&t>=retryAt){
      retryAt=0;
      if(videoBad){
        // Rebind the same authorized stream. Never reopen a picker or
        // replace a working direct frame with the hidden 2D preview.
        videoBad=false;
        try{
          const stream=video.srcObject;
          video.srcObject=null;
          video.srcObject=stream;
          resume();
        }catch{previewError()}
      }
      if(!frame&&!retryAt)monitor.source=video;
    }
    if(!bucket)return;
    if(video.paused&&t-lastPlay>1200)resume();
    if(reader&&t-lastFrame<1250)return;
    if(grabber){
      if(!grabbing&&t-lastGrab>=80)grab(t);
      // A frozen grabFrame promise must never freeze rendering.
      if(!grabbing||t-lastGrab<1400)return;
      grabber=null;epoch++;
    }
    if(!retryAt&&(videoBad||(frame&&video.readyState>=2&&!video.paused)))preview();
  }
  function xrState(next){
    if(closed||state===next)return;
    const t=now();count(t);epoch++;
    if(!state)beginXR();
    if(state==='hidden'){
      clearTimeout(hiddenTimer);
      if(t-hiddenAt>=15000){finish('Hidden timeout');return}
      track.enabled=true;
    }
    state=next;
    bucket=next==='visible'?focus:next==='visible-blurred'?panel:null;
    if(next==='hidden'){
      // No usable video while fully hidden. Allow short headset transitions
      // without discarding the user's source selection.
      hidden++;hiddenAt=t;track.enabled=false;
      monitor.source=waiting;
      hiddenTimer=setTimeout(()=>{if(!closed&&state==='hidden')finish('Hidden timeout')},15000);
    }else if(!silent){
      monitor.source=frame||(retryAt?waiting:video);
      if(video.paused)resume();
    }
  }
  function failed(){
    if(closed)return;
    uploadErrors++;
    if(frame){
      // A rejected VideoFrame may still work through ImageBitmap or video.
      if('displayWidth' in frame){
        // Give the next decoded frame a chance before retiring the
        // direct reader. The preview can take over if no frame arrives.
        if(retryPreview&&++rejectedFrames<3){
          frame.close();frame=null;deferPreview();return;
        }
        cancelReader();
      }else{grabber=null;epoch++}
      preview();
    }else if(retryPreview)deferPreview();
    else finish('Upload failed');
  }
  track.addEventListener('mute',onMute);
  track.addEventListener('unmute',onUnmute);
  video.onerror=previewError;
  monitor.source=silent?waiting:video;
  resume();
  function onUpload(){
    if(closed)return;
    if(bucket)bucket.uploads++;
    if(monitor.source===video)retryDelay=250;
    if(frame&&'displayWidth' in frame)rejectedFrames=0;
  }
  return {tick,xrState,failed,close,onUpload};
};
