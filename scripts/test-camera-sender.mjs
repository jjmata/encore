// No real camera, signaling service or wake lock. Exercise the second phone only.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'

const read = name => readFileSync(new URL('../camera/' + name,import.meta.url),'utf8')
const script = new Script(read('sender.js'))
const html = read('index.html')
assert.ok(html.includes('href="../">your stage</a>'))
assert.match(html, /Desk → Videowall → Get Videowall code/)
assert.match(html, /<video [^>]*muted playsinline/)
assert.match(html, /id="front"[^>]* checked/)
assert.match(html, /src="\.\.\/phone\/link.js\?v=7"/)
assert.match(html, /src="sender.js\?v=5"/)
assert.match(html, /id="includeAudio"[^>]*>/)
assert.doesNotMatch(html, /id="includeAudio"[^>]*checked/)
assert.match(read('sender.js'), /getDisplayMedia/)
const settle = () => new Promise(resolve => setImmediate(resolve))
function track(kind='video') {
  return Object.assign(new EventTarget(),{kind, readyState:'live', stop() { this.readyState = 'ended' }})
}
class MediaStream {
  constructor(tracks) { this.tracks = tracks }
  getTracks() { return this.tracks }
  getVideoTracks() { return this.tracks.filter(t => t.kind === 'video') }
  getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio') }
}
function camera(getUserMedia,wakeLock,getDisplayMedia) {
  const ui = Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([,id]) => [id, {
    value:'', classList:{add(){}, remove(){}, toggle(){}}
  }]))
  Object.assign(ui.preview,{async play(){},pause(){}})
  const links = [], sent = []
  const document = Object.assign(new EventTarget(),{getElementById:id => ui[id]})
  const page = Object.assign(new EventTarget(),{
    isSecureContext:true, RTCPeerConnection:class {}, Peer:class {}, MediaStream, document,
    navigator:{mediaDevices:{getUserMedia,getDisplayMedia},wakeLock},
    EncorePhoneLink(options) {
      const link = {...options,close() { this.closed = true },share(stream, config) { this.config = config; sent.push(stream) }}
      links.push(link)
      return link
    }
  })
  page.window = page
  script.runInNewContext(page)
  const submit = () => ui.pair.onsubmit({preventDefault(){}})
  function pair(wallAudio) {
    ui.pin.value = '456 789'
    ui.pin.oninput()
    submit()
    const link = links.at(-1)
    assert.equal(link.role,'camera')
    assert.equal(link.code,'456789')
    assert(ui.start.disabled)
    link.onMatch('2345',false,wallAudio)
    assert.equal(ui.match.textContent,'2345')
    assert(!ui.check.hidden)
    return link
  }
  return {ui,document,page,links,sent,submit,pair}
}
{
  const {ui,links,submit} = camera()
  assert(ui.connect.disabled && ui.start.disabled)
  ui.pin.value = '456789'
  submit()
  assert.equal(links.length,0)
}
for (const action of ['cancel','pagehide','remote']) {
  const video = track(), audio = track('audio'), requests = []
  const {ui,page,sent,pair,links,submit} = camera(async options => {
    requests.push(options)
    return new MediaStream([audio,video])
  })
  const link = pair()
  submit()
  assert.equal(links.length,1)
  assert.equal(requests.length,0,'only Start camera can request access')
  const starting = ui.start.onclick()
  ui.start.onclick()
  assert.equal(requests.length,1)
  const options = requests[0]
  assert.equal(options.audio,false)
  assert.equal(options.video.facingMode,'user')
  assert.equal(options.video.width.ideal,1280)
  assert.equal(options.video.height.ideal,720)
  assert.equal(options.video.frameRate.ideal,24)
  await starting
  assert.equal(audio.readyState,'ended')
  assert.equal(sent.length,1)
  assert.equal(sent[0].getTracks().length,1)
  assert.equal(sent[0].getTracks()[0],video)
  assert.equal(ui.preview.srcObject,sent[0])
  assert(!ui.live.hidden && !ui.viewfinder.hidden && !ui.cancel.hidden)
  assert.equal(ui.cancel.textContent,'Stop camera')
  link.onLive()
  assert.equal(ui.indicator.textContent,'Camera live')
  if (action === 'remote') link.onEnd('Stage disconnected.')
  if (action === 'cancel') ui.cancel.onclick()
  if (action === 'pagehide') page.dispatchEvent(new Event('pagehide'))
  assert(link.closed && ui.live.hidden && ui.viewfinder.hidden && !ui.pair.hidden)
  assert.equal(ui.preview.srcObject,null)
  assert.equal(video.readyState,'ended')
}
{
  let allow
  const {ui,pair,sent} = camera(() => new Promise(resolve => { allow = resolve }))
  const first = pair()
  const request = ui.start.onclick()
  ui.cancel.onclick()
  const second = pair()
  const late = track()
  allow(new MediaStream([late]))
  await request
  first.onEnd('Stale event')
  assert(first.closed && !second.closed && !sent.length && !ui.check.hidden)
  assert.equal(late.readyState,'ended')
  ui.cancel.onclick()
}
{
  let attempts = 0
  const rear = track()
  const {ui,pair,sent} = camera(async options => {
    assert.equal(options.video.facingMode.exact,'environment')
    if (!attempts++) throw Object.assign(Error(),{name:'NotAllowedError'})
    return new MediaStream([rear])
  },{async request(){throw Error('Not supported')}})
  pair()
  ui.rear.checked = true
  await ui.start.onclick()
  assert(!ui.start.disabled && !sent.length && !ui.lens.disabled)
  assert.match(ui.status.textContent,/Allow camera/)
  await ui.start.onclick()
  assert.equal(sent[0].getTracks()[0],rear)
  ui.cancel.onclick()
}
{
  let grant, releases = 0
  const lock = Object.assign(new EventTarget(),{async release(){releases++}})
  const {ui,pair} = camera(async () => new MediaStream([track()]),{
    request(type) {
      assert.equal(type,'screen')
      return new Promise(resolve => {grant = resolve})
    }
  })
  pair()
  await ui.start.onclick()
  ui.cancel.onclick()
  grant(lock)
  await settle()
  assert.equal(releases,1,'release even if granted after user cancellation')
}
{
  let granted = 0, releases = 0, lock
  const {ui,pair,document} = camera(async () => new MediaStream([track()]),{
    async request() {
      granted++
      return lock = Object.assign(new EventTarget(),{async release(){releases++}})
    }
  })
  pair()
  await ui.start.onclick()
  lock.dispatchEvent(new Event('release'))
  document.dispatchEvent(new Event('visibilitychange'))
  await settle()
  assert.equal(granted,2,'reacquire a released wake lock when visible again')
  ui.cancel.onclick()
  assert.equal(releases,1)
}
{
  const video = track()
  const {ui,pair} = camera(async () => new MediaStream([video]))
  const link = pair()
  link.share = async () => { throw Error('Stopped') }
  await ui.start.onclick()
  assert(link.closed && ui.live.hidden && ui.preview.srcObject === null)
  assert.equal(video.readyState,'ended')
}
console.log('Passed camera pairing, lens controls, video-only capture, wake lock and cleanup checks')

