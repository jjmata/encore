// Build Encore as one portable file. Run from any directory with Node.js.
import { readFileSync, writeFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { strict as assert } from 'node:assert'

const root = new URL('../', import.meta.url)
const output = new URL('index.html', root)
const source = (name, encoding = 'utf8') =>
  readFileSync(new URL('src/' + name, root), encoding)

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

if (process.argv.includes('--check')) {
  assert.ok(readFileSync(output, 'utf8') === html, 'Run node scripts/build.mjs to update index.html')
  console.log('Verified index.html against src/')
} else {
  writeFileSync(output, html)
  console.log('Built index.html (' + Buffer.byteLength(html) + ' bytes)')
}
