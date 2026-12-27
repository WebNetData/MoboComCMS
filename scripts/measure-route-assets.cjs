// Run from the project root after a trusted Next production build.
// This is the union of manifest dependencies. Network transfers vary by rendered content and cache state.
const fs = require('node:fs')
const path = require('node:path')
const { gzipSync } = require('node:zlib')

const dist = path.resolve('.next')
const rootFiles = JSON.parse(fs.readFileSync(path.join(dist, 'build-manifest.json'), 'utf8')).rootMainFiles

function totals(files) {
  let raw = 0
  let gzip = 0
  for (const filename of files) {
    const input = fs.readFileSync(path.join(dist, filename))
    raw += input.byteLength
    gzip += gzipSync(input).byteLength
  }
  return { raw, gzip, files: files.size }
}

function measure(route) {
  const filename = path.join(dist, 'server/app', route, 'page_client-reference-manifest.js')
  globalThis.__RSC_MANIFEST = {}
  require(filename)
  const [manifest] = Object.values(globalThis.__RSC_MANIFEST)
  const js = new Set(rootFiles)
  const css = new Set()
  for (const { chunks } of Object.values(manifest.clientModules)) {
    if (!chunks.some(name => name.startsWith('static/chunks/app/'))) continue
    for (const name of chunks) if (name.endsWith('.js')) js.add(name)
  }
  for (const [entry, styles] of Object.entries(manifest.entryCSSFiles)) {
    if (entry.endsWith('/error') || entry.endsWith('/not-found')) continue
    for (const style of styles) css.add(style.path)
  }
  return { js: totals(js), css: totals(css) }
}

const routes = ['', 'software', 'products', 'music', 'blog', 'forum', 'games', 'cinema', 'login', 'admin/monitoring']
console.log(JSON.stringify(Object.fromEntries(routes.map(route => ['/' + route, measure(route)])), null, 2))
