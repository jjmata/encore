// Exercise both walking surfaces and render paths without a headset or mic.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script, createContext } from 'node:vm'

const page = {}
page.window = page
const context = createContext(page)
for (const file of ['camera', 'rig', 'jump', 'sunset-deck', 'sunset-field', 'sunset', 'scene']) {
  const filename = file + '.js'
  new Script(readFileSync(new URL('../src/' + filename, import.meta.url), 'utf8'), {filename}).runInContext(context)
}
const camera = page.EncoreCam
assert(!camera.onStage(0, 0))
assert(camera.onStage(10, 0))
camera.setVenue('sunset')
assert(!camera.onStage(10, 0))
for (const view of [1, 2]) {
  const [x, , z] = camera.startCamera(view).eye
  assert(camera.onStage(x, z))
}
const singer = [0, 1.63, -9.665]
camera.step(singer, 0, 24)
assert(singer[2] > 12.55 && singer[2] < 13, 'walk from the mic through both joins to the tip')
camera.step(singer, 9, 0)
assert(singer[0] > 3.95 && singer[0] < 4.4)
camera.step(singer, 0, -18)
assert(singer[2] > 7.35, 'the side of the satellite stage ends at the drop')
camera.step(singer, -4, 0)
camera.step(singer, 0, -7)
camera.step(singer, -10, 0)
assert(singer[0] > -1.9 && singer[0] < -1.47)
camera.step(singer, 0, -25)
assert(singer[2] < -16.35 && singer[2] > -16.5)
assert.equal(singer[1], 1.63)
camera.setVenue('bloom')
assert(!camera.onStage(0, 0))
assert(camera.onStage(10, 0))

let unit, uploads = 0, builds = 0
const units = [], draws = [], progress = []
const gl = new Proxy({
  TEXTURE0: 0,
  drawingBufferHeight: 1024,
  getShaderParameter: () => true, getProgramParameter: () => true,
  getUniformLocation: (_, name) => name,
  createProgram: () => ({}), createVertexArray: () => ({}),
  activeTexture(n) { unit = n },
  texImage2D() { units.push(unit); uploads++ },
  bufferData(target, data) {
    assert(data.every(Number.isFinite), 'finite vertex attributes')
    builds++
  },
  uniform1f(name, value) { if (name === 'dusk') progress.push(value) },
  drawArrays(mode, start, count) {
    assert(Number.isInteger(count) && count > 0)
    draws.push(count)
  }
}, {get: (obj, key) => obj[key] ?? (() => {})})
const scene = page.createEncore(gl, Array(8).fill({}))
assert.deepEqual(units, [0, 1, 2, 3, 7, 8, 9, 10], 'leave the three live texture units alone')
const before = builds
function draw(venue, value, view = 1) {
  camera.setVenue(venue)
  scene.setVenue(venue, value)
  const {eye, yaw, pitch} = camera.startCamera(view)
  const vp = camera.multiply(camera.projection(75, 1.33), camera.view(eye, yaw, pitch))
  draws.length = 0
  scene.render(vp, eye, 13, 0, 1024, true, true)
  return draws.slice()
}
const original = draw('bloom', 0)
const openAir = draw('sunset', 0)
assert.notDeepEqual(openAir, original)
assert.deepEqual(draw('sunset', 1), openAir)
assert.equal(progress.at(-1), 1)
assert(draw('sunset', 1, 3).length < openAir.length, 'skip the roof rig and vertical crowd in plan view')
assert.deepEqual(draw('bloom', 0), original)
assert.equal(uploads, 8)
assert.equal(builds, before, 'switching never rebuilds meshes')
console.log('Passed stage boundaries, scene switching, texture isolation and overhead rendering')
