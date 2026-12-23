// Exercise the camera wall independently of the phone and any capture device.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {Script, createContext} from 'node:vm'

let warnings = 0
const page = {console:{warn() { warnings++ }}}
page.window = page
const context = createContext(page)
for (const name of ['camera','wall']) {
  const js = readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8')
  new Script(js, {filename:name}).runInContext(context)
}

let active = 3, vao, geometry, aspect, blending, panelOpacity, errors = 0, probes = 0, draws = 0, uploads = 0
let rotation = 0, orient;
let venue = 'bloom'
const copies = [], released = []
function copy(type, source) {
  assert.equal(active, 6)
  if (source.throws) throw Error('Rejected source')
  if (source.invalid) errors = 0x0502
  copies.push(type)
}
const gl = new Proxy({
  TEXTURE0:0, BLEND:1, ONE:2, ONE_MINUS_SRC_ALPHA:3,
  getShaderParameter: () => true, getProgramParameter: () => true, getParameter: () => 4096,
  getUniformLocation: (program, name) => name,
  createProgram: () => 'program', createVertexArray: () => 'vao', createBuffer: () => 'buffer',
  createTexture: () => 'texture', bindVertexArray(v) { vao = v },
  bufferData(_, data) { geometry = data },
  enable(property) { if (property === this.BLEND) blending = true },
  disable(property) { if (property === this.BLEND) blending = false },
  activeTexture(n) { active = n },
  bindTexture() { assert.equal(active, 6) },
  uniform1i(name, unit) { assert.equal(name, 'cameraFeed'); assert.equal(unit, 6) },
  uniform1f(name, value) { assert.equal(name, 'panelOpacity'); panelOpacity = value },
  uniform2f(name, x, y) { assert.equal(name, 'fit'); aspect = [x, y] },
  uniformMatrix2fv(name, transpose, value) { assert.equal(name,'orient');orient=Array.from(value) },
  texImage2D(...args) { copy('allocate',args.at(-1)) },
  texSubImage2D(...args) { copy('update',args.at(-1)) },
  getError() { probes++; const e = errors; errors = 0; return e },
  drawArrays(mode, start, n) {
    assert.equal(vao, 'vao')
    assert(blending)
    assert.equal(panelOpacity,venue === 'sunset' ? 1 : .78,'only Sunset blocks the full backdrop')
    assert.equal(start, 0)
    assert.equal(n * 4, geometry.length)
    draws++
  },
  deleteTexture:t => released.push(t), deleteProgram:p => released.push(p),
  deleteVertexArray:v => released.push(v), deleteBuffer:b => released.push(b)
}, {get:(o,k) => o[k] ?? (() => {})})

