// Build Encore as one portable file. Run from any directory with Node.js.
import { readFileSync, writeFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { strict as assert } from 'node:assert'

const root = new URL('../', import.meta.url)
const source = (name, encoding = 'utf8') =>
  readFileSync(new URL('src/' + name, root), encoding)

// Link previews are read before JavaScript runs. Keep their URLs independent of pairing.
const base = new URL(process.env.ENCORE_PUBLIC_URL?.trim() ||
  'https://' + readFileSync(new URL('CNAME', root), 'utf8').trim())
assert.ok(base.protocol === 'https:' && !base.username && !base.password && !base.search && !base.hash,
  'ENCORE_PUBLIC_URL must be a public HTTPS directory without credentials, query or fragment')
if (!base.pathname.endsWith('/')) base.pathname += '/'
const image = new URL('encore-stage.jpg', base).href
const alt = 'Encore VR Karaoke, looking out from the Sunset stage over the crowd and Ferris wheel at dusk.'

function buildPage(dir, template) {
  const file = dir + 'index.html'
  const output = new URL(file, root)
  const title = template.match(/<title>([^<]+)<\/title>/)?.[1]
  const description = template.match(/<meta name="description" content="([^"]+)">/)?.[1]
  const marker = /<!-- Share preview -->[\s\S]*?<!-- End share preview -->/
  assert.ok(title && description && marker.test(template), 'Missing preview fields in ' + file)
  const url = new URL(dir, base).href
  const page = template.replace(marker, () => `<!-- Share preview -->
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Encore">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">
<!-- End share preview -->`)
  if (process.argv.includes('--check')) {
    assert.ok(readFileSync(output, 'utf8') === page, 'Run node scripts/build.mjs to update ' + file)
    console.log('Verified ' + file)
  } else if (page !== template || !dir) {
    writeFileSync(output, page)
    console.log('Built ' + file + ' (' + Buffer.byteLength(page) + ' bytes)')
  }
}

const files = new Set()
function inlineScript(_, name) {
  // Parse each script without executing it or requesting a microphone.
  const js = source(name)
  new Script(js, { filename: name })
  const bundled = js.replace(/\b[\w-]+\.webp\b/g, asset => {
    files.add(asset)
    return 'data:image/webp;base64,' + source(asset, 'base64')
  })
  return '<script>\n' + bundled + '\n</script>'
}

const html = source('index.html')
  .replace('<link rel="stylesheet" href="encore.css">', () =>
    '<style>' + source('encore.css') + '</style>')
  .replace(/<script src="((?:vendor\/)?[\w-]+\.js)"><\/script>/g, inlineScript)

assert.ok(html.includes('<style>'), 'Missing stylesheet')
assert.ok(!/<script\b[^>]*\bsrc=/.test(html), 'Unbundled script')
assert.equal(files.size, 8, 'Expected all eight stage textures')

buildPage('', html)
for (const dir of ['phone/', 'camera/']) {
  buildPage(dir, readFileSync(new URL(dir + 'index.html', root), 'utf8'))
}
