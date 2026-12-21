// Run offline with Node.js. No Google requests, microphone or WebXR hardware.
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { Script } from 'node:vm'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const source = readFileSync(new URL('../src/analytics.js', import.meta.url), 'utf8')
const script = new Script(source)
const site = 'https://music.example.org/stages/live/'
assert.equal(html.split(source).length, 2)

function visit({url = site, analyticsSite = site, ua = '', touches = 0, choice = 'usage', blocked = false} = {}) {
  const elements = {}, tags = [], listeners = {}
  const window = {
    addEventListener(name, listener) { listeners[name] = listener },
    navigator: {userAgent: ua, maxTouchPoints: touches},
    EncoreConfig: {analyticsSite}, URL, location: new URL(url),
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
      getItem() { if (blocked) throw Error('Unavailable'); return choice },
      setItem(key, value) { if (blocked) throw Error('Unavailable'); choice = value },
      removeItem() { choice = null }
    }
  }
  window.window = window
  script.runInNewContext(window)
  return {window, elements, tags, listeners}
}

assert.equal(visit({analyticsSite:''}).tags.length, 0, 'analytics are off by default')
for (const url of ['file:///tmp/Encore.html', 'https://fork.github.io/bloom/',
    'https://jjmata.github.io/encore-dev/', 'https://jjmata.github.io/encore-dev/index.html?test=phone',
    'http://localhost:8080/bloom/', site + 'src/', site + '../other/']) {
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
  const config = window.dataLayer.find(([command]) => command === 'config')[2]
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
  for (const event of events) assert.deepEqual({...event[2]}, {bloom_device: device})
  assert(!JSON.stringify(window.dataLayer).includes('private'))
}

for (const options of [{choice: 'allow'}, {choice: null}, {choice: 'decline'}, {blocked: true}]) {
  const {window, elements, tags, listeners} = visit(options)
  assert.equal(tags.length, 0)
  assert.equal(window.EncoreStats, undefined)
  assert.equal(elements.visits.hidden, options.choice === 'decline')
  elements.resetVisits.onclick()
  elements.allowVisits.onclick()
  assert.equal(tags.length, 1)
  const queued = window.dataLayer.length
  elements.resetVisits.onclick()
  window.EncoreStats.micEnabled()
  assert.equal(window.dataLayer.length, queued)
  elements.allowVisits.onclick()
  listeners.storage({key: 'bloom.analytics.v1', newValue: 'decline'})
  window.EncoreStats.vrEntered()
  assert.equal(window.dataLayer.length, queued)
  assert.equal(tags.length, 1)
}
console.log('Verified device groups, event counts, sanitized parameters, consent and offline behavior')