const C = page.EncoreCam
const wall = page.createEncoreWall(gl)
const eye = [.045,1.63,-9.665]
const toward = C.look(eye,[0,6.17,-17.33],82)
const vp = cam => C.multiply(C.projection(cam.fov,1.2),C.view(cam.eye,cam.yaw,cam.pitch))
const visible = vp(toward)
const render = (source, matrix = visible, mirror = false) => wall.render(matrix, eye, source, () => { uploads++ }, undefined, venue, rotation, mirror)
const waiting = {videoWidth:0,videoHeight:0,readyState:0}
assert(render(waiting))
assert.equal(wall.frame, null)
assert.equal(draws, 0)
for (let i = 0; i < geometry.length; i += 4) {
  const [x,y,z,material] = geometry.subarray(i,i+4)
  assert(Math.abs(x) < 12.5 && y > 0 && y < 12, 'inside the portal and clear of the stage')
  assert(z > -17.83 && z < -17, 'over the curtain and behind the footlights')
  if (material === 0) assert(y > .73 && y < 11.55, 'video clear of both lighting bars')
}
const unreadable = new Proxy({}, {has(){ throw Error('culled frame accessed') }})
for (const target of [[0,1,2],[0,-10,-9.665],[0,10,-9.665]]) {
  assert(render(unreadable,vp(C.look(eye,target,40))))
}
assert.equal(copies.length, 0)
assert.equal(draws, 0)
function stereo(source, expect) {
  const before = [draws,uploads,copies.length]
  const left = new Float32Array(visible)
  left[8] += .08
  assert(render(source,left))
  assert(render(source))
  assert.equal(draws - before[0], 2)
  assert.equal(uploads - before[1], Number(!!expect))
  assert.deepEqual(copies.slice(before[2]),expect ? [expect] : [])
  assert.equal(active, 3)
  assert.equal(vao, null)
  assert.equal(blending, false)
}
const video = {videoWidth:1280, videoHeight:720, readyState:4, currentTime:.5}
const towardMonitor = vp(C.look(eye,[-.94,.94,-8.33],60))
assert(render(video,towardMonitor,true))
const shared = wall.frame
assert.equal(shared.width,1280)
assert.equal(shared.height,720)
assert.equal(shared.quarter,false)
assert.deepEqual(Array.from(shared.orient),[1,0,0,1])
assert(render(video,towardMonitor,true))
assert.equal(wall.frame,shared)
assert.deepEqual(copies,['allocate'])
assert.equal(uploads,1)
assert.equal(draws,0,'upload once for both eyes without drawing a culled wall')
assert.equal(active,3)
stereo(video) // Both displays sample the existing upload.
assert.deepEqual(aspect,[1,1])
// Switch venues with the same camera frame, without creating a new wall.
venue = 'sunset'
stereo(video)
video.currentTime++
stereo(video,'update')
stereo(waiting)
const frame = {displayWidth:720, displayHeight:1280}
stereo(frame,'allocate')
assert(Math.abs(aspect[0] - (16/9)**2) < 1e-6 && aspect[1] === 1, 'portrait video fits at full height')
rotation=90
const beforeRotation = uploads
assert(render(frame,towardMonitor,true))
assert.equal(uploads,beforeRotation)
assert.equal(wall.frame.width,720)
assert.equal(wall.frame.height,1280)
assert.equal(wall.frame.quarter,true)
assert.deepEqual(Array.from(wall.frame.orient),[0,-1,1,0])
stereo(frame)
assert.deepEqual(aspect,[1,1],'rotate the portrait source to wide format without re-upload')
assert.deepEqual(orient,[0,-1,1,0])
rotation=270
stereo(frame)
assert.deepEqual(orient,[0,1,-1,0])
rotation=0
stereo(frame)
assert.deepEqual(orient,[1,0,0,1])
venue = 'bloom'
stereo(frame)
stereo({...frame},'update')
const steady = probes
for(let i=0;i<15;i++) stereo({...frame},'update')
assert.equal(probes,steady,'no synchronous GPU queries during steady playback')
const bitmap = {width:1280,height:640}
stereo(bitmap,'allocate')
assert.deepEqual(aspect,[1,1.125])
const loaded = uploads
assert.equal(render({...frame,throws:true},towardMonitor,true),false)
assert.equal(wall.frame,null)
assert.equal(render({...video,invalid:true}),false)
assert.equal(render({...video,videoWidth:5800}),false)
assert.equal(active,3)
assert.equal(uploads,loaded)
stereo(video,'allocate')
const prior = draws
assert(render(null,towardMonitor))
assert.equal(wall.frame,null)
assert(render(waiting))
assert.equal(draws,prior,'no stale camera image after disconnect')
assert(render(video,towardMonitor,true))
assert(wall.frame)
wall.dispose()
assert.equal(wall.frame,null)
wall.dispose()
assert.deepEqual(released.sort(),['buffer','program','texture','vao'])
assert(render(video))
assert.equal(draws,prior)
released.length = 0
gl.createTexture = () => null
assert.equal(page.createEncoreWall(gl), null, 'setup failure is visible to the camera owner')
assert.equal(warnings, 1)
assert.equal(active,3)
assert.equal(vao,null)
assert.deepEqual(released.sort(),['buffer','program','vao'])
console.log('Passed rear wall placement, view culling, shared monitor texture, stereo, orientation, upload recovery and teardown')
