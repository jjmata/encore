// Exercise the real stage monitor with a mock GPU and synthetic camera inputs.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script, createContext } from 'node:vm'

const page = {}
page.window = page
const context = createContext(page)
for (const filename of ['camera.js', 'rig.js', 'scene.js']) {
  const source = readFileSync(new URL('../src/' + filename, import.meta.url), 'utf8')
  new Script(source, {filename}).runInContext(context)
}

let unit, aspect, probes = 0, error = 0, mipmaps = 0
let mesh, standDrop, sampler, orient, builds = 0, draws = 0
const copies = [], uploads = []
function copy(kind, source) {
  assert.equal(unit, 4)
  if (source.throws) throw new TypeError('Unsupported media source')
  if (source.invalid) error = 0x0502
  copies.push(kind)
}
const gl = new Proxy({
  TEXTURE0: 0,
  bufferData(target, data) { mesh = data; builds++ },
  drawArrays(mode, first, count) {
    assert.equal(count * 11, mesh.length, 'draw exactly the current display')
    draws++
  },
  getParameter: () => 4096,
  getShaderParameter: () => true, getProgramParameter: () => true,
  getUniformLocation: (_, name) => name,
  uniform1i(location, value) { if (location === 'panel') sampler = value },
  uniformMatrix2fv(location, transpose, value) {
    assert.equal(location, 'orient')
    assert.equal(transpose, false)
    orient = Array.from(value)
  },
  uniform1f(location, value) { if (location === 'standDrop') standDrop = value },
  activeTexture(n) { unit = n },
  texImage2D(...args) { copy(args.length === 9 ? 'clear' : 'allocate', args.at(-1)) },
  texSubImage2D(...args) { copy('update', args.at(-1)) },
  generateMipmap() { mipmaps++ },
  getError() { probes++; const result = error; error = 0; return result },
  uniform2f(location, x, y) { aspect = [x, y] }
}, {get: (obj, key) => obj[key] ?? (() => {})})

const screen = page.createCueScreen(gl)
const fit = {x: -1, y: 1, z: -8, width: 2, height: 1, tilt: 15, yaw: 30}
const frame = {displayWidth: 1280, displayHeight: 720, timestamp: 77}
const bitmap = {width: 1280, height: 720}
const video = {videoWidth: 1280, videoHeight: 720, currentTime: 1, readyState: 4}
function pair(source, expectedCopy, panel = fit, ok = true) {
  const start = copies.length, count = uploads.length
  for (const eye of [-.032, .032]) {
    const result = screen.render([], [eye, 1.6, 0], source, panel, input => uploads.push(input))
    assert.equal(result, ok)
    assert.equal(unit, 3, 'stage texture unit restored')
  }
  if (ok) assert.deepEqual(copies.slice(start), expectedCopy ? [expectedCopy] : [])
  const uploaded = ok && panel && expectedCopy && expectedCopy !== 'clear'
  assert.equal(uploads.length, count + (uploaded ? 1 : 0))
  if (uploaded) assert.equal(uploads.at(-1), source)
}

pair(frame, 'allocate')
assert.deepEqual(aspect, [1.125, 1])
pair(frame)
pair({...frame}, 'update') // New object, identical timestamp.
const initialProbes = probes
for (let n = 0; n < 20; n++) pair({...frame}, 'update')
assert.equal(probes, initialProbes, 'no GPU error queries during steady playback')
pair({...frame, displayWidth: 2880}, 'allocate')
assert.deepEqual(aspect, [1, 2])
pair(bitmap, 'allocate')
pair({...bitmap}, 'update')
const canvas = {width:1280, height:720, getContext() {}}
fit.revision = 1
pair(canvas, 'update')
pair(canvas)
fit.revision++
pair(canvas, 'update')
pair(video, 'allocate')
video.readyState = 1
video.videoWidth = 0
pair(video)
assert.deepEqual(aspect, [1.125, 1], 'keep last frame and aspect through transient stalls')
video.readyState = 4
video.videoWidth = 1280
pair(video, 'update')
video.currentTime++
pair(video, 'update')
pair(null, 'clear')
pair(null)
assert.equal(mipmaps, 0)
pair({...frame, invalid: true}, null, fit, false)
pair(frame, 'allocate')
pair({...frame, invalid: true}, null, fit, false)
pair({...bitmap, throws: true}, null, fit, false)
pair({...frame, displayWidth: 5000}, null, fit, false)
video.throws = true
pair(video, null, fit, false)
video.throws = false
video.currentTime++
// A failed upload at VR entry must not permanently blacklist the video element.
pair(video, 'allocate')
const card = {width: 1280, height: 640}
pair(card, 'allocate', null)
pair(card, null, null)
pair(null, 'clear')
pair(video, 'allocate')
pair(card, 'allocate', null)
assert.equal(mipmaps, 2, 'only static cue cards get mipmaps')

