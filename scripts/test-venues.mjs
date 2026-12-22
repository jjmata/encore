// Exercise both walking surfaces and render paths without a headset or mic.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script, createContext } from 'node:vm'

const page = {}
page.window = page
const context = createContext(page)
for (const file of ['camera', 'rig', 'jump', 'sunset-deck', 'sunset-field', 'sunset-truck', 'sunset-palms', 'sunset-yard', 'sunset', 'scene']) {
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

// Check the actual outdoor crowd geometry, including the textured infill
// visible from above. The crew access road runs behind the z = -4.3 rail.
const createSunset = page.createSunset
let rows = 0, beds = 0
page.createSunset = kit => createSunset({...kit, quad(...args) {
  if (args[5] === 6) {
    const [x, z] = args[7]
    assert(z > -4.3 && Math.abs(x) < 60, 'keep moving crowd groups inside the festival field')
    rows++
  } else if (args[5] === 8) {
    for (const [x, , z] of args.slice(0, 4)) {
      assert(z >= -4.3 && Math.abs(x) <= Math.min(57, 34 + (z + 4.3) * .72),
        'no crowd texture past the wings or backstage')
    }
    beds++
  }
  kit.quad(...args)
}})
let unit, uploads = 0, builds = 0, yardSampler
const units = [], draws = [], progress = []
const gl = new Proxy({
  TEXTURE0: 0,
  drawingBufferHeight: 1024,
  getShaderParameter: () => true, getProgramParameter: () => true,
  getUniformLocation: (_, name) => name,
  createProgram: () => ({}), createVertexArray: () => ({}),
  activeTexture(n) { unit = n },
  texImage2D(...args) {
    units.push(unit)
    uploads++
    if (unit === 11) {
      const [, , , width, height, , , , pixels] = args
      assert.equal(pixels.length, width * height * 4)
      const sample = (x, z, channel) => pixels[((32 - z) * 4 * width + (128 + x) * 4) * 4 + channel]
      assert(sample(0, -25, 0) > 200, 'the stage casts a long shadow into the yard')
      assert(sample(-22, -23, 1) > 200, 'parked trailer casts a contact shadow')
      assert(sample(-32, -15, 2) > 200, 'floodlight illuminates the loading bay')
    }
  },
  bufferData(target, data) {
    assert(data.every(Number.isFinite), 'finite vertex attributes')
    builds++
  },
  uniform1f(name, value) { if (name === 'dusk') progress.push(value) },
  uniform1i(name, value) { if (name === 'yard') yardSampler = value },
  drawArrays(mode, start, count) {
    assert(Number.isInteger(count) && count > 0)
    draws.push(count)
  }
}, {get: (obj, key) => obj[key] ?? (() => {})})
const scene = page.createEncore(gl, Array(8).fill({}))
assert(rows > 1000 && beds > 0, 'keep the field populated')
assert.deepEqual(units, [0, 1, 2, 3, 7, 8, 9, 10, 11], 'leave the three live texture units alone')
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
assert.equal(yardSampler, undefined)
const openAir = draw('sunset', 0)
assert.equal(yardSampler, 11)
assert.notDeepEqual(openAir, original)
assert.deepEqual(draw('sunset', 1), openAir)
assert.equal(progress.at(-1), 1)
assert(draw('sunset', 1, 3).length < openAir.length, 'skip the roof rig and vertical crowd in plan view')
assert.deepEqual(draw('bloom', 0), original)
assert.equal(uploads, 9)
assert.equal(builds, before, 'switching never rebuilds meshes')
console.log('Passed stage boundaries, Sunset audience and yard lighting, scene switching, texture isolation and overhead rendering')
