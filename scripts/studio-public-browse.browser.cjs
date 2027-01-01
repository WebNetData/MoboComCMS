// Manual, anonymous browser pass on the existing local review server. Never
// assign templates here. A native fallback is distinct from a published layout.
const fs = require('node:fs')
const { chromium } = require('@playwright/test')
const load = require('./connected-source-loader.cjs')()
const { DESIGN_DESTINATIONS } = load('src/modules/site/domain/page-destinations')
const { isBrowseSurface, isScopedBrowse, isForumBrowse, MEDIA_TERM_TAXONOMIES, COLLECTION_PATHS, FORUM_SCOPE_PATHS } = load('src/modules/site/domain/builder-surfaces')
const { TAXONOMY_INFO } = load('src/modules/taxonomy/domain/taxonomy')
const origin = 'http://localhost:3000'
const selected = new Set(process.argv.slice(2))
const scoped = selected.delete('--scoped')
const details = selected.delete('--details')
if (details && scoped) throw new Error('Choose either --details or --scoped')

// The cinema catalogue shares a slug route. Select from the filtered public
// listing and independently verify the record type on the detail page.
const owners = {
  movie: { parent: 'browse-movie', link: 'a.cn-poster', title: '.cn-detail-info h1', type: 'Movie' },
  series: { parent: 'browse-series', link: 'a.cn-poster', title: '.cn-detail-info h1', type: 'TVSeries' },
  track: { parent: 'browse-music', link: '.mu-tl-meta a:has(b)', title: '.mu-detail-inner:has(.mu-detail-cover:not(.is-album)) h1' },
  album: { parent: 'browse-music-albums', link: 'a.mu-album', title: '.mu-detail-inner:has(.mu-detail-cover.is-album) h1' },
  game: { parent: 'browse-games', link: 'a.gx-cover', title: '.gm-detail-info h1' },
  software: { parent: 'browse-software', link: '.sp-row-text h2 a', title: '.sp-hero-text h1' },
  celebrity: { link: '.cb-grid a', title: '.cb-profile-copy h1' },
  studio: { link: 'a.org-tile', title: '.org-profile-head h1' },
  'studio-reviews': { link: 'a.org-tile', title: '.org-page .org-heading h1' },
}
const destinations = DESIGN_DESTINATIONS.filter(({ surface }) => details
  ? Object.hasOwn(owners, surface)
  : isBrowseSurface(surface) && isScopedBrowse(surface) === scoped)
for (const id of selected) {
  if (!destinations.some(d => d.id === id)) throw new Error('Unknown browse destination for this mode: ' + id)
}

// Only use paths seen in public output. Ignore the sitemap host, which
// can point at a production domain even when running this check locally.
async function publicPaths(context) {
  const response = await context.request.get(origin + '/sitemap.xml', { maxRedirects: 0, timeout: 120000 })
  if (response.status() !== 200) throw new Error('Local sitemap unavailable')
  const xml = await response.text()
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1], origin).pathname)
}

async function sample(context, item, paths) {
  const { surface } = item
  const taxonomy = MEDIA_TERM_TAXONOMIES[surface]
  const prefix = taxonomy ? TAXONOMY_INFO[taxonomy].base + '/' : COLLECTION_PATHS[surface] ??
    FORUM_SCOPE_PATHS[surface]
  if (surface === 'browse-software-release') return paths.find(path => /^\/software\/[^/]+\/releases\/[1-9]\d*$/.test(path))
  if (!prefix) throw new Error('Missing public path for ' + surface)
  const matches = path => path.startsWith(prefix) && path.length > prefix.length && !path.endsWith('/')
  const found = paths.find(matches)
  if (found) return found
  const page = await context.newPage()
  try {
    await page.goto(new URL(item.href, origin).href, { waitUntil: 'domcontentloaded', timeout: 120000 })
    const links = await page.locator('a[href]').evaluateAll(nodes => nodes.filter(a => a.origin === location.origin).map(a => a.pathname))
    return links.find(matches)
  } finally {
    await page.close()
  }
}

async function detailSample(context, item, paths) {
  const { parent, link } = owners[item.surface]
  const directory = parent ? DESIGN_DESTINATIONS.find(d => d.surface === parent) : item
  const profile = item.surface === 'studio-reviews' ? /^\/studios\/\d+\/reviews$/
    : item.surface === 'studio' ? /^\/studios\/\d+$/ : item.surface === 'celebrity' ? /^\/celebrities\/[^/]+$/ : null
  const found = profile && paths.find(path => profile.test(path))
  if (found) return found

  const page = await context.newPage()
  try {
    const url = new URL(directory.href, origin)
    if (url.origin !== origin) throw new Error('Expected local listing')
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 })
    if (response?.status() !== 200 || page.url() !== url.href) return
    const href = await page.locator('main ' + link).evaluateAll(nodes =>
      nodes.find(a => a.origin === location.origin && !a.search && !a.hash)?.pathname)
    if (!href || item.surface !== 'studio-reviews') return href
    // A profile may have no public reviews. Follow only a link it exposes.
    const studio = new URL(href, origin)
    if (studio.origin !== origin || !/^\/studios\/\d+$/.test(studio.pathname)) return
    const result = await page.goto(studio.href, { waitUntil: 'domcontentloaded', timeout: 120000 })
    if (result?.status() !== 200 || page.url() !== studio.href) return
    return page.locator('main a[href]').evaluateAll((links, path) =>
      links.find(a => a.origin === location.origin && a.pathname === path)?.pathname, studio.pathname + '/reviews')
  } finally {
    await page.close()
  }
}

