// Synthetic head pitches exercise the browser detector without a headset.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'

const page = {window: {}}
new Script(readFileSync(new URL('../src/rhythm.js', import.meta.url), 'utf8')).runInNewContext(page)
const rhythm = page.window.createEncoreRhythm()
const nod = (time, bpm) => -.3 - .05 * Math.cos(time * bpm * Math.PI / 30)
for (const fps of [24, 36, 72, 90, 120]) {
  for (const bpm of [50, 84, 120, 150, 180]) {
    rhythm.reset()
    let previous = 0
    // Uneven frame times, small tracking noise and a gradually changing resting angle.
    for (let i = 0, t = 0; t < 10; i++, t += (1 + .17 * Math.cos(i * 2.73)) / fps) {
      const {beat, strength, bpm: measured} = rhythm.update(t, nod(t, bpm) + .003 * Math.sin(143*t) + .025 * Math.sin(t))
      assert(beat >= previous)
      previous = beat
      if (t < 2.9 * 60 / bpm) assert.equal(strength, 0, 'wait for three nods')
      if (t < 5) continue
      assert(Math.abs(measured - bpm) < 7, `${fps} fps at ${bpm} BPM measured ${measured}`)
      assert(strength > .9 && strength <= 1)
      const phase = beat - t * bpm / 60
      assert(Math.abs(phase - Math.round(phase)) < .14, 'integer beats follow the downward turn')
    }
  }
}

rhythm.reset()
for (let i = 0; i < 720; i++) {
  const t = i / 72
  const glance = t >= 3 && t < 4 ? -.5 : 0
  const state = rhythm.update(t, glance + .009 * Math.cos(11*t))
  assert.equal(state.bpm, 0, 'no tempo from jitter or an isolated glance')
}
for (const resting of [null, -.3]) {
  rhythm.reset()
  for (let i = 0; i < 360; i++) rhythm.update(i / 72, nod(i / 72, 120))
  assert.equal(rhythm.update(5.5, resting).strength, 1, 'coast after motion stops')
  const fade = rhythm.update(6, resting)
  assert(fade.strength > 0 && fade.strength < 1)
  const idle = rhythm.update(8, resting)
  assert.equal(idle.strength, 0)
  assert.equal(idle.bpm, 0)
}
rhythm.reset()
for (let i = 0; i < 432; i++) {
  const t = i / 72
  const state = rhythm.update(t, i % 72 === 0 ? null : nod(t, 120))
  assert.equal(state.bpm, 0, 'no combining partial rhythms across tracking gaps')
}
console.log('Passed nod timing, phase, jitter, tracking gaps and fade checks')
