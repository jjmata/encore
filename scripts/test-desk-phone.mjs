// Run the real desk, receiver and video lifecycle without a network, display picker or microphone.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script, createContext } from 'node:vm'

const scripts = ['vendor/qrcode.js','lab.js','mirror.js','monitor.js','phone.js','desk.js'].map(filename => {
  const source = readFileSync(new URL('../src/' + filename, import.meta.url), 'utf8')
  // Substitute the two module fetches only. The transport has its own paired-browser test.
  return new Script(source.replace(/\bimport\(/g,'loadModule('), {filename})
})

function stage(url = 'https://shows.example/', secure = true, baseUrl = '', webRTC = true, defaultDirection = false) {
  const ui = {}, links = [], imports = [], draws = []
  let now = 0, rejectUpload = false
  function element() {
    return Object.assign(new EventTarget(), {
      classList: {toggle() {}}, querySelectorAll: () => [], querySelector: element, setAttribute(name, value) { this[name] = value },
      showModal() { this.open = true },
      close() { this.open = false; this.dispatchEvent(new Event('close')) },
      append(child) { this.child = child }, replaceChildren(child) { this.child = child }, remove() { this.removed = true },
      focus() { this.focused = true },
      async play() { this.paused = false }, pause() { this.paused = true },
      getContext: () => ({
        createLinearGradient: () => ({addColorStop() {}}), fillRect() {}, fillText() {},
        measureText: () => ({width: 100}), drawImage() {}, getImageData: () => ({data:new Uint8ClampedArray(16),width:2,height:2})
      })
    })
  }
  const $ = id => ui[id] ||= element()
  $('showPhone').hidden = true
  $('showCamera').hidden = true
  $('cameraAudioControls').hidden = $('cameraPlay').hidden = true
  $('cameraVolume').value = '70'
  $('cameraSound').paused = true
  $('showYoutube').hidden = $('youtubePlayer').hidden = true
  $('mirrorReport').hidden = true
  const page = Object.assign(new EventTarget(), {
    EncoreConfig: {baseUrl, soundcheck: true}, URL, URLSearchParams, location: new URL(url), isSecureContext: secure, navigator: {},
    performance: {now: () => now}, clearTimeout, setTimeout, RTCPeerConnection: webRTC ? class {} : undefined,
    MediaStream: class {
      constructor(tracks) { this.tracks = tracks }
      getTracks() { return Array.from(this.tracks) }
    },
    document: {getElementById: $, createElement: element, querySelectorAll: () => []},
    async loadModule(path) { imports.push(path) },
    EncorePhoneLink(callbacks) {
      const link = {...callbacks, close() { this.closed = true }}
      links.push(link)
      return link
    },
    createCueScreen: () => ({
      renderWall(vp, eye, fit, frame) { draws.push({fit, frame}) },
      render(vp, eye, source, fit, onUpload) {
        draws.push({source, fit})
        if (rejectUpload) return false
        if (fit && source?.readyState >= 2) onUpload?.(source)
        return true
      }
    })
  })
  page.window = page
  const context = createContext(page)
  for (const script of scripts) script.runInContext(context)
  if (!defaultDirection && ui.phoneDirection?.onclick) ui.phoneDirection.onclick(); // explicit alternate for legacy flow tests
  const desk = page.EncoreDesk.makeDesk({$, freeze() {}, redraw() {}, quiet() { ui.quiet = true }, go(perform) { ui.perform = perform; desk.atMic(true) }})
  desk.atMic(true)
  function draw({failUpload = false, wallFrame} = {}) {
    rejectUpload = failUpload
    const count = draws.length
    desk.paint({createShader() {}}, [], [], wallFrame)
    assert.equal(draws.length, count + 1, 'exactly one display per view')
    return draws.at(-1)
  }
  return {ui, page, monitor: page.EncoreMonitor, desk, links, imports, draw, advance(ms) { now += ms }}
}

function stream(extra = []) {
  const track = Object.assign(new EventTarget(), {kind:'video', readyState:'live', stop() { this.readyState = 'ended' }})
  return {track, getVideoTracks: () => [track], getAudioTracks: () => extra.filter(t => t.kind === 'audio'),
    getTracks: () => [track, ...extra]}
}

const markup = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
assert(!markup.includes('github.io'), 'the stage must work on any host')
assert(!markup.includes('data:image/png;base64,'), 'no pre-baked QR images')
const config = readFileSync(new URL('../src/config.js', import.meta.url), 'utf8')
const defaults = {}
new Script(config).runInNewContext({window: defaults})
assert.deepEqual({...defaults.EncoreConfig}, {baseUrl:'', soundcheck:true, analyticsSite:'', analyticsId:''})
const game = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
// Only the static link preview may name a particular deployment host.
const stageMarkup = game.replace(/<!-- Share preview -->[\s\S]*?<!-- End share preview -->/, '')
assert(stageMarkup.includes(config) && !stageMarkup.includes('github.io'))
const tabs = markup.match(/<div id="deskModes"[^>]*>([\s\S]*?)<\/div>/)[1]
assert.match(tabs, /aria-controls="cameraView">Videowall<\/button>/)
assert.deepEqual([...tabs.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map(m => m[1]),
  ['showPhone', 'showCamera', 'showMusic', 'showYoutube', 'showCues'], 'Phone and Videowall lead in keyboard and display order')

{
  const {ui, page, links, imports, desk, monitor, draw} = stage('https://shows.example/play/?test=youtube')
  const id = 'PLC77007E23FF423C6'
  const url = 'https://www.youtube.com/playlist?list=' + id
  const parse = page.EncoreDesk.youtubePlaylist
  for (const raw of [url, url+'&si=token', 'https://youtu.be/abcdefghijk?list='+id,
      'https://m.youtube.com/watch?v=abcdefghijk&list='+id, 'https://music.youtube.com/playlist?list='+id]) {
    assert.equal(parse(raw),id)
  }
  for (const raw of [url.replace('https:','http:'), url.replace('.com','.com.example'), url.replace('www.', 'me@'),
      url.replace('playlist','other'), url+'&list=PL1234567890', url+'%26x', url.replace(id,'RD1234567890'),
      'https://www.youtube.com/watch?v=abcdefghijk', '<iframe>', null]) assert.equal(parse(raw),null)
  desk.open()
  assert(!ui.showYoutube.hidden && !ui.youtubeView.hidden && ui.phoneView.hidden)
  assert(!links.length && !imports.length && !ui.youtubePlayer.child)
  ui.youtubeLink.value = 'bad'
  ui.youtubePair.onclick()
  ui.youtubePreview.onclick()
  assert(!ui.quiet && !imports.length && ui.youtubePlayer.hidden && ui.youtubeLink.focused)
  ui.youtubeLink.value = url+'&si=token'
  ui.youtubeLink.oninput()
  assert(!ui.youtubePlayer.child && ui.youtubeOpen.href === url)
  ui.youtubePreview.onclick()
  assert.equal(ui.youtubePlayer.child.src,'https://www.youtube-nocookie.com/embed?listType=playlist&list='+id+'&playsinline=1')
  assert(ui.quiet && !ui.youtubePlayer.hidden)
  ui.deskClose.onclick()
  assert(!ui.youtubePlayer.child && ui.youtubePlayer.hidden)
  desk.open()
  ui.youtubePreview.onclick()
  ui.youtubePair.onclick()
  assert(!ui.youtubePlayer.child && !ui.phoneView.hidden && monitor.phone.pending)
  assert.equal(ui.phoneUrl.href,'https://shows.example/play/phone/?direction=stage')
  await new Promise(resolve => setImmediate(resolve))
  const link = links.at(-1)
  assert.equal(link.playlist,id)
  link.onMatch('1234')
  link.onVideo(stream())
  ui.toMic.onclick()
  monitor.xrState('visible')
  assert(!desk.enabled && monitor.live)
  for (const width of [720,1600]) {
    Object.assign(monitor.source,{videoWidth:width,videoHeight:900,readyState:4})
    monitor.tick()
    assert.equal(draw().fit,monitor.wideFit,'playlist keeps the wide screen in both orientations')
  }
  monitor.stop()
  assert(link.closed && desk.enabled && !ui.phoneMount.hidden)
  desk.open()
  await ui.phoneAction.onclick()
  assert.equal(links.at(-1).playlist,undefined)
  assert.equal(monitor.phone.fit.mount,'mic')
  ui.deskClose.onclick()
}

for (const [url, secure, webRTC] of [
  ['file:///tmp/index.html', true, true],
  ['http://example.org/encore/', false, true],
  ['https://example.org/encore/', true, false]
]) {
  const {ui, imports, desk} = stage(url, secure, '', webRTC)
  desk.open()
  assert(ui.showPhone.hidden && ui.showCamera.hidden && desk.enabled && !imports.length)
  assert.equal(ui.showMusic['aria-pressed'], 'true', 'Listen is the fallback when pairing is unavailable')
  assert(!ui.listenView.hidden && ui.phoneView.hidden && ui.lyricView.hidden)
}

for (const [url, override, expected] of [
  ['https://encorekaraoke.club/', '', 'https://encorekaraoke.club/'],
  ['https://encorekaraoke.club/?test=original', '', 'https://encorekaraoke.club/'],
  ['https://shows.example/encore/?dev', '', 'https://shows.example/encore/'],
  ['https://encorekaraoke.club/?dev&stage=sunset', '', 'https://encorekaraoke.club/'],
  ['https://music.example.org/a/b/index.html?test=phone#private', '', 'https://music.example.org/a/b/'],
  ['https://preview.example/', 'https://shows.example:8443/karaoke', 'https://shows.example:8443/karaoke/'],
  ['https://preview.example/', '/test/music/', 'https://preview.example/test/music/'],
  ['https://preview.example/', 'https://shows.example/index.html?private#private', 'https://shows.example/'],
  ['https://preview.example/', 'http://example.org/', 'https://preview.example/'],
  ['https://preview.example/', 'https://[broken', 'https://preview.example/']
]) {
  const {ui, imports, links, desk, page} = stage(url, true, override)
  desk.open()
  assert.equal(ui.showCamera.hidden, false)
  for (const role of ['phone', 'camera']) {
    const href = expected + role + '/' + (role === 'phone' ? '?direction=stage' : '')
    assert.equal(ui[role+'Url'].href, href)
    const img = ui[role+'Qr']
    assert(!img.hidden)
    const qr = page.qrcode(0, 'Q')
    qr.addData(href)
    qr.make()
    assert.equal(img.src, qr.createDataURL(8, 32), 'QR must encode the same URL as the manual link')
  }
  assert.equal(ui.scanHint.hidden, ui.phoneQr.hidden)
  assert.equal(ui.cameraScanHint.hidden, ui.cameraQr.hidden)
  assert(!ui.showPhone.hidden && !ui.phoneView.hidden && ui.listenView.hidden && ui.lyricView.hidden)
  assert.equal(ui.showPhone['aria-pressed'], 'true', 'Phone is selected on first open')
  assert(ui.cameraView.hidden && ui.showCamera['aria-pressed'] === 'false')
  ui.showCamera.onclick()
  assert(!ui.cameraView.hidden && ui.phoneView.hidden && ui.showCamera['aria-pressed'] === 'true')
  assert(!imports.length && !links.length, 'opening Desk does not request a pairing code')
  ui.showMusic.onclick()
  ui.deskClose.onclick()
  desk.open()
  assert(!ui.listenView.hidden && ui.phoneView.hidden, 'reopening respects the last manual selection')
}

{
  const {ui} = stage('http://localhost:8080/?dev')
  assert(ui.phoneQr.hidden && ui.cameraQr.hidden && ui.scanHint.hidden && ui.cameraScanHint.hidden)
  assert.equal(ui.phoneUrl.href, 'http://localhost:8080/phone/?direction=stage')
}
for (const query of ['', '?dev']) for (const first of ['camera', 'phone']) {
  const {ui, page, monitor, desk, links, draw, imports} = stage('https://encorekaraoke.club/' + query)
  const wall = page.EncoreCamera
  desk.open()
  const inputs = {phone:monitor, camera:wall}
  const outgoing = {}, channels = {}
  const second = first === 'camera' ? 'phone' : 'camera'
  for (const role of [first,second]) {
    if (role === 'camera') ui.showCamera.onclick()
    else ui.showPhone.onclick()
    assert.equal(links.length, role === first ? 0 : 1)
    assert(!ui[role+'View'].hidden && !ui[role+'Qr'].hidden)
    if (role === first) assert.equal(imports.length,0)
    await ui[role+'Action'].onclick()
    const link = channels[role] = links.at(-1)
    assert.equal(link.role, role)
    assert.equal(link.wallAudio, role === 'camera')
    link.onCode('456321')
    link.onMatch('8364')
    if (role === 'camera') assert.match(ui.cameraStatus.textContent, /Start camera/)
    outgoing[role] = stream()
    link.onVideo(outgoing[role])
    const video = inputs[role].source
    assert(ui[role+'Preview'].child === video && video.srcObject === outgoing[role] && video.muted)
    assert(ui.cameraAudioControls.hidden && !ui.cameraSound.srcObject)
    if (role === 'camera' && role === first) assert(desk.enabled && !monitor.active)
  }
  assert(!desk.enabled && monitor.live && wall.live)
  assert.equal(draw().source.srcObject, outgoing.phone)
  ui.toMic.onclick()
  for (const input of [monitor,wall]) input.xrState('visible')
  wall.failed()
  assert(monitor.live && wall.live && monitor.source.srcObject === outgoing.phone)
  desk.open()
  await ui[first+'Action'].onclick()
  assert(!inputs[first].live && channels[first].closed)
  assert(!channels[second].closed && inputs[second].live)
  assert.equal(outgoing[second].track.readyState,'live')
  assert.equal(desk.enabled, first === 'phone')
  page.dispatchEvent(new Event('pagehide'))
  assert(channels[second].closed && !monitor.live && !wall.live)
  for (const {track} of Object.values(outgoing)) assert.equal(track.readyState, 'ended')
  assert.match(ui.cameraReport.textContent, /Stage camera/)
  assert.match(ui.mirrorReport.textContent, /Phone mirror/)
}

// A musical screen share feeds both displays without taking the phone slot.
// Switching displays must not restart the music or discard the current cue.
{
  const {ui, page, desk, links, monitor, draw} = stage()
  desk.open()
  ui.cueText.value = 'First line\nSecond line'
  ui.cueText.oninput()
  desk.step(1)
  ui.showCamera.onclick()
  await ui.cameraAction.onclick()
  const music = Object.assign(new EventTarget(), {
    kind:'audio', readyState:'live', stop() { this.readyState = 'ended' }
  })
  links[0].onVideo(stream([music]))
  const audio = ui.cameraSound.srcObject, wallFrame = {width:1280, height:720}
  assert(ui.cameraMonitor.checked && desk.mirrorWall && !monitor.active)
  assert(!desk.enabled && !desk.manualLyrics && ui.cueBar.hidden && ui.screenOn.disabled)
  assert.equal(draw({wallFrame}).frame, wallFrame)
  assert.equal(draw({wallFrame}).fit, monitor.wideFit)
  assert.equal(links.length, 1)
  ui.cameraMonitor.checked = false
  ui.cameraMonitor.onchange()
  assert(!desk.mirrorWall && desk.manualLyrics && !ui.cueBar.hidden && !ui.screenOn.disabled)
  assert(!draw().fit && ui.cueCount.textContent === '2 / 2')
  ui.cameraMonitor.checked = true
  ui.cameraMonitor.onchange()
  ui.showPhone.onclick()
  await ui.phoneAction.onclick()
  links[1].onVideo(stream())
  assert(!desk.mirrorWall && ui.cameraMonitor.disabled && !ui.cameraMonitorBusy.hidden)
  assert.equal(draw({wallFrame}).fit.mount, 'mic')
  monitor.stop()
  assert(desk.mirrorWall && !ui.cameraMonitor.disabled && ui.cameraMonitorBusy.hidden)
  assert.equal(draw({wallFrame}).frame, wallFrame)
  assert.equal(ui.cameraSound.srcObject, audio)
  assert(!ui.cameraSound.paused && !links[0].closed)
  page.EncoreCamera.stop()
  assert(!desk.mirrorWall && desk.manualLyrics && !draw().fit)
  assert.equal(ui.cueCount.textContent, '2 / 2')
  ui.showCamera.onclick()
  await ui.cameraAction.onclick()
  links[2].onVideo(stream())
  assert(!ui.cameraMonitor.checked && !desk.mirrorWall, 'a new camera starts on the wall alone')
  ui.cameraMonitor.checked = true
  ui.cameraMonitor.onchange()
  assert.equal(draw({wallFrame}).frame, wallFrame)
  assert(!ui.cameraSound.srcObject)
  page.EncoreCamera.stop()
}

// A wall's music must survive a hidden preview or a failed texture upload.
// A missing user gesture must leave the video playing with a visible retry.
for (const mode of ['normal', 'blocked', 'ended', 'late', 'duplicate']) {
  const {ui, page, desk, links} = stage()
  const wall = page.EncoreCamera
  desk.open()
  ui.showCamera.onclick()
  await ui.cameraAction.onclick()
  const link = links.at(-1)
  link.onMatch('8888')
  const makeAudio = () => Object.assign(new EventTarget(), {
    kind:'audio', readyState:'live', stop() { this.readyState = 'ended' }
  })
  const music = makeAudio(), input = stream(mode === 'duplicate' ? [music, makeAudio()] : [music])
  const sound = ui.cameraSound
  let rejectPlay
  const play = sound.play
  if (mode === 'blocked') sound.play = async () => { throw Error('NotAllowedError') }
  if (mode === 'late') sound.play = () => new Promise((_, reject) => { rejectPlay = reject })
  link.onVideo(input)
  if (mode === 'duplicate') {
    assert(link.closed && !wall.live && !sound.srcObject && ui.cameraAudioControls.hidden)
    assert(input.getTracks().every(t => t.readyState === 'ended'))
    continue
  }
  await new Promise(resolve => setImmediate(resolve))
  const video = ui.cameraPreview.child
  video.dispatchEvent(new Event('loadeddata'))
  assert(wall.live && video.muted && !ui.cameraAudioControls.hidden)
  assert.deepEqual(video.srcObject.getTracks(), [input.track])
  assert.deepEqual(sound.srcObject.getTracks(), [music])
  assert.equal(sound.volume, .7)
  if (mode === 'blocked') {
    assert(!ui.cameraPlay.hidden && sound.paused)
    assert.match(ui.cameraStatus.textContent, /Play audio/)
    sound.play = play
    await ui.cameraPlay.onclick()
  }
  if (mode === 'late') {
    wall.stop()
    rejectPlay(Error('Canceled'))
    await new Promise(resolve => setImmediate(resolve))
    assert(ui.cameraPlay.hidden && ui.cameraAudioControls.hidden && !sound.srcObject)
    continue
  }
  assert(!sound.paused && ui.cameraPlay.hidden)
  assert.match(ui.cameraStatus.textContent, /Video \+ audio/)
  ui.cameraVolume.value = '25'
  ui.cameraVolume.oninput()
  assert.equal(sound.volume, .25)
  assert.equal(ui.cameraLevel.textContent, '25%')
  ui.toMic.onclick()
  wall.xrState('visible')
  wall.failed()
  assert(!sound.paused && music.enabled && wall.live)
  wall.xrState('hidden')
  assert(!music.enabled)
  wall.xrState('visible')
  assert(music.enabled && sound.volume === .25)
  if (mode === 'ended') {
    music.stop()
    music.dispatchEvent(new Event('ended'))
    assert(wall.live && !sound.srcObject && ui.cameraAudioControls.hidden)
    assert(desk.mirrorWall, 'losing sound keeps the picture on both displays')
    assert.match(ui.cameraStatus.textContent, /Video only/)
  }
  if (mode === 'normal') link.onEnd('Screen disconnected')
  else wall.stop()
  assert(!wall.live && link.closed && !sound.srcObject && sound.paused && ui.cameraAudioControls.hidden)
  assert(input.getTracks().every(t => t.readyState === 'ended'))
}

async function matchedStage() {
  const s = stage('https://encorekaraoke.club/')
  s.desk.open()
  await s.ui.phoneAction.onclick()
  const link = s.links.at(-1)
  link.onCode('861473')
  link.onMatch('9264')
  return {...s, link}
}

// A matched phone may still be waiting for the screen picker when the singer enters VR.
for (const action of ['cancel', 'exit', 'video']) {
  const {ui, desk, link, monitor, draw} = await matchedStage()
  if (action === 'cancel') await ui.phoneAction.onclick()
  else {
    ui.toMic.onclick()
    assert(!desk.shown && !link.closed, 'Go to mic preserves the matched connection')
    monitor.xrState('visible')
    if (action === 'exit') monitor.stop()
  }
  const input = stream()
  link.onVideo(input)
  if (action === 'video') {
    assert(monitor.live && !link.closed && monitor.source.srcObject === input)
    assert.equal(draw().fit.mount, 'mic')
    monitor.stop()
  }
  assert(link.closed && !monitor.active && !monitor.phone.pending, action)
  assert.equal(input.track.readyState, 'ended', 'late video cannot revive a canceled pairing')
}

{
  const {ui, link, monitor, draw, advance} = await matchedStage()
  ui.cueText.value = 'Private lyric'
  ui.cueText.oninput()
  const input = stream()
  link.onVideo(input)
  const video = monitor.source
  Object.assign(video, {videoWidth: 720, videoHeight: 1600, readyState: 4, currentTime: 1})
  video.dispatchEvent(new Event('loadeddata'))
  ui.toMic.onclick()
  assert.equal(draw().source, video)
  monitor.xrState('visible')
  video.currentTime += .1
  monitor.tick()
  assert.equal(draw({failUpload:true}).source, video)
  assert(monitor.live && !link.closed && input.track.readyState === 'live', 'one failed XR upload preserves pairing')
  advance(1000)
  video.currentTime += 1
  monitor.tick()
  assert.equal(draw().source, video, 'retry the same video without re-pairing')
  assert(video.srcObject === input && !link.closed)
  monitor.stop()
  assert(link.closed && !ui.mirrorReport.hidden)
  assert.match(ui.mirrorReport.textContent, /Phone mirror/)
  assert.doesNotMatch(ui.mirrorReport.textContent, /Private lyric|861\s?473|9264/)
}

const {ui, page, monitor, desk, links, imports, draw} = stage('https://encorekaraoke.club/')
desk.open()
ui.showCues.onclick()
ui.cueText.value = 'First line\nSecond line'
ui.cueText.oninput()
desk.step(1)
ui.showPhone.onclick()
assert(!ui.phoneView.hidden && ui.lyricView.hidden && ui.listenView.hidden)
assert.equal(imports.length, 0, 'opening Phone never starts pairing')
assert.equal(links.length, 0)
assert(desk.enabled && !monitor.active && !draw().fit)

const pending = ui.phoneAction.onclick()
ui.showMusic.onclick()
await pending
assert.deepEqual(imports, ['./phone/peerjs-1.5.5.min.js','./phone/link.js?v=7'])
assert(!links.length && !monitor.phone.pending, 'cancel while loading cannot start a late connection')
ui.showPhone.onclick()
await ui.phoneAction.onclick()
const stale = links.at(-1)
stale.onCode('123456')
assert.equal(ui.phoneNumber.textContent, '123 456')
ui.deskClose.onclick()
assert(stale.closed && !monitor.active && !ui.phoneNumber.textContent)
desk.open()
ui.showPhone.onclick()
await ui.phoneAction.onclick()
const live = links.at(-1)
live.onCode('345678')
stale.onMatch('1111')
assert.equal(ui.phoneNumber.textContent, '345 678')
assert(!ui.phoneQr.hidden && !ui.phoneDigits.hidden && ui.phoneArt.hidden, 'scan even after requesting a code')
live.onMatch('2345')
assert.equal(ui.phoneNumber.textContent, '2345')
assert(ui.phoneQr.hidden && ui.scanHint.hidden, 'focus on the four-digit match')
assert(!ui.phoneDigits.hidden && desk.enabled)
const first = stream()
live.onVideo(first)
const video = monitor.source
assert(monitor.live && video.muted && video.playsInline && video.srcObject === first)
assert(ui.phoneQr.hidden && ui.phoneArt.hidden)
assert(ui.phonePreview.child === video && !ui.phonePreview.hidden && ui.phoneDigits.hidden)
assert(!desk.enabled && ui.cueBar.hidden)
const late = stream()
stale.onVideo(late)
stale.onEnd('timeout')
assert(late.track.readyState === 'ended' && monitor.source === video)
assert(!ui.perform, 'the pairing preview only positions the camera')
ui.toMic.onclick()
assert.equal(ui.perform, true, 'Go to mic starts the desktop performance')
assert(!desk.shown && monitor.live)
Object.assign(video, {videoWidth:1170, videoHeight:2532, readyState:4})
video.onresize()
const portrait = draw()
assert(portrait.source === video && portrait.fit.mount === 'mic' && portrait.fit.width < portrait.fit.height)
monitor.xrState('visible')
Object.assign(video, {videoWidth:2532, videoHeight:1170})
monitor.tick()
const landscape = draw()
assert(landscape.source === video && landscape.fit.mount === 'mic' && landscape.fit.width > landscape.fit.height)
desk.open()
ui.showPhone.onclick()
await ui.phoneAction.onclick()
assert(!ui.phoneQr.hidden && !ui.scanHint.hidden, 'ready to pair again')
assert(live.closed && video.removed && !video.srcObject && first.track.readyState === 'ended')
assert(!monitor.active && !monitor.source && desk.enabled && !ui.cueBar.hidden && !draw().fit)
assert.equal(ui.cueText.value, 'First line\nSecond line')
assert.equal(ui.cueCount.textContent, '2 / 2')

await ui.phoneAction.onclick()
const audio = {stop() { this.stopped = true }}
const mixed = stream([audio])
links.at(-1).onVideo(mixed)
assert(audio.stopped && mixed.track.readyState === 'ended' && !monitor.active)
for (const event of ['remote','ended','exit','pagehide']) {
  await ui.phoneAction.onclick()
  const link = links.at(-1), input = stream()
  link.onVideo(input)
  first.track.dispatchEvent(new Event('ended'))
  assert(monitor.live, 'a stale ended event cannot disconnect the new phone')
  if (event === 'remote') link.onEnd('Phone disconnected.')
  if (event === 'ended') input.track.dispatchEvent(new Event('ended'))
  if (event === 'exit') monitor.stop()
  if (event === 'pagehide') page.dispatchEvent(new Event('pagehide'))
  assert(link.closed && input.track.readyState === 'ended' && !monitor.active && desk.enabled)
  assert.equal(ui.cueCount.textContent, '2 / 2')
}
ui.screenOn.checked = false
ui.screenOn.onchange()
await ui.phoneAction.onclick()
links.at(-1).onVideo(stream())
assert.equal(draw().fit.mount, 'mic', 'phone display is independent of the floor screen preference')
monitor.stop()
assert(!desk.enabled && !ui.screenOn.checked && ui.cueBar.hidden)
console.log('Passed Phone and Videowall pairing, XR handoff, upload recovery, cancellation, rotation and disconnect checks')

// Reverse mode asks for a camera only after a user action, retires it
// before signaling, and ignores unexpected QR content.
{
  const {ui, page, desk, monitor, links} = stage('https://shows.example/',true,'',true,true)
  const input = stream()
  input.track.getSettings = () => ({facingMode:'environment'})
  let requests = 0
  page.navigator.mediaDevices = {async getUserMedia(options) {
    requests++
    assert.equal(options.audio,false)
    assert.equal(options.video.facingMode.ideal,'environment')
    return input
  }}
  const token = '0123456789abcdef'.repeat(2)
  page.jsQR = () => ({data:'encore-phone-v1:'+token})
  Object.assign(ui.phoneScanVideo,{readyState:2,videoWidth:640,videoHeight:480})
  desk.open()
  assert.equal(ui.phoneAction.textContent,'Scan phone QR')
  assert.equal(ui.phoneDirection.textContent,'Show stage QR instead')
  assert.equal(ui.phoneReverseUrl.href,'https://shows.example/phone/')
  assert(ui.phoneQr.hidden && !ui.phoneReverseSteps.hidden)
  assert.equal(requests,0)
  assert(ui.phoneQr.hidden && !ui.phoneReverseSteps.hidden)
  await ui.phoneAction.onclick()
  await new Promise(r => setImmediate(r))
  assert.equal(requests,1)
  assert.equal(input.track.readyState,'ended')
  assert.equal(ui.phoneScanVideo.srcObject,null)
  assert.equal(links.at(-1).reverse,true)
  assert.equal(links.at(-1).code,token)
  links.at(-1).onMatch('4981')
  assert.equal(ui.phoneNumber.textContent,'4981')
  links.at(-1).onVideo(stream())
  assert(monitor.active)
  monitor.stop()
}
{
  const {ui, page, desk, links} = stage('https://shows.example/',true,'',true,true)
  const input = stream()
  let grant
  page.navigator.mediaDevices = {getUserMedia:() => new Promise(r => grant = r)}
  desk.open()
  assert.equal(ui.phoneAction.textContent,'Scan phone QR')
  assert.equal(ui.phoneDirection.textContent,'Show stage QR instead')
  assert.equal(ui.phoneReverseUrl.href,'https://shows.example/phone/')
  assert(ui.phoneQr.hidden && !ui.phoneReverseSteps.hidden)
  const scan = ui.phoneAction.onclick()
  ui.phoneDirection.onclick()
  grant(input)
  await scan
  assert.equal(input.track.readyState,'ended')
  assert(!links.length && !ui.phoneQr.hidden)
}
{
  const {ui, page, desk, links} = stage('https://shows.example/',true,'',true,true)
  page.navigator.mediaDevices = {getUserMedia:async () => {throw Error('denied')}}
  desk.open()
  assert.equal(ui.phoneAction.textContent,'Scan phone QR')
  assert.equal(ui.phoneDirection.textContent,'Show stage QR instead')
  assert.equal(ui.phoneReverseUrl.href,'https://shows.example/phone/')
  assert(ui.phoneQr.hidden && !ui.phoneReverseSteps.hidden)
  await ui.phoneAction.onclick()
  assert.match(ui.phoneStatus.textContent,/Show stage QR instead/)
  assert(!links.length)
  ui.phoneDirection.onclick()
  assert(!ui.phoneQr.hidden)
}
// YouTube's dedicated playlist handoff keeps stage-code pairing without
// permanently changing the solo singer's default direction.
{
  const {ui, desk, monitor, links} = stage('https://shows.example/?test=youtube',true,'',true,true)
  desk.open()
  assert.equal(ui.phoneAction.textContent,'Scan phone QR')
  assert(monitor.phone.pairPlaylist('PLC77007E23FF423C6'))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(links.at(-1).playlist,'PLC77007E23FF423C6')
  assert(!links.at(-1).reverse)
  assert.equal(ui.phoneUrl.href,'https://shows.example/phone/?direction=stage')
  monitor.cancelPending()
  assert.equal(ui.phoneAction.textContent,'Scan phone QR')
  assert(ui.phoneQr.hidden&&!ui.phoneReverseSteps.hidden)
}

// Permission first can return an avatar. Stop it without decoding; select a
// physical device that becomes visible only after permission is granted.
{
  const {ui,page,desk,links} = stage('https://shows.example/',true,'',true,true)
  const avatar=stream(), physical=stream(), requests=[]
  avatar.track.label='Avatar virtual camera'
  physical.track.label='Passthrough Camera Left'
  page.navigator.mediaDevices={
    async getUserMedia(options) {
      requests.push(options)
      assert.equal(options.audio,false)
      if (requests.length===1) return avatar
      assert.equal(avatar.track.readyState,'ended','virtual camera released before selecting real camera')
      assert.equal(options.video.deviceId.exact,'physical-left')
      return physical
    },
    async enumerateDevices() {return [{kind:'videoinput',label:'Avatar virtual camera',deviceId:'avatar'},{kind:'videoinput',label:'Passthrough Camera Left',deviceId:'physical-left'}]}
  }
  const token='1234567890abcdef'.repeat(2)
  page.jsQR=()=>({data:'encore-phone-v1:'+token})
  Object.assign(ui.phoneScanVideo,{readyState:2,videoWidth:640,videoHeight:480})
  desk.open()
  await ui.phoneAction.onclick()
  await new Promise(r=>setImmediate(r))
  assert.equal(requests.length,2)
  assert.equal(links.at(-1).code,token)
  assert.equal(physical.track.readyState,'ended')
  ui.phoneAction.onclick()
}
{
  const {ui,page,desk,links} = stage('https://shows.example/',true,'',true,true)
  const avatar=stream(), requests=[]
  avatar.track.label='Avatar virtual camera'
  page.navigator.mediaDevices={
    async getUserMedia(options) {
      requests.push(options)
      if (requests.length===1) throw Object.assign(Error(),{name:'OverconstrainedError'})
      if (requests.length===2) {assert.equal(options.video,true);return avatar}
      assert.equal(options.video.facingMode.exact,'environment')
      throw Object.assign(Error(),{name:'OverconstrainedError'})
    },
    async enumerateDevices(){return [{kind:'videoinput',label:'Avatar virtual camera',deviceId:'avatar'}]}
  }
  page.jsQR=()=>assert.fail('Do not decode avatar camera')
  desk.open()
  await ui.phoneAction.onclick()
  assert.equal(avatar.track.readyState,'ended')
  assert.equal(requests.length,3)
  assert.match(ui.phoneStatus.textContent,/1 video input listed.*OverconstrainedError.*Show stage QR instead/)
  assert(!links.length && !ui.phoneScanVideo.srcObject)
}
{
  const {ui,page,desk,links} = stage('https://shows.example/',true,'',true,true)
  let requests=0
  page.navigator.mediaDevices={async getUserMedia(){requests++;throw Object.assign(Error(),{name:'NotAllowedError'})}}
  desk.open()
  await ui.phoneAction.onclick()
  assert.equal(requests,1,'never retry a denied permission')
  assert.match(ui.phoneStatus.textContent,/NotAllowedError/)
  assert(!links.length)
}

// Native QR detector is a supplement; standard decoder remains the fallback.
{
  const {ui,page,desk,links} = stage('https://shows.example/',true,'',true,true)
  const input=stream()
  input.track.getSettings=()=>({facingMode:'environment'})
  page.navigator.mediaDevices={async getUserMedia(){return input}}
  const token='a1b2c3d4e5f60718'.repeat(2)
  page.jsQR=()=>null
  page.BarcodeDetector=class { async detect(){return [{rawValue:'encore-phone-v1:'+token}]} }
  Object.assign(ui.phoneScanVideo,{readyState:2,videoWidth:1280,videoHeight:960})
  desk.open()
  await ui.phoneAction.onclick()
  await new Promise(r=>setImmediate(r))
  assert.equal(links.at(-1).code,token)
  assert.equal(input.track.readyState,'ended')
  ui.phoneAction.onclick()
}
{
  const {ui,page,desk,links} = stage('https://shows.example/',true,'',true,true)
  const input=stream(), tries=[]
  input.track.getSettings=()=>({facingMode:'environment'})
  page.navigator.mediaDevices={async getUserMedia(){return input}}
  page.jsQR=(data,w,h,options)=>{
    tries.push(options.inversionAttempts)
    if(tries.length===1) return {data:'https://example.test/'}
    return {data:'ENCORE-PHONE-V1:'+'ABCDEF0123456789'.repeat(2)}
  }
  Object.assign(ui.phoneScanVideo,{readyState:2,videoWidth:1280,videoHeight:960})
  desk.open()
  await ui.phoneAction.onclick()
  assert.match(ui.phoneStatus.textContent,/not an Encore phone pairing code/)
  assert.match(ui.phoneStatus.textContent,/other website link, 21 chars, software/)
  assert(!ui.phoneStatus.textContent.includes('example.test'),'Never display arbitrary QR contents')
  assert(!links.length)
  await new Promise(r=>setTimeout(r,300))
  assert.equal(links.at(-1).code,'abcdef0123456789'.repeat(2))
  assert.deepEqual(tries,['attemptBoth','attemptBoth'])
  assert.equal(input.track.readyState,'ended')
  ui.phoneAction.onclick()
}

// The actual paired Videowall uses incoming aspect changes automatically,
// with metadata fallback only when a source stays in its previous orientation.
{
  const {ui,page,desk,links,monitor} = stage('https://shows.example/')
  const wall = page.EncoreCamera
  desk.open();ui.showCamera.onclick();await ui.cameraAction.onclick()
  const link = links.at(-1);link.onMatch('1234');link.onVideo(stream())
  const video = wall.source
  Object.assign(video,{videoWidth:720,videoHeight:1280,readyState:4})
  link.onOrientation({angle:0,landscape:false})
  assert.equal(wall.rotation,0)
  link.onOrientation({angle:90,landscape:true})
  assert.equal(wall.rotation,90,'correct old portrait frame only after source rotates')
  Object.assign(video,{videoWidth:1280,videoHeight:720})
  video.onresize()
  assert.equal(wall.rotation,0,'no double rotation when browser updates aspect')
  link.onOrientation({angle:0,landscape:false})
  assert.equal(wall.rotation,270)
  Object.assign(video,{videoWidth:720,videoHeight:1280})
  wall.tick()
  assert.equal(wall.rotation,0)
  assert(!ui.cameraRotationControls.hidden)
  ui.cameraRotate.onclick();assert.equal(wall.rotation,90)
  ui.cameraRotate.onclick();assert.equal(wall.rotation,180)
  ui.cameraAutoRotate.onclick();assert.equal(wall.rotation,0)
  assert.equal(monitor.rotation,0,'lyrics receive no wall rotation')
  await ui.cameraAction.onclick()
  assert(ui.cameraRotationControls.hidden && !wall.live)
  link.onOrientation({angle:90,landscape:true})
  assert.equal(wall.rotation,0,'previous pairing cannot change orientation')
}
