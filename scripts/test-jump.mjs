// Synthetic physical headset heights, independent of stage position.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const page = {window: {}}
new Script(readFileSync(new URL('../src/jump.js', import.meta.url), 'utf8')).runInNewContext(page)
const jump = page.window.createEncoreJump()
function hop(t, rise = .12) {
  const flight = Math.sqrt(8 * rise / 9.81)
  if (t >= 0 && t < flight) return 4.905 * t * (flight - t)
  const dip = t < 0 ? -t : t - flight
  return dip < .2 ? -.065 * Math.sin(Math.PI * dip / .2) : 0
}
for (const fps of [24, 36, 72, 90, 120]) {
  function count(height) {
    jump.reset()
    let hits = 0
    for (let i = 0, t = 0; t < 5; i++, t += (1 + .13 * Math.cos(2.3*i)) / fps) {
      const offset = height(t)
      if (jump.update(t, offset === null ? null : 1.6 + offset + .0015 * Math.sin(130*t))) hits++
    }
    return hits
  }
  assert.equal(count(t => hop(t-1) + hop(t-1.8) + hop(t-3, .24)), 3, 'one response per hop')
  assert.equal(count(t => hop(t-1, .10) + hop(t-1.55, .10)), 2, 'separate quick hops')
  assert.equal(count(t => .05 * Math.sin(14*t) + .014 * Math.sin(7*t)), 0, 'walking and nodding')
  assert.equal(count(t => Math.max(0, Math.min(.5, 1.7*(t-1)))), 0, 'standing up')
  assert.equal(count(t => -.3 * Math.max(0, Math.cos(8*(t-1)))), 0, 'bending down')
  assert.equal(count(t => t >= 1 && t < 1.21 ? .16 : 0), 0, 'recenter')
  assert.equal(count(t => t > 1.1 && t < 1.2 ? null : hop(t-1)), 0, 'lost tracking')
  assert.equal(count(t => hop(t-.1)), 0, 'no trigger on acquisition')
}
console.log('Passed hop, posture, walking and tracking checks')

// Use a reproducible audience so timing, participation and recovery can be compared.
let seed = 124
const crowd = page.window.createEncoreJumpCrowd(() => {
  seed = (1664525 * seed + 1013904223) >>> 0
  return seed / 4294967296
})
function respond(now) {
  crowd.cue(now, 0, -10)
  assert(crowd.sample(now).every(y => y === 0), 'no instant response')
  const first = new Map(), last = new Set(), repeat = new Set()
  for (let frame = 1; frame <= 180; frame++) {
    const t = frame / 72
    crowd.sample(now+t).forEach((y,i) => {
      assert(y >= -.086 && y <= .321, 'bounded displacement')
      if (y <= 0) last.delete(i)
      else {
        if (first.has(i) && !last.has(i)) repeat.add(i)
        if (!first.has(i)) first.set(i,t)
        last.add(i)
      }
    })
  }
  assert.equal(last.size, 0)
  return {first,repeat}
}
const {first, repeat} = respond(0)
const mean = list => list.reduce((s,y) => s+y,0) / list.length
const pit = [...first].filter(([i]) => i < 48).map(([,t]) => t)
const stands = [...first].filter(([i]) => i >= 48).map(([,t]) => t)
assert(pit.length > stands.length && stands.length > 0 && pit.length < 48)
assert(mean(stands) > mean(pit) + .08, 'pit leads stands')
assert(repeat.size > 0 && repeat.size < first.size/2, 'only some jump again')
const tired = respond(2.6).first.size
assert(tired < first.size*.75, 'fewer fans repeat')
const rested = respond(35).first.size
assert(rested > tired*1.35 && rested >= first.size*.75, 'participation returns after rest')
crowd.cue(40, 0, -10)
crowd.reset()
assert(crowd.sample(40.5).every(y => y === 0), 'reset cancels an outstanding response')
console.log('Passed crowd timing, individual repeats and recovery checks', {fresh:first.size,tired,rested})
