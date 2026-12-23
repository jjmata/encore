// Exercise the real mic and XR event handlers offline, without a headset or a microphone.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script, createContext } from 'node:vm'

const scripts = ['config.js', 'lab.js', 'camera.js', 'ambience.js', 'rhythm.js', 'jump.js', 'xr-mixer.js', 'walk.js'].map(filename =>
  new Script(readFileSync(new URL('../src/' + filename, import.meta.url), 'utf8'), {filename}))
const target = fields => Object.assign(new EventTarget(), fields)
const emit = (to, type, fields) => to.dispatchEvent(Object.assign(new Event(type), fields))

const settle = () => new Promise(resolve => setImmediate(resolve))
const markup = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
const mix = markup.match(/<dialog id="mix"[^>]*>([\s\S]*?)<\/dialog>/)[1]
const sliders = Object.fromEntries([...mix.matchAll(/<input id="(\w+)" type="range"([^>]*)>/g)]
  .map(([,id,attrs]) => [id, Object.fromEntries([...attrs.matchAll(/(min|max|step|value)="(\d+)"/g)]
    .map(([,key,value]) => [key,value]))]))

async function enterVR({onStage = true, muted, monitor, camera, mirrorWall = false, denyXR, micError, waitForMic, delayTracking, desktop, lyrics, search = ''} = {}) {
  let now = 0, nextFrame, requests = 0, monitoring = false
  const rhythm = [], hops = [], venues = []
  const stats = {vrEntered: 0, micEnabled: 0, vrWithMic: 0}
  const contexts = new Set()
  let lamp = 0, lastView, dusk
  const timers = new Map()
  function advance(ms) {
    now += ms
    for (const [fn, at] of timers) if (at <= now) {
      timers.delete(fn)
      fn()
    }
  }
  const track = target({enabled: true, readyState: 'live', stop() { this.readyState = 'ended' }})
  const stream = {getTracks: () => [track], getAudioTracks: () => [track]}
  const graph = {
    track(pickup) { this.pickup = pickup }, set(...mix) { this.mix = mix }, level: () => 0,
    audible(on) { monitoring = on }, cut() { monitoring = false }
  }
  const session = target({
    visibilityState: 'visible', inputSources: [],
    requestReferenceSpace: async () => target(),
    updateRenderState(state) { this.renderState = state },
    requestAnimationFrame(fn) { nextFrame = fn }
  })
  const gl = {
    getContextAttributes: () => ({xrCompatible: true}),
    bindFramebuffer() {}, enable() {}, disable() {}, viewport() {}, scissor() {}
  }
  const ui = {}
  const page = target({
    console, AbortController, URL, URLSearchParams, location: new URL('https://stage.example/game/' + search), innerWidth: 900, innerHeight: 600, devicePixelRatio: 1,
    performance: {now: () => now}, matchMedia: () => ({matches: false}),
    requestAnimationFrame() {}, cancelAnimationFrame() {},
    setTimeout(fn, ms) { timers.set(fn, now + ms); return fn },
    clearTimeout: fn => timers.delete(fn),
    document: target({
      querySelectorAll: () => [],
      getElementById(id) {
        return ui[id] ||= target({...sliders[id], children: id==='views' ? Array.from({length:4},()=>target({setAttribute(){}})) : [],
          showModal() { this.open = true }, close() { this.open = false }, style: {}, firstElementChild: {style: {}},
          getContext: () => gl, setAttribute() {}, querySelectorAll: () => [], querySelector() { return this.firstElementChild }})
      }
    }),
    navigator: {
      xr: {
        isSessionSupported: async () => true,
        async requestSession() {
          if (denyXR) throw Object.assign(new Error(), {name: 'NotAllowedError'})
          return session
        }
      },
      mediaDevices: {async getUserMedia() {
        requests++
        if (micError) throw Object.assign(new Error(), {name: micError})
        if (waitForMic) await waitForMic
        return stream
      }}
    },
    Image: class { set src(url) { this.onload() } },
    AudioContext: class {
      constructor() { contexts.add(this); this.state = 'suspended' }
      async resume() { this.state = 'running' }
      async close() { contexts.delete(this); this.state = 'closed' }
    },
    XRWebGLLayer: class { getViewport() { return {x: 0, y: 0, width: 100, height: 100} } },
    createEncore: () => ({
      moods: [Array(3).fill([0, 0, 0])], render(vp, eye) { lastView = {vp, eye} }, setMic(value) { lamp = value },
      setVenue(venue, value) { venues.push(venue); dusk = value },
      setDusk(value) { assert(value >= 0 && value <= 1); dusk = value },
      jumpCrowd: {reset() {}, cue(time, x, z) { hops.push({time, x, z}) }},
      setRhythm(beat, strength) { rhythm.push({beat, strength}) }
    }),
    EncoreStats: {
      micEnabled() { stats.micEnabled++ },
      vrEntered() { stats.vrEntered++ },
      vrWithMic() { stats.vrWithMic++ }
    },
    EncoreDesk: {makeDesk: () => ({
      atMic() {}, mirrorWall, paint(gl, vp, eye, frame) { if (mirrorWall) camera.displayed = frame },
      restore() {}, enabled: !!lyrics, manualLyrics: !!lyrics, step(n) { lyrics?.push(n) },
      open() { ui.deskOpens = (ui.deskOpens || 0) + 1 }
    })}
  })
  if (monitor) page.EncoreMonitor = monitor
  if (camera) {
    page.EncoreCamera = camera
    page.createEncoreWall = () => camera.renderer
  }
  page.window = page
  const context = createContext(page)
  for (const script of scripts) await script.runInContext(context)
  // Keep the real spatial pickup, substituting only the Web Audio graph.
  page.EncorePA.mixGraph = () => { monitoring = true; return graph }
  assert.equal(requests, 0, 'page load never opens the mic')
  if (onStage) {
    ui.views.children[1].onclick()
    await settle()
    assert.equal(requests, 1, 'stepping onto the desktop stage starts capture')
  }
  await desktop?.(page, ui, {requests: () => requests, check, graph, advance})
  if (muted) ui.micMute.onclick()
  await ui.vr.onclick()

  const matrix = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,1.63,0,1]
  const transform = {matrix, position: {x: 0, y: 1.63, z: 0}, inverse: {matrix}}
  const pose = {transform, views: [{transform, projectionMatrix: matrix}]}
  function draw(tracked = true, pitch = 0, height = 1.63, emulated = false) {
    matrix[13] = transform.position.y = height
    pose.emulatedPosition = emulated
    matrix[9] = -Math.sin(pitch)
    matrix[6] = -matrix[9]
    matrix[5] = matrix[10] = Math.cos(pitch)
    advance(16)
    nextFrame(now, {session, getViewerPose: () => tracked ? pose : null})
  }
  function visible(state) {
    session.visibilityState = state
    emit(session, 'visibilitychange')
  }
  function check(on) {
    assert.equal(track.readyState, 'live')
    assert.equal(track.enabled, on, 'microphone track')
    assert.equal(monitoring, on, 'PA monitor')
    assert.equal(lamp, on && !track.muted ? 1 : -1, 'on-stand mic status')
  }
  function stopped() {
    assert.equal(track.readyState, 'ended')
    assert.equal(monitoring, false)
    assert.equal(lamp, 0, 'unpowered mic has no indicator')
    assert.equal(requests, 1, 'no automatic mic reacquisition')
  }
  if (delayTracking) {
    await settle()
    assert.equal(requests, 0, 'no mic before the first XR frame')
    visible('visible-blurred')
    draw()
    await settle()
    assert.equal(requests, 0, 'wait for XR focus')
    visible('visible')
    draw(false)
    await settle()
    assert.equal(requests, 0, 'wait for valid tracking')
  }
  if (!denyXR) {
    draw()
    if (onStage) check(!muted)
    else {
      // A permission prompt must not hold up the XR render loop.
      await settle()
      draw()
      await settle()
    }
  }
  function off() {
    assert.equal(monitoring, false)
    assert.equal(lamp, 0)
    assert.equal(stats.micEnabled, 0)
    assert.equal(stats.vrWithMic, 0)
  }
  return {draw, visible, rhythm, hops, venues, dusk: () => dusk, check, stopped, off, session, track, page, ui, stats, contexts, graph, view: () => lastView, requests: () => requests}
}

