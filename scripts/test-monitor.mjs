// Exercise the Soundcheck tab adapter without a screen picker or network.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script, createContext } from 'node:vm'

const scripts = ['lab.js','mirror.js','monitor.js','phone.js','tab.js','desk.js'].map(filename => {
  const source = readFileSync(new URL('../src/' + filename, import.meta.url), 'utf8')
  return new Script(source.replace(/\bimport\(/g, 'loadModule('), {filename})
})
function load(test, mediaDevices, site = 'https://preview.example.org/shows/', soundcheck = true) {
  const ui = {}, links = []
  const el = () => Object.assign(new EventTarget(), {
    classList: {toggle() {}}, append() {}, remove() {}, setAttribute() {}, querySelector: el, querySelectorAll: () => [],
    showModal() { this.open = true },
    close() { this.open = false; this.dispatchEvent(new Event('close')) },
    async play() {}, pause() {}
  })
  const $ = id => ui[id] ||= el()
  for (const key of ['labBtn', 'monitorTools', 'deskMirror', 'showPhone', 'showCamera', 'showYoutube', 'youtubePlayer', 'youtubeShare']) $(key).hidden = true
  const page = Object.assign(new EventTarget(), {
    clearTimeout, setTimeout, performance, URL, URLSearchParams, isSecureContext: true,
    EncoreConfig: {soundcheck}, location: new URL(site + (test.startsWith('?') ? test : test ? '?test=' + test : '')),
    document: {getElementById: $, createElement: el, querySelectorAll: () => []},
    navigator: {mediaDevices}, RTCPeerConnection: class {},
    async loadModule() {},
    EncorePhoneLink(actions) { links.push(actions); return {close() {}} }
  })
  page.window = page
  const ctx = createContext(page)
  for (const script of scripts) script.runInContext(ctx)
  let moves = 0
  const desk = page.EncoreDesk.makeDesk({
    $, go() { moves++; desk.atMic(true) }, redraw() {}, freeze() {}
  })
  return {page, ui, monitor: page.EncoreMonitor, desk, links, get moves() { return moves }}
}
const never = {getDisplayMedia() { assert.fail('Unexpected capture') }}
for (const [site, enabled] of [['file:///tmp/index.html', true], ['https://example.org/', false]]) {
  for (const name of ['?dev','share','nod','jump','phone','videowall','mixer','pa','youtube']) {
    const {page, ui} = load(name, never, site, enabled)
    assert.equal(page.EncoreTests, undefined)
    assert(ui.monitorTools.hidden && ui.deskMirror.hidden && ui.showYoutube.hidden && !ui.showYoutube.onclick)
  }
}
for (const name of ['', 'frame', 'singer', 'timed', 'unknown', 'nod', 'jump', 'dev', 'toString',
    '?dev=0', '?dev=false', '?devil', '?stage=sunset&time=dusk', '?test=', 'videowall', '?test=%76ideowall']) {
  const {page, ui, monitor, desk} = load(name, never)
  assert.equal(page.EncoreTests, undefined, name)
  assert(page.EncoreCamera.phone && !page.EncoreCamera.live)
  assert(!monitor.active && ui.labBtn.hidden && ui.monitorTools.hidden && ui.deskMirror.hidden)
  assert(!ui.showCamera.hidden && ui.showCamera.onclick && ui.cameraAction.onclick)
  assert(ui.youtubeShare.hidden && !ui.youtubeShare.onclick)
  desk.open()
  assert(!ui.phoneView.hidden && ui.cameraView.hidden && ui.phoneAction.onclick)
}
for (const [name, choice] of [['?dev', 'dev'], ['?stage=sunset&dev', 'dev'], ['?dev=1', 'dev'],
    ['original', 'original'], ['pa', 'pa'], ['mixer', 'mixer'],
    ['phone', 'phone'], ['share', 'share'], ['youtube', 'youtube']]) {
  const {page, ui, monitor, desk} = load(name, never)
  const dev = choice === 'dev', tab = choice === 'share'
  assert.equal(page.EncoreTests.choice, choice)
  assert.equal(ui.labBtn.hidden, false)
  for (const flag of ['mixer', 'pa', 'youtube']) {
    assert.equal(page.EncoreTests[flag], dev || choice === flag, name + ' ' + flag)
  }
  assert(page.EncoreCamera.phone && !ui.showCamera.hidden)
  assert.equal(ui.youtubeShare.hidden, !dev && choice !== 'youtube')
  assert.equal(monitor.active, tab)
  assert.equal(ui.monitorTools.hidden, !dev && !tab)
  assert.equal(ui.deskMirror.hidden, !dev && !tab)
  desk.open()
  assert(ui.cameraView.hidden)
  assert.equal(ui.showYoutube.hidden, !dev && choice !== 'youtube')
  if (page.EncoreTests.youtube) assert.equal(ui.youtubeView.hidden, choice !== 'youtube')
  assert.equal(ui.phoneView.hidden, tab || choice === 'youtube')
}
const unsupported = load('share', {}).ui
assert(unsupported.shareButton.hidden)
assert.match(unsupported.shareStatus.textContent, /manual lyrics/)
const fallback = load('youtube', {}).ui
assert(fallback.youtubeShare.hidden && !fallback.youtubeShare.onclick && !fallback.youtubePair.hidden)
assert.match(fallback.youtubeShareHint.textContent, /cannot share/)

let pending, count = 0
const devices = {
  getDisplayMedia(options) {
    count++
    assert.equal(options.audio, false)
    assert.equal(options.selfBrowserSurface, 'exclude')
    assert.equal(options.monitorTypeSurfaces, 'exclude')
    return new Promise((resolve,reject) => { pending = {resolve, reject, options} })
  }
}
function stream(displaySurface = 'browser') {
  const track = Object.assign(new EventTarget(), {
    kind:'video', readyState:'live', getSettings: () => ({displaySurface}), stop() { this.stopped = true }
  })
  return {track, getTracks: () => [track], getVideoTracks: () => [track]}
}
function chooseSource(surface) {
  const chosen = stream(surface)
  pending.resolve(chosen)
  return chosen.track
}
const {page, ui, monitor, desk} = load('share', devices)
const choose = ui.shareButton.onclick
assert(!desk.enabled && monitor.active && !monitor.live && ui.showPhone.hidden)
desk.open()
assert(!ui.listenView.hidden && ui.phoneView.hidden, 'dedicated tab sharing still opens Listen')
ui.deskClose.onclick()
assert.equal(count, 0)
let attempt = choose()
assert.equal(pending.options.video.displaySurface, 'browser')
pending.reject(Object.assign(new Error(), {name: 'NotAllowedError'}))
await attempt
assert(!monitor.live)
attempt = choose()
const display = chooseSource('monitor')
await attempt
assert(display.stopped && !monitor.source && ui.shareLabel.textContent === 'Tab mirror')
for (const cancel of [choose, () => monitor.stop(), () => page.dispatchEvent(new Event('pagehide'))]) {
  attempt = choose()
  await cancel()
  const late = chooseSource()
  await attempt
  assert(late.stopped && !monitor.live)
}
for (const event of ['ended','button','failed','pagehide','exit']) {
  attempt = choose()
  const track = chooseSource()
  await attempt
  const video = monitor.source
  assert(monitor.live && video.muted && video.playsInline && video.srcObject)
  assert.deepEqual([monitor.fit.width, monitor.fit.height], [1.30, .74])
  assert.notEqual(monitor.fit.mount, 'mic')
  monitor.xrState('visible')
  if (event === 'ended') track.dispatchEvent(new Event('ended'))
  if (event === 'pagehide') page.dispatchEvent(new Event('pagehide'))
  if (event === 'button') await choose()
  if (event === 'failed') monitor.failed()
  if (event === 'exit') monitor.stop()
  assert(track.stopped && !video.srcObject && !monitor.source && !monitor.live)
  assert(!ui.mirrorReport.hidden && monitor.active)
}

// Each source yields to the other only after a deliberate stop.
const main = load('?dev', devices)
assert(!main.desk.manualLyrics, 'sample lyrics leave venue selection available')
const savedLyrics = 'One line\nAnother line'
main.ui.cueText.value = savedLyrics
main.ui.cueText.oninput()
assert(main.desk.manualLyrics, 'visible custom lyrics reserve vertical flicks')
main.desk.step(1)
assert(main.desk.enabled && !main.monitor.active)
main.desk.open()
assert(!main.ui.phoneView.hidden && main.ui.listenView.hidden)
main.ui.showMusic.onclick()
const before = count, initialHint = main.ui.phoneStatus.textContent
attempt = main.ui.deskMirror.onclick()
assert(!main.desk.shown && main.ui.phoneAction.disabled)
assert.match(main.ui.phoneStatus.textContent, /Stop tab sharing/)
assert.equal(count, before + 1)
const chosen = chooseSource()
await attempt
assert.equal(main.moves, 1)
assert(!main.desk.enabled && main.monitor.active && main.ui.cueBar.hidden)
assert(!main.desk.manualLyrics, 'mirroring releases the stick for venue selection')
assert(main.ui.phoneAction.disabled)
assert.equal(main.ui.shareLabel.textContent, 'Stop sharing')
await main.ui.shareButton.onclick()
assert(chosen.stopped && !main.monitor.active && main.desk.enabled && !main.ui.cueBar.hidden)
assert(main.desk.manualLyrics, 'ending mirroring restores paging')
assert.equal(main.ui.cueText.value, savedLyrics)
assert.equal(main.ui.cueCount.textContent, '2 / 2')
assert.equal(main.ui.shareLabel.textContent, 'Tab mirror')
assert(!main.ui.phoneAction.disabled)
assert.equal(main.ui.phoneStatus.textContent, initialHint)
main.desk.open()
main.ui.showPhone.onclick()
main.ui.phoneDirection.onclick() // explicit stage QR alternate
await main.ui.phoneAction.onclick()
assert(main.ui.monitorTools.hidden && main.ui.deskMirror.hidden)
await main.ui.shareButton.onclick()
const phone = stream()
main.links[0].onVideo(phone)
assert.equal(main.monitor.fit.mount, 'mic')
assert(main.ui.monitorTools.hidden && main.ui.deskMirror.hidden)
assert(main.ui.youtubeShare.disabled)
await main.ui.youtubeShare.onclick()
await main.ui.shareButton.onclick()
assert.equal(count, before + 1, 'no concurrent capture or automatic recapture')
await main.ui.phoneAction.onclick()
assert(!main.ui.monitorTools.hidden && !main.ui.deskMirror.hidden && main.desk.enabled)
assert.equal(main.ui.cueCount.textContent, '2 / 2')
{
  const s = load('youtube', devices)
  s.desk.open()
  const sharing = s.ui.youtubeShare.onclick()
  pending.reject(Object.assign(new Error(), {name: 'NotAllowedError'}))
  await sharing
  assert(!s.monitor.active && !s.page.EncoreCamera.live && !s.ui.monitorTools.hidden)
  assert.match(s.ui.shareStatus.textContent, /picker was closed/)
  assert(!s.ui.phoneAction.disabled && !s.ui.youtubePair.disabled && s.desk.enabled)
}
// A local YouTube tab/window never needs a link or phone. Run a separate
// camera at the same time to catch routing mistakes in either direction.
for (const [test,surface] of [['youtube','window'],['?stage=sunset&dev','browser']]) {
  const s = load(test, devices), camera = s.page.EncoreCamera
  const start = count
  s.desk.open()
  s.ui.showCamera.onclick()
  await s.ui.cameraAction.onclick()
  const shot = stream()
  s.links[0].onVideo(shot)
  const wall = camera.source
  s.ui.cameraMonitor.checked = true
  s.ui.cameraMonitor.onchange()
  assert(s.desk.mirrorWall)
  s.ui.showYoutube.onclick()
  assert(!s.ui.youtubeView.hidden && !s.ui.youtubeShare.hidden && !s.ui.youtubeLink.value)
  assert.equal(count, start, 'opening YouTube never starts capture')
  const sharing = s.ui.youtubeShare.onclick()
  assert.equal(count, start + 1)
  assert.equal(pending.options.video.displaySurface, undefined, 'allow windows and tabs equally')
  assert(!s.desk.shown && s.ui.phoneAction.disabled && s.ui.youtubePair.disabled)
  const track = chooseSource(surface)
  await sharing
  assert.equal(s.links.length, 1, 'only the camera used a pairing code')
  assert(s.monitor.source.muted && s.monitor.source.srcObject.track === track)
  assert.equal(s.monitor.fit, s.monitor.wideFit)
  assert(!s.desk.mirrorWall && s.ui.cameraMonitor.disabled, 'a local tab temporarily takes priority')
  assert.equal(s.ui.youtubeShare.textContent, 'Stop sharing')
  assert(!s.ui.monitorTools.hidden && !s.desk.enabled)
  let now = 10
  s.page.performance = {now: () => now}
  const preview = s.monitor.source
  s.monitor.xrState('visible')
  s.monitor.failed()
  assert(s.monitor.live && !track.stopped && s.monitor.source.readyState === 0)
  now += 260
  s.monitor.tick()
  assert.equal(s.monitor.source, preview, 'the same stream resumes after an XR upload failure')
  for (const state of ['visible-blurred', 'visible']) {
    s.monitor.xrState(state)
    camera.xrState(state)
    assert(s.monitor.live && camera.live && camera.source === wall && wall.srcObject === shot)
  }
  if (surface === 'browser') s.monitor.stop()
  else await s.ui.youtubeShare.onclick()
  assert(track.stopped && !s.monitor.live && camera.source === wall && !shot.track.stopped)
  assert(!s.ui.youtubePair.disabled && !s.ui.phoneAction.disabled && s.desk.mirrorWall)
  assert(!s.ui.cameraMonitor.disabled && !s.desk.enabled, 'restore the wall on the monitor')
  assert.equal(count, start + 1)
  camera.stop()
  assert(shot.track.stopped && s.desk.enabled)
}
console.log('Passed tab and YouTube sharing, independent camera, cancellation, phone exclusion and lyric restoration')