// Audio starts unchecked. Old stages cannot accept any audio.
for (const enabled of [false,true]) {
  const video = track(), audio = track('audio'), requests = []
  const {ui,pair,page,sent,document} = camera(undefined,undefined,async options=>{
    requests.push(options)
    return new MediaStream([video,audio])
  })
  const link = pair(enabled)
  assert.equal(ui.audioChoice.hidden,!enabled)
  assert.equal(ui.audioUnavailable.hidden,enabled)
  assert.equal(ui.shareScreen.textContent, enabled ? 'Share screen without audio' : 'Share screen')
  assert.equal(ui.includeAudio.checked,false)
  if (!enabled) ui.includeAudio.checked = true
  assert(ui.cameraChoice.hidden && ui.start.disabled && !ui.shareScreen.disabled)
  assert.equal(requests.length,0)
  await ui.shareScreen.onclick()
  assert.equal(requests.length,1)
  assert.equal(requests[0].audio,false)
  assert.equal(requests[0].video,true)
  assert.equal(sent[0].getVideoTracks()[0],video)
  assert.equal(audio.readyState,'ended')
  assert(ui.viewfinder.hidden && !ui.live.hidden && !ui.screenLiveHint.hidden)
  assert.equal(ui.preview.srcObject,undefined,'no recursive capture preview')
  link.onLive()
  assert.equal(ui.indicator.textContent,'Screen live · Video only')
  assert.equal(link.config,undefined)
  assert.equal(ui.cancel.textContent,'Stop sharing')
  document.dispatchEvent(new Event('visibilitychange'))
  assert(!link.closed,'switching to a graphics app must not close the feed')
  ui.cancel.onclick()
  assert(link.closed && video.readyState === 'ended' && ui.live.hidden)
}
for (const action of ['cancel','ended','remote']) {
  const requests = [], video = track(), audio = track('audio'), extra = track('audio')
  audio.contentHint = ''
  const {ui,pair,sent} = camera(undefined,undefined,async options=>{
    requests.push(options)
    return new MediaStream([audio,video,extra])
  })
  const link = pair(true)
  ui.includeAudio.checked = true
  ui.includeAudio.onchange()
  assert.equal(ui.shareScreen.textContent,'Share screen with audio')
  const sharing = ui.shareScreen.onclick()
  assert.equal(requests.length,1,'the share picker must run inside the click')
  assert(ui.includeAudio.disabled)
  await sharing
  assert.equal(requests[0].audio.suppressLocalAudioPlayback,true)
  assert.equal(requests[0].video.displaySurface,'browser')
  assert.equal(requests[0].windowAudio,'window')
  assert.equal(requests[0].systemAudio,'exclude')
  assert.equal(requests[0].audioSelection,'preferred')
  assert.equal(requests[0].monitorTypeSurfaces,'exclude')
  assert.equal(requests[0].selfBrowserSurface,'exclude')
  assert.equal(sent[0].getVideoTracks()[0],video)
  assert(ui.viewfinder.hidden && !ui.live.hidden)
  link.onLive()
  assert.equal(sent[0].getAudioTracks().length,1)
  assert.equal(sent[0].getAudioTracks()[0],audio)
  assert.equal(link.config.screenAudio,true)
  assert.equal(audio.contentHint,'music')
  assert.equal(extra.readyState,'ended')
  assert.equal(audio.readyState,'live')
  assert.match(ui.indicator.textContent,/audio live/)
  if (action === 'ended') {
    audio.readyState = 'ended'
    audio.dispatchEvent(new Event('ended'))
    assert.match(ui.indicator.textContent,/Video only/)
    assert.equal(video.readyState,'live')
    assert(!link.closed)
  }
  if (action === 'remote') link.onEnd('Connection lost.')
  else ui.cancel.onclick()
  assert.equal(video.readyState,'ended')
  assert.equal(audio.readyState,'ended')
  pair(true)
  assert.equal(ui.includeAudio.checked,false,'consent is per pairing')
  audio.dispatchEvent(new Event('ended'))
  assert(ui.live.hidden && !ui.check.hidden)
  ui.cancel.onclick()
}
for (const surface of ['browser','window','monitor',undefined]) {
  const first=track(), second=track(), audio=track('audio'), requests=[]
  if (surface) first.getSettings = () => ({displaySurface:surface})
  const {ui,pair,sent,links} = camera(undefined,undefined,async options=>{
    requests.push(options)
    return new MediaStream(requests.length === 1 ? [first] : [second,audio])
  })
  const link=pair(true)
  ui.includeAudio.checked=true
  ui.includeAudio.onchange()
  await ui.shareScreen.onclick()
  assert(!ui.check.hidden && ui.live.hidden && ui.includeAudio.checked && !ui.shareScreen.disabled)
  assert.equal(first.readyState,'ended')
  assert(!sent.length && !link.closed && !ui.status.hidden)
  assert.match(ui.status.textContent,/Still paired/)
  assert.match(ui.status.textContent,surface==='window' ? /regular Chrome tab/ : /Share tab audio/)
  const retryWithAudio=surface!=='monitor'
  if (!retryWithAudio) {
    ui.includeAudio.checked=false
    ui.includeAudio.onchange()
    assert(ui.status.hidden)
    assert.equal(ui.shareScreen.textContent,'Share screen without audio')
  }
  await ui.shareScreen.onclick()
  assert.equal(links.length,1)
  assert.equal(requests.length,2)
  assert.equal(!!requests[1].audio,retryWithAudio)
  assert.equal(sent.length,1)
  assert.equal(sent[0].getVideoTracks()[0],second)
  assert.equal(sent[0].getAudioTracks().length,retryWithAudio ? 1 : 0)
  link.onLive()
  assert.match(ui.indicator.textContent,retryWithAudio ? /audio live/ : /Video only/)
  ui.cancel.onclick()
  assert.equal(second.readyState,'ended')
  assert.equal(audio.readyState,'ended')
}
{
  const video = track()
  let cameraCalls=0, screenCalls=0
  const {ui,pair,sent} = camera(async options=>{assert.equal(options.audio,false); cameraCalls++; return new MediaStream([video])},undefined,async()=>{
    screenCalls++
    throw Object.assign(Error(),{name:'NotAllowedError'})
  })
  const link = pair(true)
  ui.includeAudio.checked = true
  await ui.shareScreen.onclick()
  assert.equal(screenCalls,1)
  assert.equal(cameraCalls,0)
  assert.match(ui.status.textContent,/Nothing shared/)
  assert(!ui.start.disabled && !ui.shareScreen.disabled && !ui.includeAudio.disabled)
  await ui.start.onclick()
  assert.equal(link.config,undefined)
  assert.equal(cameraCalls,1)
  assert.equal(sent[0].getVideoTracks()[0],video)
  ui.cancel.onclick()
}
{
  let grant
  const {ui,pair,sent} = camera(async()=>{throw Error('Unexpected camera')},undefined,()=>new Promise(resolve=>grant=resolve))
  const link=pair(true)
  ui.includeAudio.checked = true
  const picker=ui.shareScreen.onclick()
  assert(ui.start.disabled && ui.shareScreen.disabled)
  ui.cancel.onclick()
  const late=track(), lateAudio=track('audio')
  grant(new MediaStream([late,lateAudio]))
  await picker
  assert(link.closed && !sent.length && late.readyState==='ended' && lateAudio.readyState==='ended')
}
{
  const {ui,pair} = camera(async()=>new MediaStream([track()]))
  pair()
  assert(ui.shareScreen.disabled && !ui.screenUnsupported.hidden && !ui.start.disabled)
  ui.cancel.onclick()
}
console.log('Passed Videowall screen capture, optional audio, fallback, permission and cancellation checks')