assert.deepEqual(Object.keys(sliders), ['level', 'echo', 'echoDelay'])
assert.equal((mix.match(/<button /g) || []).length, 1, 'close is the only button in mic settings')
assert.doesNotMatch(markup, /micToggle|micCut|Enable mic|Turn off mic/i)
{
  const desktop = async (page, ui, {requests, check, graph}) => {
    ui.voice.onclick()
    assert(ui.mix.open)
    ui.level.value = '47'
    ui.echo.value = '25'
    ui.echoDelay.value = '5'
    ui.echoDelay.oninput()
    ui.mixClose.onclick()
    assert.equal(requests(), 0, 'settings alone never start the mic')
    emit(page, 'keydown', {code:'Digit3'})
    await settle()
    check(true)
    assert.deepEqual(graph.mix, [47,25,5])
    const pressV = (shiftKey = false) => emit(page, 'keydown', {code:'KeyV', shiftKey})
    pressV()
    assert(ui.mix.open)
    pressV()
    assert(!ui.mix.open)
    check(true)
    ui.micMute.onclick()
    check(false)
    ui.voice.onclick()
    ui.echoDelay.value = '0'
    ui.echoDelay.oninput()
    ui.mixClose.onclick()
    assert.deepEqual(graph.mix, [47,25,0])
    check(false)
    ui.views.children[1].onclick()
    check(false)
    pressV(true)
    check(true)
    page.document.hidden = true
    emit(page.document, 'visibilitychange')
    check(false)
    page.document.hidden = false
    emit(page.document, 'visibilitychange')
    check(true)
    assert.equal(requests(), 1, 'view, mixer and mute controls reuse the mic')
  }
  const {session, check, requests} = await enterVR({onStage:false, desktop})
  check(true)
  assert.equal(requests(),1,'the same mic continues in VR')
  emit(session,'end')
}
{
  // Entering VR while the desktop prompt is open must neither cancel it nor prompt twice.
  let grant
  const waitForMic = new Promise(resolve => { grant = resolve })
  const desktop = (page,ui) => {
    ui.views.children[1].onclick()
    ui.voice.onclick()
    ui.mixClose.onclick()
  }
  const {session, check, draw, requests, visible} = await enterVR({onStage:false,desktop,waitForMic})
  const inputSource = {handedness:'right'}
  emit(session,'squeezestart',{inputSource})
  emit(session,'squeezeend',{inputSource})
  grant()
  await settle()
  draw()
  check(false)
  visible('hidden')
  visible('visible')
  draw()
  check(false)
  emit(session,'squeezestart',{inputSource})
  draw()
  check(true)
  assert.equal(requests(),1)
  emit(session,'end')
}
for (const onStage of [false, true]) {
  const {ui, graph, requests, check, session} = await enterVR({onStage})
  assert.deepEqual(graph.mix, [62, 36, 22])
  for (const ms of [0, 1, 22, 6]) {
    ui.echoDelay.value = String(ms)
    ui.echoDelay.oninput()
    assert.deepEqual(graph.mix, [62, 36, ms])
    assert.equal(ui.echoDelayVal.textContent, ms ? ms + ' ms' : '0 ms · Direct')
    assert.equal(requests(), 1, 'no mic restart on delay changes')
    check(true)
  }
  emit(session, 'end')
}

