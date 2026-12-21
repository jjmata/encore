// Link crawlers can stop early and do not need to run the game.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = name => readFileSync(new URL('../' + name, import.meta.url))
const base = new URL(process.env.ENCORE_PUBLIC_URL?.trim() || 'https://' + read('CNAME').toString().trim())
assert.equal(base.protocol, 'https:')
if (!base.pathname.endsWith('/')) base.pathname += '/'
const image = 'encore-stage.jpg'
const jpg = read(image)
assert.ok(jpg.length <= 300 * 1024, 'Keep the sharing image under 300 KiB')
assert.equal(jpg.readUInt16BE(0), 0xffd8, 'JPEG signature')
// Skip JPEG segments up to the baseline or progressive frame header.
let frame = 2
while (frame < jpg.length && ![0xffc0, 0xffc2].includes(jpg.readUInt16BE(frame))) {
  frame += 2 + jpg.readUInt16BE(frame + 2)
}
assert.ok(frame < jpg.length, 'Missing JPEG frame')
assert.equal(jpg.readUInt16BE(frame + 7), 1200, 'Image width')
assert.equal(jpg.readUInt16BE(frame + 5), 630, 'Image height')

for (const dir of ['', 'phone/', 'camera/']) {
  const file = dir + 'index.html'
  const head = read(file).subarray(0, 4096).toString().split(/<\/head>/i)[0]
  const meta = new Map()
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const key = tag.match(/\b(?:property|name)=["']([^"']+)["']/i)?.[1]
    if (!key) continue
    assert.ok(!meta.has(key), `${file} duplicates ${key}`)
    meta.set(key, tag.match(/\bcontent=(["'])(.*?)\1/i)?.[2])
  }
  const title = head.match(/<title>([^<]+)<\/title>/)?.[1]
  assert.match(title, dir ? /Encore/ : /Encore.*VR Karaoke/, file)
  assert.equal(meta.get('og:title'), title, file)
  assert.equal(meta.get('og:description'), meta.get('description'), file)
  assert.equal(meta.get('twitter:title'), title, file)
  assert.equal(meta.get('twitter:description'), meta.get('description'), file)
  for (const key of ['description', 'og:title', 'og:description', 'og:image:alt']) {
    assert.ok(meta.get(key)?.trim(), `${file} needs ${key} in the first 4 KiB`)
  }
  assert.equal(meta.get('og:url'), new URL(dir, base).href, file)
  assert.equal(meta.get('og:image'), new URL(image, base).href, file)
  assert.equal(meta.get('og:image:type'), 'image/jpeg', file)
  assert.equal(meta.get('og:image:width'), '1200', file)
  assert.equal(meta.get('og:image:height'), '630', file)
  assert.equal(meta.get('twitter:card'), 'summary_large_image', file)
  assert.equal(meta.get('twitter:image'), meta.get('og:image'), file)
}
console.log('Verified static sharing cards for Encore, phone and camera')
