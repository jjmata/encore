// Exercise the actual single-file game, including script order and the first frame.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script, createContext } from 'node:vm'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/gi),
  ([, code], i) => new Script(code, { filename: `index.html script ${i + 1}` }))
const markup = html.slice(html.indexOf('<body>'), html.indexOf('</main>'))
const noop = () => {}

async function start(search, venue, dev) {
  let frame, draws = 0
  const images = new Set(), timers = new Map(), monitorText = []
  const gl = new Proxy({
    TEXTURE0: 0, drawingBufferHeight: 600,
    getShaderParameter: () => true, getProgramParameter: () => true,
    createProgram: () => ({}), createVertexArray: () => ({}),
    getParameter: () => 4096, getUniformLocation: (_, name) => name,
    drawArrays(mode, first, count) { assert.ok(count > 0); draws++ }
  }, { get: (obj, key) => obj[key] ?? noop })
  const ctx = {
    createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 100 }),
    fillText(text) { monitorText.push(text) }, fillRect: noop
  }

  // Read the real IDs and defaults so missing or exposed controls fail this test.
  const ui = {}
  for (const [tag, id] of markup.matchAll(/<[^<>]*\sid="([^"]+)"[^<>]*>/g)) {
    ui[id] = {
      hidden: /\shidden\b/.test(tag), value: tag.match(/\bvalue="([^"]+)"/)?.[1],
      addEventListener: noop, setAttribute: noop, classList: { toggle: noop },
      style: {}, firstElementChild: { style: {} }, children: [],
      showModal() { this.open = true }, close() { this.open = false }
    }
  }
  ui.arena.getContext = () => gl
  ui.testMenu.querySelectorAll = () => []
  const hints = Array.from(markup.matchAll(/<[^<>]*\sdata-test="([^"]+)"[^<>]*>/g),
    ([tag, test]) => ({ dataset: { test }, hidden: /\shidden\b/.test(tag) }))
  const page = {
    URL, URLSearchParams, AbortController, performance, isSecureContext: true,
    location: new URL(search, 'https://example.org/play/'), RTCPeerConnection: class {},
    innerWidth: 900, innerHeight: 600, devicePixelRatio: 1, matchMedia: () => ({ matches: false }),
    navigator: { mediaDevices: { getDisplayMedia: noop } },
    document: {
      getElementById: id => ui[id], createElement: () => ({ getContext: () => ctx }),
      addEventListener: noop, querySelectorAll: selector => selector === '[data-test]' ? hints : []
    },
    Image: class {
      set src(url) {
        assert.ok(url.startsWith('data:image/webp;base64,'), 'embedded texture')
        images.add(url)
        this.onload()
      }
    },
    addEventListener: noop, requestAnimationFrame(fn) { frame = fn },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn }, clearTimeout: fn => timers.delete(fn),
    console: { ...console, error(err) { throw err } }
  }
  page.window = page
  const context = createContext(page)
  for (const script of scripts) await script.runInContext(context)
  assert.equal(images.size, 8, search)
  assert.equal(ui.loading.hidden, true, search)
  assert.equal(ui.venueName.textContent, venue)
  frame(16)
  assert.ok(draws > 1, 'first frame draws the stage and monitor')
  assert.equal(monitorText[0], 'ENCORE', 'the lyrics monitor carries the game name on both stages')
  assert.equal(!!page.EncoreTests, dev)
  for (const flag of ['videowall', 'mixer', 'pa', 'youtube']) assert.equal(!!page.EncoreTests?.[flag], dev, flag)
  for (const id of ['labBtn', 'showCamera', 'deskMirror', 'showYoutube']) assert.equal(ui[id].hidden, !dev, id)
  for (const hint of hints) assert.equal(hint.hidden, !dev, hint.dataset.test)
  assert.equal(ui.echoDelay.value, dev ? '6' : '22')
  assert.equal(ui.showPhone.hidden, false)
  assert.equal(ui.phoneUrl.href, 'https://example.org/play/phone/')
  assert.equal(ui.phoneQr.hidden, false)
  for (const [fn, ms] of timers) if (ms <= 3000) fn()
  assert.equal(!!ui.desk.open, dev, 'only dev opens the Desk automatically')
  if (!dev) ui.deskBtn.onclick()
  assert.equal(ui.phoneView.hidden, false)
}

await start('', 'Bloom', false)
await start('?dev', 'Bloom', true)
await start('?stage=sunset', 'Sunset', false)
await start('?stage=sunset&dev', 'Sunset', true)
console.log('Passed bundled startup and first frame on Bloom and Sunset in public and dev modes')