// A muted performer can lead the same crowd with both pitch and height.
// Keep nodding through each hop, including while the switcher has input focus.
{
  const {draw, visible, session, rhythm, hops, check, ui} = await enterVR({muted: true})
  let frame = 0
  function nod(rise = 0, emulated = false) {
    const pitch = -.06 * Math.cos(frame++ * .016 * Math.PI * 4) // 120 BPM
    draw(true, pitch, 1.63 + rise, emulated)
  }
  for (let i = 0; i < 250; i++) nod()
  assert.equal(rhythm.at(-1).strength, 1)
  assert.equal(hops.length, 0, 'nodding alone never triggers a hop')
  function hop(emulated = false) {
    const beat = rhythm.at(-1).beat
    for (let i = 0; i < 90; i++) {
      const t = i * .016 - .8
      nod(Math.max(0, 4.905 * t * (.32-t)), emulated)
      assert.equal(rhythm.at(-1).strength, 1, 'a hop never interrupts steady nods')
    }
    assert(Math.abs(rhythm.at(-1).beat - beat - 90 * .016 * 2) < .1, 'the beat keeps advancing at 120 BPM')
    check(false)
  }
  hop(true)
  assert.equal(hops.length, 0, 'ignore emulated headset height')
  hop()
  assert.equal(hops.length, 1)
  visible('visible-blurred')
  hop()
  assert.equal(hops.length, 2)
  for (let i = 0; i < 180; i++) draw(false)
  assert.equal(rhythm.at(-1).strength, 0, 'the crowd settles after tracking loss')
  emit(session, 'end')
  assert.match(ui.xrReport.textContent, /Last nod tempo (119|120|121) BPM/)
  assert.match(ui.xrReport.textContent, /Jumps detected 2/)
}

