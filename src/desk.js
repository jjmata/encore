// Local rehearsal desk. Only an explicit click can load an official player.
// Playlist pairing sends only a validated ID. The player keeps its own audio and controls.
(function(G){
 'use strict';
 const demo=['We missed the last train home','So we sang until the first','You took the high notes','I took the harmonies','The night guard tapped his keys','And waved us through the gate','We had the whole place dancing','At a quarter after eight'];
 function parseLink(raw){
  if(typeof raw!=='string'||raw.length>2400)return null;
  try{
   const u=new URL(raw.trim());
   if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
   if(u.hostname==='open.spotify.com'){
    const m=u.pathname.match(/^\/(?:intl-[a-zA-Z-]+\/)?(?:embed\/)?(track|album|playlist)\/([A-Za-z0-9]{22})\/?$/);
    if(!m)return null;
    const path='/'+m[1]+'/'+m[2];
    return {provider:'Spotify',external:'https://open.spotify.com'+path,embed:'https://open.spotify.com/embed'+path,kind:m[1]};
   }
   if(u.hostname==='music.apple.com'||u.hostname==='embed.music.apple.com'){
    const path=u.pathname.replace(/\/$/,'');
    const m=path.match(/^\/([a-z]{2})\/(album|song|playlist)\/(?:[^/]+\/)?([a-z0-9._-]+)$/i);
    if(!m||/%(?:2f|5c|00)/i.test(path))return null;
    const playlist=m[2]==='playlist';
    if(playlist?!/^pl\.[a-z0-9_-]+$/i.test(m[3]):!/^\d+$/.test(m[3]))return null;
    const songID=u.searchParams.get('i');
    const suffix=(m[2]==='album'&&/^\d+$/.test(songID))?'?i='+songID:'';
    return {provider:'Apple Music',external:'https://music.apple.com'+path+suffix,embed:'https://embed.music.apple.com'+path+suffix,kind:suffix?'song':m[2]};
   }
  }catch{}
  return null;
 }
 function youtubePlaylist(raw){
  if(typeof raw!=='string'||raw.length>2400)return null;
  try{
   const u=new URL(raw.trim());
   if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
   if(u.hostname==='youtu.be'){
    if(!/^\/[\w-]{11}\/?$/.test(u.pathname))return null;
   }else if(!/^(?:(?:www|m|music)\.)?youtube\.com$/.test(u.hostname)||
            !/^\/(?:playlist|watch|embed\/videoseries)\/?$/.test(u.pathname))return null;
   const lists=u.searchParams.getAll('list');
   return lists.length===1&&/^PL[A-Za-z0-9_-]{10,78}$/.test(lists[0])?lists[0]:null;
  }catch{return null}
 }
 function cueLines(text){
  const rows=[];
  for(let s of text.split(/\r?\n|\r/)){
   s=s.replace(/^\s*(\[\d+:\d{2}(?:[.:]\d+)?\])+\s*/,'').trim().replace(/\s+/g,' ');
   if(!s)continue;
   let buf='';
   for(let word of s.split(' ')){
    if(buf&&buf.length+1+word.length>38){rows.push(buf);buf=''}
    if(word.length>38){
     const letters=Array.from(word);
     for(let j=0;j<letters.length;j+=38)rows.push(letters.slice(j,j+38).join(''));
    }else buf+= (buf?' ':'')+word;
   }
   if(buf)rows.push(buf);
  }
  return rows;
 }
 function drawCard(canvas,lines,number){
  canvas.width=1280;canvas.height=640;
  const g=canvas.getContext('2d');
  const bg=g.createLinearGradient(0,0,0,640);bg.addColorStop(0,'#18151e');bg.addColorStop(1,'#09080e');
  g.fillStyle=bg;g.fillRect(0,0,1280,640);
  const N=lines.length;
  function phrase(s,y,px,maxwidth,style,ink,align='center',x=640){
   if(!s)return;
   const font=size=>style+' '+size+'px system-ui, -apple-system, Arial, sans-serif';
   g.font=font(px);
   const w=g.measureText(s).width;
   if(w>maxwidth)g.font=font(Math.floor(px*maxwidth/w));
   g.textAlign=align;g.textBaseline='middle';g.fillStyle=ink;g.fillText(s,x,y,maxwidth);
  }
  g.fillStyle='#ffb4d0';g.fillRect(54,50,12,36);
  phrase('ENCORE',70,37,290,700,'#ffd0e2','left',87);
  phrase(N?(number+1)+'   /   '+N:'—',70,36,440,600,'#d2cbd5','right',1224);
  g.fillStyle='#443b49';g.fillRect(54,121,1172,3);
  if(!N)phrase('Add lyrics at the desk',316,68,1140,500,'#c6bfcc');
  if(N){
   phrase(lines[number],270,107,1160,700,'#fffaf6');
   phrase(lines[number+1],441,68,1140,500,'#edabc6');
   g.fillStyle='#3b3442';g.fillRect(54,578,1172,10);
   g.fillStyle='#fcafcd';g.fillRect(54,578,Math.round(1172*(number+1)/N),10);
  }
  return canvas;
 }
 function makeDesk({$,quiet,go,showMix,freeze,redraw}){
  const desk=$('desk'),text=$('cueText'),host=$('playerHost'),link=$('songLink'),on=$('screenOn');
  const monitor=G.EncoreMonitor,camera=G.EncoreCamera;
  const modes={phoneView:'showPhone',cameraView:'showCamera',listenView:'showMusic',lyricView:'showCues'};
  let mode=$('showPhone').hidden?'listenView':'phoneView';
  const youtube=G.EncoreTests?.youtube;
  if(youtube){
   modes.youtubeView='showYoutube';
   $('showYoutube').hidden=false;
   if(G.EncoreTests.choice==='youtube')mode='youtubeView';
  }
  let lines=demo.slice(),i=0,card=null,here=false,renderer=null,frame=null;
  const wallSwitch=$('cameraMonitor');
  // A paired phone or local tab always retains its own display and controls.
  function mirrorWall(){return !!camera?.live&&wallSwitch.checked&&!monitor.live}
  function cuesEnabled(){return !monitor?.active&&!mirrorWall()&&on.checked&&lines.length>0}
  function updateBar(){
   $('cueBar').hidden=!here||!cuesEnabled();
   $('tip').hidden=!$('cueBar').hidden;
  }
  const el=name=>document.createElement(name);
  const demoText=demo.join('\n');
  text.value=demoText;on.checked=true;
  function repaint(){
   card=null;
   const label=lines.length?(i+1)+' / '+lines.length:'0 / 0';
   $('cueCount').textContent=label;$('previewCount').textContent=label;
   for(const name of ['cuePrev','previewPrev'])$(name).disabled=i<=0;
   for(const name of ['cueNext','previewNext'])$(name).disabled=i>=lines.length-1;
   updateBar();
   if(desk.open&&mode==='lyricView'&&document.createElement)$('cuePreview').replaceChildren(getCard());
   redraw();
  }
  function getCard(){return card||(card=drawCard(el('canvas'),lines,i))}
  function step(n){
   const next=Math.max(0,Math.min(lines.length-1,i+n));
   if(next!==i){i=next;repaint()}
  }
  function revise(){
   const kept=lines[i];
   lines=cueLines(text.value);
   i=lines[i]===kept?i:0;
   $('cueMessage').textContent=lines.length?'Long lines wrap into shorter cues. Advance them manually.':'Add text to display the monitor.';
   repaint();
  }
  function eject(){
   if(frame){host.replaceChildren();frame=null}
   host.hidden=true;$('playerEmpty').hidden=false;$('launchSong').hidden=true;
   $('playerTitle').textContent='Player';
   $('linkMessage').textContent='Listening turns off the mic and audience. The player closes when you leave Listen.';
   $('playNote').textContent='Play the song in your music app, then enter VR or select Go to mic. The mic starts automatically.';
  }
  function load(){
   const item=parseLink(link.value);
   if(!item){
    eject();$('linkMessage').textContent='Paste a full share URL from open.spotify.com or music.apple.com. Short links and iframe code are unsupported.';
    return;
   }
   eject();quiet();
   const player=el('iframe');
   player.title=item.provider+' '+item.kind+' player';
   player.width='100%';player.height=(item.kind==='track'||item.kind==='song')?'175':item.provider==='Spotify'?'352':'450';
   player.allow='autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
   player.setAttribute('allowfullscreen','');player.setAttribute('frameborder','0');
   player.referrerPolicy='strict-origin-when-cross-origin';
   player.src=item.embed;
   frame=player;
   $('launchSong').href=item.external;$('launchSong').hidden=false;
   $('playerTitle').textContent=item.provider;
   $('linkMessage').textContent='Stage audio is off. Leaving Listen closes this player.';
   $('playNote').textContent='Preview only or blank player? Open separately to sign in and play in the music service.';
   $('playerEmpty').hidden=true;host.hidden=false;host.replaceChildren(player);
  }
  let stopPreview=()=>{};
  if(youtube){
   const input=$('youtubeLink'),output=$('youtubePlayer'),external=$('youtubeOpen');
   const status=$('youtubeStatus'),pair=$('youtubePair');
   const hint=monitor?.phone?.pairPlaylist?
    'Pair a phone or second tab to watch on the wide stage monitor. Sound stays on that device.':
    'Stage pairing needs a secure browser with WebRTC. You can still preview here.';
   pair.hidden=!monitor?.phone?.pairPlaylist;
   status.textContent=hint;
   stopPreview=()=>{
    if(!output.hidden)output.replaceChildren();
    output.hidden=true;$('youtubeEmpty').hidden=false;
   };
   function validate(){
    const id=youtubePlaylist(input.value);
    if(!id){
     status.textContent='Use a YouTube playlist URL with list=PL… in the link. Single videos and mixes are unsupported.';
     input.focus();
    }else status.textContent=hint;
    return id;
   }
   input.oninput=()=>{
    stopPreview();
    const id=youtubePlaylist(input.value);
    status.textContent=hint;
    external.hidden=!id;
    if(id)external.href='https://www.youtube.com/playlist?list='+id;
   };
   external.onclick=stopPreview;
   $('youtubePreview').onclick=()=>{
    const id=validate();
    if(!id)return;
    quiet();
    const player=el('iframe');
    player.title='YouTube playlist preview';
    player.referrerPolicy='strict-origin-when-cross-origin';
    player.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
    player.setAttribute('allowfullscreen','');
    player.src='https://www.youtube-nocookie.com/embed?listType=playlist&list='+id+'&playsinline=1';
    $('youtubeEmpty').hidden=true;output.hidden=false;output.replaceChildren(player);
   };
   input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('youtubePreview').onclick()}});
   pair.onclick=()=>{
    const id=validate();
    if(!id)return;
    if(!monitor?.phone?.pairPlaylist?.(id)){
     status.textContent='Stop the current mirror or cancel its pairing before pairing a playlist.';
     return;
    }
    switchMode('phoneView');
   };
  }
  function switchMode(next){
   if(next!=='youtubeView')stopPreview();
   if(next!=='listenView')eject();
   if(next!==mode){
    const input=mode==='phoneView'?monitor:mode==='cameraView'?camera:null;
    if(!input?.phone?.matched)input?.cancelPending?.();
   }
   mode=next;
   for(const [id,button] of Object.entries(modes)){
    $(id).hidden=mode!==id;
    $(button).setAttribute('aria-pressed',String(mode===id));
   }
   if(mode==='lyricView')repaint();
  }
  // Go to mic can beat the phone's screen picker. Keep a matched link
  // through both close() and the later native dialog close event.
  let goingToMic=false;
  function leave(){
   stopPreview();
   eject();
   for(const input of [monitor,camera]){
    if(!goingToMic||!input?.phone?.matched)input?.cancelPending?.();
   }
   redraw();
  }
  function close(){
   leave();if(desk.open)desk.close();
  }
  function open(){
   goingToMic=false;
   freeze();
   if(camera?.live&&(mode==='cameraView'||!monitor?.live))mode='cameraView';
   else if(monitor?.owner===monitor?.phone&&monitor?.live)mode='phoneView';
   switchMode(mode);desk.showModal();
   if(mode==='lyricView')repaint();
  }
  function syncDisplay(){
   const busy=!!monitor?.live, wall=mirrorWall();
   wallSwitch.disabled=busy;
   $('cameraMonitorBusy').hidden=!busy;
   on.disabled=!!monitor?.active||wall;
   $('mirrorNotice').hidden=!on.disabled;
   $('mirrorNotice').textContent=wall?'In Videowall, uncheck “Show on stage monitor” to return to these lyrics.':'Stop mirroring to show these lyrics on stage.';
   $('cueKeys').hidden=on.disabled;
   repaint();
  }
  function displayChanged(){
   monitor?.syncTabs?.();
   syncDisplay();
   if(monitor?.live&&!(goingToMic&&monitor.owner===monitor.phone))go();
  }
  wallSwitch.onchange=syncDisplay;
  if(camera)camera.syncTabs=syncDisplay;
  if(monitor)monitor.changed=displayChanged;
  $('deskBtn').onclick=open;$('deskClose').onclick=close;
  desk.addEventListener('cancel',leave);
  desk.addEventListener('close',()=>{if(!desk.open)leave()});
  window.addEventListener('pagehide',eject);
  if(youtube)window.addEventListener('pagehide',stopPreview);
  $('loadPlayer').onclick=load;
  link.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();load()}});
  for(const [id,button] of Object.entries(modes))if(!$(button).hidden)$(button).onclick=()=>switchMode(id);
  $('toMic').onclick=()=>{
   goingToMic=true;
   close();go(true);
  };
  $('deskMic').onclick=()=>{close();showMix()};
  $('cuePrev').onclick=$('previewPrev').onclick=()=>step(-1);
  $('cueNext').onclick=$('previewNext').onclick=()=>step(1);
  $('demoCues').onclick=()=>{text.value=demoText;i=0;on.checked=true;revise()};
  $('clearCues').onclick=()=>{text.value='';revise();text.focus()};
  text.oninput=revise;on.onchange=repaint;
  $('cueFile').onchange=async e=>{
   const input=e.target,f=input.files?.[0];if(!f)return;
   try{
    if(f.size>128000)throw Error();
    const value=await f.text();
    if(value.length>32000||value.includes('\0'))throw Error();
    text.value=value;i=0;on.checked=true;revise();
   }catch{$('cueMessage').textContent='Use a plain text file of up to 32,000 characters.'}
   input.value='';
  };
  displayChanged();
  return {
   open,step,
   get shown(){return desk.open},
   get enabled(){return cuesEnabled()},
   get mirrorWall(){return mirrorWall()},
   // The initial sample cues shouldn't claim the venue stick on a fresh page.
   get manualLyrics(){return cuesEnabled()&&text.value!==demoText},
   atMic(value){here=value;updateBar()},
   restore(){renderer=null},
   paint(gl,vp,eye,wallFrame){
    const wall=mirrorWall();
    if(!gl.createShader||!document.createElement||(!wall&&!monitor?.active&&!cuesEnabled()))return;
    if(!renderer)renderer=G.createCueScreen(gl);
    if(wall)renderer.renderWall(vp,eye,monitor.wideFit,wallFrame);
    else if(!monitor?.active)renderer.render(vp,eye,getCard());
    else if(renderer.render(vp,eye,monitor.source,monitor.fit,monitor.onUpload)===false)monitor.failed?.();
   }
  };
 }
 G.EncoreDesk={parseLink,youtubePlaylist,demo,cueLines,drawCard,makeDesk};
})(globalThis);
