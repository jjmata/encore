// Run offline with Node.js. No Google requests, microphone or WebXR hardware.
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { Script } from 'node:vm'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const source = readFileSync(new URL('../src/analytics.js', import.meta.url), 'utf8')
const script = new Script(source)
const site = 'https://music.example.org/stages/live/'
const id = 'G-TEST123456'
const consentKey = 'encore.analytics.v1'
assert.equal(html.split(source).length, 2)

function visit({url = site, analyticsSite = site, analyticsId = id, ua = '', touches = 0, choice = 'usage', blocked = false} = {}) {
  const elements = {}, tags = [], listeners = {}
  const storage = new Map([[consentKey, choice]])
  const window = {
    addEventListener(name, listener) { listeners[name] = listener },
    navigator: {userAgent: ua, maxTouchPoints: touches},
    EncoreConfig: {analyticsSite, analyticsId}, URL, location: new URL(url),
    document: {
      referrer: 'https://source.example/path?private',
      getElementById(id) {
        assert(html.includes('id="' + id + '"'))
        return elements[id] ||= {hidden: true, addEventListener() {}, close() {}, focus() {}}
      },
      cookie: '', createElement: () => ({}),
      head: {appendChild(tag) { tags.push(tag) }}
    },
    localStorage: {
      getItem(key) { if (blocked) throw Error('Unavailable'); return storage.get(key) },
      setItem(key, value) { if (blocked) throw Error('Unavailable'); storage.set(key, value) },
      removeItem(key) { storage.delete(key) }
    }
  }
  window.window = window
  script.runInNewContext(window)
  return {window, elements, tags, listeners, storage}
}

for (const settings of [{analyticsSite:''}, {analyticsId:''}, {analyticsId:'invalid'}]) {
  const {tags, window, elements} = visit(settings)
  assert.equal(tags.length, 0)
  assert.equal(window.EncoreStats, undefined)
  assert.equal(elements.visits, undefined, 'no prompt without a configured site and measurement ID')
}
for (const url of ['file:///tmp/Encore.html', 'https://fork.example.org/encore/',
    'https://encorekaraoke.club/', 'https://encorekaraoke.club/index.html?test=phone',
    'http://localhost:8080/encore/', site + 'src/', site + '../other/']) {
  const {tags, window} = visit({url})
  assert.equal(tags.length, 0)
  assert.equal(window.EncoreStats, undefined)
}

for (const [ua, device, touches] of [
  ['Mozilla/5.0 (X11; Linux x86_64) OculusBrowser/39.2', 'Quest'],
  ['Mozilla/5.0 (Linux; Android 14; Quest 3) Mobile VR', 'Quest'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Desktop'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Desktop', 5],
  ['Mozilla/5.0 (X11; Linux x86_64)', 'Desktop'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Mobile', 5],
  ['Mozilla/5.0 (Linux; Android 12) Mobile', 'Mobile'],
  ['Mozilla/5.0 (Linux; Android 10) PicoBrowser/1.0', 'Other'],
  ['', 'Other']
]) {
  const {window, tags} = visit({ua, touches, url: site + 'index.html?private#private'})
  assert.equal(tags.length, 1)
  assert.equal(tags[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + id)
  const [, stream, config] = window.dataLayer.find(([command]) => command === 'config')
  assert.equal(stream, id)
  assert.equal(config.cookie_prefix, 'encore')
  assert.equal(config.send_page_view, false)
  assert.equal(config.page_location, site)
  assert.equal(config.cookie_path, '/stages/live/')
  assert.equal(config.page_referrer, 'https://source.example')
  for (let i = 0; i < 3; i++) {
    window.EncoreStats.micEnabled()
    window.EncoreStats.vrEntered()
    window.EncoreStats.vrWithMic()
  }
  const events = window.dataLayer.filter(([command]) => command === 'event')
  assert.deepEqual(Array.from(events, e => e[1]), ['page_view', 'mic_enabled', 'vr_entered', 'vr_with_mic'])
  for (const event of events) assert.deepEqual({...event[2]}, {encore_device: device})
  assert(!JSON.stringify(window.dataLayer).includes('private'))
}

for (const options of [{choice: 'allow'}, {choice: null}, {choice: 'decline'}, {blocked: true}]) {
  const {window, elements, tags, listeners, storage} = visit(options)
  assert.equal(tags.length, 0)
  assert.equal(window.EncoreStats, undefined)
  assert.equal(elements.visits.hidden, options.choice === 'decline')
  elements.resetVisits.onclick()
  elements.allowVisits.onclick()
  assert.equal(tags.length, 1)
  if (!options.blocked) assert.equal(storage.get(consentKey), 'usage')
  const queued = window.dataLayer.length
  window.document.cookie = 'encore__ga_TEST123456=value; other_ga=value'
  elements.resetVisits.onclick()
  assert(!storage.has(consentKey))
  assert.equal(window.document.cookie, 'encore__ga_TEST123456=; Max-Age=0; Path=/stages/live/; Secure')
  window.EncoreStats.micEnabled()
  assert.equal(window.dataLayer.length, queued)
  elements.allowVisits.onclick()
  listeners.storage({key: consentKey, newValue: 'decline'})
  window.EncoreStats.vrEntered()
  assert.equal(window.dataLayer.length, queued)
  assert.equal(tags.length, 1)
}
console.log('Verified device groups, event counts, sanitized parameters, consent and offline behavior')