async function visit(context, { id, surface, href, directory }) {
  const page = await context.newPage()
  const row = { id, href, problems: [] }
  try {
    const url = new URL(href, origin)
    if (url.origin !== origin) throw new Error('Expected local route')
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 120000 })
    row.status = response?.status()
    if (row.status !== 200 || page.url() !== url.href || response.request().redirectedFrom()) {
      row.problems.push('unavailable-or-redirected')
      return row
    }
    await page.locator('h1').first().waitFor({ state: 'attached', timeout: 15000 })
    const wrapper = '.br-surface-' + surface
    const rendered = page.locator(wrapper)
    const count = await rendered.count()
    if (count > 1) row.problems.push('duplicate-layout')
    if (await page.locator('[data-frame-preview], .br-surface:not(' + wrapper + ')').count()) {
      row.problems.push('unexpected-layout')
    }
    const scope = count ? rendered.first() : page
    if (details) {
      const owner = owners[surface]
      const section = directory.slice(1)
      const shell = section === 'studios' ? 'main.md-page:is(.md-games, .md-software)' : 'main.md-page.md-' + section
      const heading = scope.locator(owner.title)
      if (await page.locator(shell).count() !== 1 || await page.locator(shell + ' ' + owner.title).count() !== 1) {
        row.problems.push('owner-shell')
      }
      if (await heading.count() !== 1 || !(await heading.first().textContent())?.trim()) row.problems.push('owner-title')
      if (owner.type) {
        const types = await scope.locator('script[type="application/ld+json"]').evaluateAll(scripts =>
          scripts.map(script => JSON.parse(script.textContent)['@type']).filter(type => type === 'Movie' || type === 'TVSeries'))
        if (types.length !== 1 || types[0] !== owner.type) row.problems.push('wrong-kind')
      }
    }
    if (await scope.locator('h1').count() !== 1 || await page.locator('h1').count() !== 1) row.problems.push('owner-heading')
    if (isForumBrowse(surface) && !await page.locator('.fx-main h1').count()) row.problems.push('forum-shell')
    const kind = url.searchParams.get('kind')
    if (kind === 'MOVIE' || kind === 'SERIES') {
      if (await scope.locator('[name=kind]').first().inputValue({ timeout: 3000 }) !== kind) row.problems.push('wrong-kind')
    }
    if (count && !await scope.locator('.br-doc').count()) row.problems.push('missing-document')
    row.render = count ? 'published-surface' : 'native'
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 940 })
      const measured = await scope.locator('h1').first().evaluate(async heading => {
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const r = heading.getBoundingClientRect()
        return { fits: r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1,
          overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth) }
      })
      if (!measured.fits) row.problems.push('heading-bounds-' + width)
      if (measured.overflow > 1) row.problems.push('overflow-' + width + '-' + measured.overflow)
    }
  } catch (error) {
    row.problems.push(error.message.split('\n')[0].slice(0, 150))
  } finally {
    await page.close()
  }
  return row
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  try {
    const context = await browser.newContext({ locale: 'fa-IR', serviceWorkers: 'block', viewport: { width: 1440, height: 940 } })
    await context.route('**/*', route => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin !== origin || req.method() !== 'GET' || req.headers()['next-router-prefetch'] ||
        url.pathname.startsWith('/api/') || ['image', 'media'].includes(req.resourceType())) return route.abort()
      return route.continue()
    })
    fs.mkdirSync('var', { recursive: true })
    const rows = []
    const paths = scoped || details ? await publicPaths(context) : []
    const report = 'var/studio-public-browse' + (details ? '-details' : scoped ? '-scoped' : '') + (selected.size ? '-subset' : '') + '.json'
    for (const item of destinations) {
      if (selected.size && !selected.has(item.id)) continue
      const href = details ? await detailSample(context, item, paths) : scoped ? await sample(context, item, paths) : item.href
      const row = href ? await visit(context, { ...item, href, directory: item.href }) : { id: item.id, problems: ['missing-public-sample'] }
      console.log(row.id, row.status, row.render, row.problems)
      rows.push(row)
      if (row.problems.length) process.exitCode = 1
      fs.writeFileSync(report, JSON.stringify({ total: DESIGN_DESTINATIONS.length, scoped, details, targets: destinations.length, rows }, null, 2))
    }
  } finally {
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
