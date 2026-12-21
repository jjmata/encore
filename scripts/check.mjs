// Run before pushing. This checks the game on disk without rebuilding it.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Script } from 'node:vm'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const node = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' })

// Parse classic scripts as a browser would, including the final inlined code.
function checkPage(file) {
  const html = readFileSync(file, 'utf8')
  let count = 0
  for (const [, attrs, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const src = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1]
    if (src) assert.ok(existsSync(new URL(src, pathToFileURL(file))), `${file} missing ${src}`)
    else new Script(code, { filename: `${file} script ${count + 1}` })
    count++
  }
  assert.ok(count, `No scripts in ${file}`)
}

function checkDirectory(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name)
    if (entry.isDirectory()) checkDirectory(file)
    else if (file.endsWith('.js')) new Script(readFileSync(file, 'utf8'), { filename: file })
    else if (file.endsWith('.mjs')) node('--check', file)
    else if (file.endsWith('.html')) checkPage(file)
  }
}

for (const dir of ['src', 'phone', 'camera', 'scripts']) checkDirectory(dir)
checkPage('index.html')
console.log('JavaScript syntax and script references verified')
node('scripts/build.mjs', '--check')

const tests = readdirSync('scripts').filter(name => /^test-.*\.mjs$/.test(name)).sort()
assert.ok(tests.length, 'No regression tests found')
for (const test of tests) node(join('scripts', test))
console.log(`Passed ${tests.length} regression suites`)