const right = {handedness: 'right'}
const left = {handedness: 'left'}
const start = (session, inputSource = right) => emit(session, 'squeezestart', {inputSource})
const end = (session, inputSource = right) => emit(session, 'squeezeend', {inputSource})
function height(page, stepsBelowTop) {
  const {mic} = page.EncoreCam
  const drop = stepsBelowTop * .1524
  assert(Math.abs(mic.drop - drop) < 1e-6, 'six inches per height step')
  assert(Math.abs(mic.center[1] - (1.5 + mic.ball * Math.sin(mic.slope) - drop)) < 1e-6,
    'the pickup follows the capsule')
}
{
  const desktop = (page, ui) => {
    assert.equal(ui.venueName.textContent, 'Sunset')
    assert.match(ui.venue.title, /Bloom/)
    emit(page, 'keydown', {code: 'KeyT'})
    emit(page, 'keydown', {code: 'KeyT', repeat: true})
    assert.equal(ui.venueName.textContent, 'Bloom')
    ui.venue.onclick()
    assert.equal(ui.venueName.textContent, 'Sunset')
    ui.arena.onwebglcontextlost({preventDefault() {}})
    ui.arena.onwebglcontextrestored()
  }
  const {venues, session} = await enterVR({search:'?test=phone&stage=sunset', onStage:false, desktop})
  assert.deepEqual(venues, ['sunset', 'bloom', 'sunset', 'sunset'], 'context restoration retains the selected venue')
  emit(session, 'end')
}
{
  const {draw, session, venues, dusk} = await enterVR({search:'?stage=sunset'})
  assert.equal(dusk(), 0)
  const axes = [0, 0, 0, 0]
  session.inputSources = [{handedness:'right', gamepad:{mapping:'xr-standard', buttons:[{}, {}, {}, {}], axes}}]
  function frames(count, y = 0) {
    axes[3] = y
    for (let i = 0; i < count; i++) draw()
  }
  // Each tracked frame advances 16 ms before processing the stick.
  const half = 90000 / 16
  frames(half - 1)
  frames(1, 1)
  const midpoint = dusk()
  assert(Math.abs(midpoint - .5) < 1e-9, '90 active seconds to midpoint')
  frames(125)
  frames(1, -1)
  assert.equal(dusk(), midpoint, 'time in Bloom does not count')
  frames(half - 1)
  assert(dusk() < 1, 'still transitioning one frame before 180 active seconds')
  draw()
  assert.equal(dusk(), 1, 'dusk reached after 180 active seconds')
  frames(125)
  assert.equal(dusk(), 1, 'dusk stays at full strength')
  frames(1, 1)
  frames(125)
  frames(1, -1)
  frames(125)
  assert.deepEqual(venues, ['sunset', 'bloom', 'sunset', 'bloom', 'sunset'])
  assert.equal(dusk(), 1, 'returning from Bloom never restarts the sunset')
  emit(session, 'end')
}
{
  const {session, venues, draw, dusk} = await enterVR({search:'?stage=sunset&time=dusk'})
  assert.deepEqual(venues, ['sunset'])
  assert.equal(dusk(), 1, 'the dusk link starts at the end of the transition')
  draw()
  assert.equal(dusk(), 1)
  emit(session, 'end')
}
{
  // A stick click on the public stage must never capture the next venue gesture.
  for (const search of ['', '?test=original', '?test=pa', '?test=videowall', '?test=unknown']) {
    const {session, draw, graph, venues} = await enterVR({search})
    const stick = {pressed: false}, axes = [0, 0, 0, 0]
    session.inputSources = [{handedness: 'right', gamepad: {mapping: 'xr-standard', buttons: [{}, {}, {}, stick], axes}}]
    draw()
    stick.pressed = true
    draw()
    stick.pressed = false
    draw()
    axes[3] = -1
    draw()
    assert.deepEqual(venues, ['bloom', 'sunset'], search)
    assert.deepEqual(graph.mix, [62, 36, search === '?test=pa' ? 6 : 22])
    emit(session, 'end')
  }
}
{
  // Exercise the right stick with a paired phone, including the transition
  // between the mic mixer and regular stage controls.
  let stops = 0
  const monitor = {active:true, live:true, fit:{mount:'mic'}, stop() { stops++ }}
  const {page, ui, session, draw, venues, view, visible, requests, check} = await enterVR({monitor, search:'?test=mixer'})
  const click = {pressed:false}, axes = [0, 0, 0, 0]
  const pad = {handedness:'right', gamepad:{mapping:'xr-standard', buttons:[{}, {}, {}, click], axes}}
  session.inputSources = [pad]
  function sample(x = 0, y = 0, pressed = false) {
    axes[2] = x; axes[3] = y; click.pressed = pressed
    draw()
  }
  sample(0, -1) // already deflected when the controller connects
  sample()
  sample(0, 0, true)
  sample()
  sample(0, -1)
  sample(0, -1, true)
  sample(0, -1)
  sample()
  assert.deepEqual(venues, ['bloom'], 'mixer and release do not change the venue')
  const facing = view()
  start(session, left)
  end(session, left)
  sample(.2, -1)
  sample(0, -1)
  sample(0, 1)
  sample(1, 0)
  assert.deepEqual(venues, ['bloom', 'sunset'], 'one gesture, even when crossing axes')
  assert.equal(ui.venueName.textContent, 'Sunset')
  assert.deepEqual(view(), facing, 'no snap or relocation at the mic')
  height(page, 1)
  check(true)
  sample()
  sample(1, .4)
  sample(0, 1)
  assert.deepEqual(venues, ['bloom', 'sunset'], 'a turn cannot also switch venues')
  const turned = view()
  assert.notDeepEqual(turned, facing)
  sample()
  visible('visible-blurred')
  sample(0, 1)
  visible('visible')
  sample(0, 1)
  assert.equal(ui.venueName.textContent, 'Sunset', 'wait for center on refocus')
  sample()
  start(session)
  end(session)
  sample(0, 1)
  assert.deepEqual(venues, ['bloom', 'sunset', 'bloom'])
  assert.deepEqual(view(), turned, 'keep the user’s heading')
  check(false)
  assert.equal(requests(), 1)
  assert.equal(stops, 0, 'pairing survived both switches')
  emit(session, 'end')
  assert.equal(stops, 1)
}
{
  // Simulate Quest stick input and check the values reaching the PA.
  const lyrics = []
  const {page, ui, session, draw, view, graph, requests, check, visible, venues} = await enterVR({onStage: false, lyrics, search: '?dev'})
  const stick = {pressed: false, value: 0}
  const axes = [0, 0, 0, 0]
  const pad = {handedness: 'right', gamepad: {mapping: 'xr-standard', buttons: [{}, {}, {}, stick], axes}}
  session.inputSources = [pad]
  function sample(x = 0, y = 0, click = false) {
    axes[2] = x
    axes[3] = y
    stick.pressed = click
    stick.value = Number(click)
    draw()
  }
  function flick(x, y) {
    sample(x, y)
    sample()
  }
  sample(0, 0, true) // Stick already pressed when the controller connects.
  sample()
  flick(0, 1)
  assert.deepEqual(lyrics, [1], 'held stick on connection does not open the mixer')
  const facing = view()
  for (let i = 0; i < 6; i++) sample(0, 0, true)
  sample()
  flick(1, 0)
  assert.deepEqual(graph.mix, [63, 36, 6], 'one sustained click opens once, one nudge changes one point')
  assert.deepEqual(view(), facing, 'changing PA level does not turn the stage')
  flick(0, 1)
  flick(-1, 0)
  assert.deepEqual(graph.mix, [63, 35, 6])
  check(true)
  start(session, pad)
  end(session, pad)
  start(session, left)
  end(session, left)
  height(page, 1)
  check(false)
  flick(0, 1)
  flick(1, 0)
  assert.deepEqual(graph.mix, [63, 35, 7], 'mixing remains available while muted')
  for (let i = 0; i < 120; i++) sample(-1, 0)
  sample()
  assert.deepEqual(graph.mix, [63, 35, 0], 'hold repeats, stopping at direct voice')
  assert.equal(ui.echoDelayVal.textContent, '0 ms · Direct')
  flick(0, -1)
  flick(1, 0)
  assert.deepEqual(graph.mix, [63, 36, 0])
  check(false)
  start(session, pad)
  end(session, pad)
  check(true)
  assert.deepEqual(lyrics, [1], 'selecting sliders does not page lyrics')
  sample(0, 1, true)
  sample(0, 1)
  sample(0, 1)
  assert.deepEqual(lyrics, [1], 'closing with a deflected stick waits for center')
  sample()
  flick(0, -1)
  assert.deepEqual(lyrics, [1, -1], 'paging resumes on the next fresh stick gesture')
  flick(1, 0)
  assert.notDeepEqual(view(), facing, 'snap turning resumes after closing')
  assert.deepEqual(graph.mix, [63, 36, 0])
  // Losing focus closes the mixer. Holding a deflected stick through
  // refocus must neither edit a slider nor unexpectedly advance lyrics.
  sample(0, 0, true)
  sample()
  visible('visible-blurred')
  sample(0, 1, true)
  check(false)
  visible('visible')
  sample(0, 1, true)
  sample(0, 1)
  sample()
  check(true)
  assert.deepEqual(lyrics, [1, -1])
  flick(0, 1)
  assert.deepEqual(lyrics, [1, -1, 1])
  assert.deepEqual(venues, ['bloom'], 'manual lyrics own vertical flicks')
  assert.equal(requests(), 1, 'mixing and both grips share the running mic')
  emit(session, 'end')
  assert.deepEqual([ui.level.value, ui.echo.value, ui.echoDelay.value].map(Number), [63, 36, 0],
    'desktop settings retain the in-headset mix')
}
{
  const {page, session, draw, check, visible, requests, graph} = await enterVR()
  height(page, 0)
  const top = graph.pickup
  start(session, left)
  start(session, left)
  draw()
  height(page, 1)
  assert(graph.pickup.gain < top.gain, 'lowering the mic moves it away from a tall singer')
  draw(true, 0, 1.63 - .1524)
  assert(Math.abs(graph.pickup.gain - top.gain) < 1e-6, 'a shorter singer gets the same pickup')
  check(true)
  start(session)
  end(session)
  end(session, left)
  height(page, 1)
  check(false)
  start(session, left)
  end(session, left)
  height(page, 2)
  check(false)
  visible('visible-blurred')
  start(session, left)
  end(session, left)
  visible('visible')
  draw()
  height(page, 2)
  for (const step of [3, 4, 0]) {
    start(session, left)
    end(session, left)
    height(page, step)
    check(false)
  }
  assert.equal(requests(), 1, 'changing height reuses the current mic')
  emit(session, 'end')
}
{
  const {draw, visible, check, stopped, session, track, ui} = await enterVR()
  visible('visible-blurred')
  draw(false)
  check(false)
  start(session)
  visible('visible')
  draw()
  check(true)
  draw(false)
  draw(false)
  check(false)
  draw()
  check(true)
  start(session)
  start(session)
  end(session)
  check(false)
  visible('visible-blurred')
  draw(false)
  visible('visible')
  draw()
  check(false) // Manual mute survives restoring focus and tracking.
  start(session)
  end(session)
  check(true)
  track.muted = true
  emit(track, 'mute')
  check(true)
  track.muted = false
  emit(track, 'unmute')
  check(true)
  visible('hidden')
  check(false)
  visible('visible')
  draw(false)
  check(false)
  draw()
  check(true)
  emit(session, 'end')
  stopped()
  const report = ui.focusReport.textContent
  assert.match(report, /Right grip toggles 2 · Focus losses 2 · Tracking gaps 2/)
  assert.match(report, /Encore mic pauses 3/)
  assert.match(report, /Device mutes 1/)
}
{
  const {draw, session, check, visible, ui} = await enterVR()
  const button = {pressed: false, value: 0}
  const pad = {handedness: 'right', gamepad: {mapping: 'xr-standard', buttons: [{pressed: true}, button]}}
  session.inputSources = [pad]
  function analog(value) {
    button.value = value
    button.pressed = value >= .9
    draw()
  }
  analog(1) // Already held on controller connection.
  check(true)
  analog(0)
  check(true) // The index trigger never mutes.
  analog(.82)
  check(false)
  analog(.55)
  analog(.95)
  start(session, pad) // Delayed squeeze event after the physical press.
  check(false)
  end(session, pad)
  analog(1)
  check(false)
  analog(0)
  start(session, pad) // Event before button data.
  check(true)
  draw()
  analog(1)
  draw()
  check(true)
  analog(0)
  end(session, pad)
  analog(1) // Button only.
  check(false)
  visible('visible-blurred')
  visible('visible')
  draw()
  check(false)
  analog(0)
  analog(1)
  check(true)
  analog(0)
  start(session, pad)
  check(false)
  analog(0)
  analog(0) // No squeezeend delivered. Neutral readings re-arm the button.
  start(session, pad)
  check(true)
  end(session, pad)
  emit(session, 'end')
  assert.match(ui.focusReport.textContent, /Right grip toggles 6/)
}
{
  const {session, check, stopped, draw, requests, stats} = await enterVR({onStage: false})
  assert.equal(requests(), 1, 'entering VR starts the mic automatically')
  check(true)
  start(session)
  end(session)
  draw()
  check(false)
  start(session)
  end(session)
  draw()
  check(true)
  assert.equal(requests(), 1, 'right grip toggles without opening a second stream')
  assert.deepEqual(stats, {vrEntered: 1, micEnabled: 1, vrWithMic: 1})
  emit(session, 'end')
  stopped()
}
{
  const {session, check, draw, requests, stats} = await enterVR({muted: true})
  check(false)
  assert.equal(stats.vrWithMic, 0, 'a pre-muted mic stays muted on entry')
  start(session)
  end(session)
  draw()
  check(true)
  assert.equal(requests(), 1, 'reuse the desktop microphone')
  assert.deepEqual(stats, {vrEntered: 1, micEnabled: 1, vrWithMic: 1})
  emit(session, 'end')
}
{
  const {check, requests, session} = await enterVR({onStage: false, delayTracking: true})
  assert.equal(requests(), 1, 'capture starts with focused tracking')
  check(true)
  emit(session, 'end')
}
{
  const {requests, off, stats, contexts} = await enterVR({onStage: false, denyXR: true})
  await settle()
  assert.equal(requests(), 0, 'no capture when VR entry fails')
  assert.equal(contexts.size, 0, 'failed VR entry releases any prepared audio context')
  assert.equal(stats.vrEntered, 0)
  off()
}
for (const micError of ['NotAllowedError', 'NotFoundError']) {
  const {draw, visible, requests, session, stats, off, contexts, page} = await enterVR({onStage: false, micError})
  assert.equal(stats.vrEntered, 1, 'VR still works without a microphone')
  visible('visible-blurred')
  visible('visible')
  draw()
  start(session)
  end(session)
  start(session, left)
  end(session, left)
  draw()
  height(page, 1)
  await settle()
  assert.equal(requests(), 1, 'refocusing and squeezing do not retry a failed request')
  off()
  assert.equal(contexts.size, 0, 'a failed microphone request releases the audio context')
  emit(session, 'end')
}
for (const action of ['end', 'hidden', 'grip', 'visible-blurred']) {
  let grant
  const waitForMic = new Promise(resolve => { grant = resolve })
  const {session, off, visible, draw, check, stopped, requests, stats, contexts} =
    await enterVR({onStage: false, waitForMic})
  assert.equal(requests(), 1)
  assert.equal(stats.vrEntered, 1, 'VR renders while permission is pending')
  off()
  if (action === 'end') emit(session, 'end')
  else if (action === 'grip') {
    start(session)
    end(session)
  } else visible(action)
  grant()
  await settle()
  if (action === 'end') {
    off()
  } else {
    // A late grant cannot undo a grip mute or bypass the focus gate.
    check(false)
    draw()
    check(false)
    assert.equal(stats.vrWithMic, 0)
    if (action === 'grip') {
      start(session)
      end(session)
    } else {
      visible('visible')
      draw(false)
      check(false)
    }
    draw()
    check(true)
    assert.equal(stats.vrWithMic, 1)
    emit(session, 'end')
  }
  stopped()
  assert.equal(contexts.size, 0)
}
{
  // Launching the stage can offer pairing, but cannot start capture or interrupt a player.
  const launches = {production: '', shortcut: '?test=phone', retiredCameraShortcut: '?test=videowall', youtube: '?test=youtube',
    share: '?test=share', original: '?test=original', mixer: '?test=mixer', pa: '?test=pa'}
  for (const scenario of ['idle', 'click', 'manual', 'settings', 'hidden', 'unsupported', ...Object.keys(launches)]) {
    const search = launches[scenario] ?? '?dev'
    const monitor = {phone: scenario !== 'unsupported'}
    const desktop = (page, ui, {advance, requests}) => {
      if (scenario === 'click') emit(page, 'pointerdown')
      if (scenario === 'manual') emit(page, 'keydown', {code:'KeyB'})
      if (scenario === 'settings') ui.voice.onclick()
      if (scenario === 'hidden') page.document.hidden = true
      advance(0)
      const early = ['shortcut', 'youtube', 'manual'].includes(scenario)
      assert.equal(ui.deskOpens || 0, Number(early), scenario)
      advance(2999)
      assert.equal(ui.deskOpens || 0, Number(early), scenario)
      advance(1)
      const expected = Number(early || scenario === 'idle')
      assert.equal(ui.deskOpens || 0, expected, scenario)
      advance(3000)
      assert.equal(ui.deskOpens || 0, expected, 'no second prompt')
      assert.equal(requests(), 0, 'the pairing prompt never requests a mic')
    }
    await enterVR({onStage:false, denyXR:true, search, monitor, desktop})
  }
  const {draw, session, ui} = await enterVR({onStage:false, search:'?dev', monitor:{phone:{}}})
  for (let i = 0; i < 190; i++) draw()
  assert(!ui.deskOpens, 'no pairing prompt after entering VR')
  emit(session, 'end')
}
{
  // A paired phone changes the view without opening the mic twice.
  const monitor = {active: true, live: true, fit: {mount: 'mic'}}
  const {page, session, draw, requests, stats, check, view} = await enterVR({onStage: false, monitor})
  const current = view()
  assert.deepEqual(Array.from(current.eye), Array.from(page.EncoreCam.startCamera(1).eye),
    'phone mode begins at the mic')
  monitor.active = monitor.live = false
  monitor.invalidate()
  draw()
  assert.deepEqual(view(), current, 'disconnecting does not move the singer')
  start(session)
  end(session)
  start(session, left)
  end(session, left)
  draw()
  height(page, 1)
  assert.equal(requests(), 1, 'pairing and controller actions use the same mic')
  assert.deepEqual(stats, {vrEntered: 1, micEnabled: 1, vrWithMic: 1})
  check(false)
  emit(session, 'end')
}
{
  let stops = 0
  const monitor = {active: false, live: false, stop() { stops++ }}
  const {session} = await enterVR({onStage: false, monitor})
  emit(session, 'end')
  assert.equal(stops, 1, 'exit also clears a pending pairing')
}
{
  const desktop = page => {
    emit(page, 'keydown', {code: 'KeyG'})
    emit(page, 'keydown', {code: 'KeyG', repeat: true})
    emit(page, 'keyup', {code: 'KeyG'})
    height(page, 1)
  }
  const {page, session} = await enterVR({onStage: false, desktop})
  height(page, 1)
  emit(session, 'end')
}
{
  // Sharing a phone leaves the grip dedicated to height.
  const monitor = {active: true, live: true, fit: {mount: 'mic'}}
  const {page, session, draw, check, visible} = await enterVR({monitor})
  const grip = {pressed: true, value: 1}, stick = {pressed: false, value: 0}
  const pad = {handedness: 'left', gamepad: {
    mapping: 'xr-standard', buttons: [{}, grip, {}, stick], axes: [0, 0, 0, 0]
  }}
  session.inputSources = [pad]
  function press(button, down) {
    button.pressed = down
    button.value = Number(down)
    draw()
  }
  draw()
  height(page, 0) // Grip held at connection.
  press(grip, false)
  press(grip, true)
  start(session, pad) // Duplicate event after the gamepad reading.
  draw()
  height(page, 1)
  visible('visible-blurred')
  visible('visible')
  draw()
  height(page, 1)
  press(grip, false)
  end(session, pad)
  start(session, pad) // The event can also arrive before the gamepad reading.
  draw()
  press(grip, true)
  height(page, 2)
  press(grip, false)
  end(session, pad)
  for (const step of [3, 4, 0]) {
    press(grip, true) // Button-only fallback.
    press(grip, false)
    height(page, step)
  }
  press(stick, true)
  press(stick, false)
  height(page, 0)
  assert(monitor.live)
  check(true)
  emit(session, 'end')
}
for (const venue of ['bloom', 'sunset']) {
  // A desktop close-up should not turn the singer away from the mic in VR.
  const monitor = {active:false, live:false, wideFit:{x:-.94,y:.94,z:-8.33}}
  const camera = {
    live:true, tick(){}, xrState(){}, stop(){},
    renderer:{
      frame:{width:1280,height:720},
      render(vp, eye, source, uploaded, colors, venue, rotation, mirror) { camera.mirrored = mirror }
    }
  }
  const {page, view, session, requests} = await enterVR({monitor,camera,mirrorWall:true,search:'?stage='+venue})
  const start = page.EncoreCam.startCamera(1)
  assert(Math.abs(view().vp[0]-Math.cos(start.yaw)) < 1e-6, 'use the venue heading on entry')
  assert.equal(camera.mirrored, true)
  assert.equal(camera.displayed, camera.renderer.frame, 'pass the uploaded wall frame to the monitor in VR')
  assert.equal(requests(),1)
  emit(session, 'end')
}
for (const venue of ['bloom', 'sunset']) {
  // The rear screen cannot take over the phone display or microphone.
  const events = [], marker = {}, source = {}
  const monitor = {live:true, active:true, fit:{mount:'mic'}, tick(){events.push('lyrics')}, stop(){events.push('phone stopped')}}
  const camera = {
    live:true, source,
    tick(){events.push('camera')},
    xrState(state){events.push(state)},
    stop(){this.live=false;this.changed();events.push('camera stopped')},
    failed(){events.push('retry')},
    onUpload(){events.push('upload')},
    renderer:{
      render(vp,eye,picture,uploaded,colors,activeVenue){
        assert.equal(activeVenue,venue)
        assert.equal(picture,source)
        assert.equal(colors.length,3)
        if (marker.fail) return false
        uploaded()
      },
      dispose(){events.push('released')}
    }
  }
  const {session, visible, draw, requests, check} = await enterVR({monitor,camera,search:venue==='sunset'?'?stage=sunset':''})
  assert.deepEqual(events.splice(0),['visible','lyrics','camera','upload'])
  marker.fail=true
  draw()
  assert.deepEqual(events.splice(0),['lyrics','camera','retry'])
  marker.fail=false
  visible('hidden')
  draw()
  visible('visible')
  draw()
  assert.deepEqual(events.splice(0),['hidden','visible','lyrics','camera','upload'])
  check(true)
  assert.equal(requests(),1)
  emit(session, 'end')
  assert.deepEqual(events,['phone stopped','released','camera stopped'])
}
{
  // Quest can change XR visibility without delivering a frame in between.
  const events = []
  const monitor = {
    active: true, live: true,
    xrState(state) { events.push(state) },
    tick() { events.push('tick') },
    stop() { events.push('stop') }
  }
  const {draw, session, visible, check, stopped} = await enterVR({monitor})
  assert.deepEqual(events.splice(0), ['visible', 'tick'])
  check(true)
  visible('visible-blurred')
  check(false)
  draw()
  draw(false) // The mirror can receive frames even while head tracking is lost.
  visible('visible')
  draw()
  check(true)
  assert.deepEqual(events.splice(0), ['visible-blurred', 'tick', 'tick', 'visible', 'tick'])
  visible('visible-blurred')
  visible('hidden')
  check(false) // Hidden XR silences the mic until tracked again.
  draw()
  visible('visible')
  assert.deepEqual(events.splice(0), ['visible-blurred', 'hidden', 'visible'])
  draw()
  check(true)
  emit(session, 'end')
  stopped()
  assert.deepEqual(events, ['tick', 'stop'])
}
for (const [source, event] of [['session', 'end'], ['page', 'pagehide'], ['track', 'ended']]) {
  const test = await enterVR()
  test.visible('visible-blurred')
  emit(test[source], event)
  test.stopped()
}
console.log('Passed VR mic startup, permission failures, in-headset mixing, height cycling, right-grip mute, lamp state, mic gating and mirror controls')