// Full-screen captures propagate orientation without locking pixel dimensions,
// reopening the picker, or sending data to a previous pairing.
{
  const video = track(), changes = [], constraints = [];
  video.getSettings = () => ({displaySurface:'monitor'});
  video.applyConstraints = async options => constraints.push(JSON.parse(JSON.stringify(options)));
  const {ui,page,pair,sent} = camera(undefined,undefined,async()=>new MediaStream([video]));
  const orientation = Object.assign(new EventTarget(),{angle:0,type:'portrait-primary'});
  page.screen = {orientation};
  page.navigator.userAgent = 'iPad';
  const link = pair();
  link.orientation = (angle, landscape) => { changes.push([angle,landscape]); return true };
  await ui.shareScreen.onclick();
  assert.deepEqual(constraints,[{frameRate:{max:30}}]);
  assert.deepEqual(changes,[[0,false]]);
  orientation.angle=90;orientation.type='landscape-primary';
  orientation.dispatchEvent(new Event('change'));
  page.dispatchEvent(new Event('orientationchange'));
  assert.deepEqual(changes,[[0,false],[90,true]]);
  assert.equal(sent.length,1);
  ui.cancel.onclick();
  orientation.angle=0;orientation.type='portrait-primary';
  orientation.dispatchEvent(new Event('change'));
  assert.equal(changes.length,2);
}