// Both eyes can read the rear wall without copying a frame or replacing the cue card.
{
  const before = draws, copied = copies.length, built = builds
  const portrait = {width:720, height:1280, quarter:true, orient:[0,-1,1,0]}
  for (const empty of [null, {}, {...portrait, height:0}]) screen.renderWall([], [], fit, empty)
  assert.equal(draws, before)
  for (const eye of [-.032, .032]) {
    screen.renderWall([], [eye,1.6,0], fit, portrait)
    assert.equal(sampler, 6)
    assert.deepEqual(orient, portrait.orient)
    assert.deepEqual(aspect, [1.125,1])
    assert.equal(standDrop, 0)
    assert.equal(unit, 3)
  }
  assert.equal(draws, before + 2)
  assert.equal(builds, built + 1)
  screen.renderWall([], [], fit, {width:1280,height:640,quarter:false,orient:[-1,0,0,-1]})
  assert.deepEqual(aspect, [1,1])
  assert.deepEqual(orient, [-1,0,0,-1])
  assert.equal(copies.length, copied)
  pair(card, null, null)
  assert.equal(sampler, 4)
  assert.deepEqual(orient, [1,0,0,1])
  assert.deepEqual(aspect, [1,1])
}

// Switching display must remove the previous cabinet, feet and cable in both eyes.
const minY = () => Math.min(...mesh.filter((v, i) => i % 11 === 1))
assert(minY() < .02, 'manual lyrics use the floor monitor')
for (const [width, height] of [[.084, .18], [.18, .084]]) {
  const before = builds, firstEye = draws
  const phone = {mount: 'mic', width, height}
  const picture = {displayWidth: width * 10000, displayHeight: height * 10000}
  pair(picture, 'allocate', phone)
  assert.equal(builds, before + 1, 'one mesh for both eyes')
  assert.equal(draws, firstEye + 2)
  assert(minY() > 1.1, 'no floor hardware in phone mode')
  const glass = []
  let collar = false
  for (let i = 0; i < mesh.length; i += 11) {
    const [x, y, z] = mesh.subarray(i, i + 3)
    assert(Math.abs(x) < .11 && y < 1.389 && Math.abs(z - page.EncoreCam.mic.z) < .17,
      'phone and grip stay on the shaft below the mic light')
    if (z > page.EncoreCam.mic.z) collar = true
    if (mesh[i+8] < 0) glass.push([x, y, z])
  }
  assert(collar, 'the clamp wraps around the pole')
  assert.equal(glass.length, 6, 'one screen')
  const edge = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
  assert(Math.abs(edge(glass[0], glass[1]) - height) < 1e-5)
  assert(Math.abs(edge(glass[1], glass[2]) - width) < 1e-5)
  for (const drop of [.1524, .3048, .4572, .6096, 0]) {
    page.EncoreCam.mic.cycleHeight()
    pair(picture, null, phone)
    assert.equal(standDrop, drop, 'the mount moves without replacing the phone video')
    assert.equal(builds, before + 1, 'adjusting height preserves the phone mesh')
  }
}
page.EncoreCam.mic.cycleHeight()
pair(video, 'allocate')
assert.equal(standDrop, 0, 'stand adjustments leave the floor monitor in place')
assert(minY() < .02, 'a shared lyric tab uses the floor monitor')
const lastDraw = draws
pair(null, 'clear')
assert.equal(draws, lastDraw, 'no empty cabinet before or after sharing')
for (const drop of page.EncoreCam.mic.drops) {
  let ring, base, top = 0
  page.buildMicStand({
    indicator(a, b) { ring = (a[1]+b[1])/2 },
    tube(a, b, r) {
      if (r === .148) base = a[1]
      top = Math.max(top, a[1], b[1])
    }
  }, drop)
  assert.equal(base, .002, 'base stays on the deck')
  assert(Math.abs(ring + drop - 1.395) < 1e-6, 'light follows the stand')
  assert(Math.abs(top + drop - 1.562) < .002, 'grille follows the stand')
}
console.log('Passed stereo uploads, frame retention, phone mount, rotation, floor lyrics and cleanup')
