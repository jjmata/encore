// Check the actual stereo impulses and PA routing with no mic or speakers.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const timers = new Set()
const page = {
  EncoreCam: {mic: {}},
  setTimeout(fn) { timers.add(fn); return fn },
  clearTimeout(fn) { timers.delete(fn) }
}
page.window = page
runInNewContext(readFileSync(new URL('../src/ambience.js', import.meta.url), 'utf8'), page)
const {arena, mixGraph} = page.EncorePA
function createBuffer(count, length, sampleRate) {
  const channels = Array.from({length: count}, () => new Float32Array(length))
  return {length, sampleRate, getChannelData: i => channels[i]}
}
for (const sampleRate of [44100, 48000]) {
  for (const ms of [1, 6, 22]) {
    const impulse = arena({sampleRate, createBuffer}, ms)
    assert.equal(impulse.sampleRate, sampleRate)
    assert.equal(impulse.length, Math.ceil(1.55 * (sampleRate * ms / 22)))
    for (const [channel, early, strong] of [[0, 22, 117], [1, 29, 129]]) {
      const samples = impulse.getChannelData(channel)
      const at = original => Math.round(original * ms / 22 * sampleRate / 1000)
      assert(samples.every(Number.isFinite))
      assert.equal(samples.findIndex(v => v !== 0), at(early), 'first reflection')
      const peak = samples.reduce((p, v, i) => Math.abs(v) > Math.abs(samples[p]) ? i : p, 0)
      assert.equal(peak, at(strong), 'the loud return must move with the first reflection')
    }
  }
}

// Track connections and target gains. AudioParam inputs control gain and
// are not paths from the singer to the speakers.
function node() {
  return {
    outputs: [], frequency: {}, Q: {},
    gain: {value: 1, setTargetAtTime(v) { this.value = v }, cancelScheduledValues() {}},
    connect(dest) { this.outputs.push(dest); return dest },
    disconnect() { this.outputs.length = 0 }
  }
}
function testGraph(tests) {
  page.EncoreTests = tests
  const input = node(), destination = node(), rooms = [], filters = []
  const graph = mixGraph({
    sampleRate: 48000, currentTime: 0, destination, createBuffer,
    createGain: () => ({...node(), fader: true}),
    createBiquadFilter() { const filter = node(); filters.push(filter); return filter },
    createWaveShaper: node, createAnalyser: node,
    createDynamicsCompressor() {
      assert(!tests?.pa, 'the experimental vocal must avoid compressor look-ahead')
      return {...node(), threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}}
    },
    createMediaStreamSource: () => input,
    createConvolver() { const room = node(); rooms.push(room); return room }
  })
  const vocal = filters.find(filter => filter.frequency.value === 3050)
  const dynamics = vocal.outputs.find(n => n.fader || n.threshold)
  assert.equal(dynamics.outputs[0].type, 'lowshelf')
  const high = dynamics.outputs[0].outputs[0]
  assert.equal(high.type, 'highshelf')
  const distance = high.outputs[0]
  assert.equal(distance.gain.value, 0)
  if (tests?.pa) {
    assert.equal(dynamics.gain.value, 2.8)
    const rectifier = vocal.outputs.find(n => n.curve)
    const smoothing = rectifier.outputs[0]
    assert.equal(smoothing.type, 'lowpass')
    assert.equal(smoothing.frequency.value, 18)
    const control = smoothing.outputs[0]
    assert(control.curve)
    assert.equal(control.outputs[0], dynamics.gain, 'only the gain control is smoothed')
  } else {
    assert.equal(vocal.outputs.length, 1)
    assert.deepEqual(['threshold','knee','ratio','attack','release'].map(k => dynamics[k].value),
      [-25, 13, 3.5, .004, .145], 'preserve the original compressor settings')
  }
  graph.track({gain: 1, warmth: 0, air: 0})
  assert.equal(distance.gain.value, 1)
  function paths(from = input, delay = 0) {
    if (from === destination) return [delay]
    if (!from.outputs || (from.fader && !from.gain.value)) return []
    if (from.buffer) delay = from.buffer.getChannelData(0).findIndex(v => v !== 0) / 48
    return from.outputs.flatMap(next => paths(next, delay))
  }
  function settle() {
    for (const fn of timers) { timers.delete(fn); fn() }
  }
  graph.set(62, 36, 0)
  assert.deepEqual(paths(), [0])
  assert.equal(rooms.length, 0)
  graph.set(62, 36, 22)
  assert.deepEqual(paths(), [0, 22])
  for (const ms of [10, 0, 14, 6]) graph.set(62, 36, ms)
  assert.deepEqual(paths(), [0], 'the direct voice stays on while dragging')
  assert.equal(timers.size, 1)
  settle()
  assert.deepEqual(paths(), [0, 6])
  assert.equal(rooms.length, 2, 'only the last slider position needs a new room')
  assert.equal(rooms[0].outputs.length, 0)
  graph.set(62, 36, 0)
  settle()
  assert.deepEqual(paths(), [0])
  graph.set(62, 0, 22)
  settle()
  assert.deepEqual(paths(), [0], 'zero echo level stays dry at any delay')
  graph.set(62, 36, 6)
  graph.set(62, 36, 22)
  assert.equal(timers.size, 1)
  graph.cut()
  assert.equal(timers.size, 0, 'cut cancels the pending room change')
  assert.deepEqual(paths(), [])
}
testGraph()
testGraph({pa: false})
testGraph({pa: true})
console.log('Passed standard and experimental PA routing, live echo timing and cleanup')
