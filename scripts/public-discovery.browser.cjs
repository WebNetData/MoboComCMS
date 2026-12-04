// Local browser proof. Seed via the "seed" command on a disposable PostgreSQL first.
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')

const slug = 'discovery-polish-fixture'
const sections = [
  { section: 'cinema', title: 'فیلم آزمایشی مرور آثار', card: '.cn-poster' },
  { section: 'music', title: 'آهنگ آزمایشی مرور آثار', card: '.mu-tracklist' },
  { section: 'games', title: 'بازی آزمایشی مرور آثار', card: '.gx-cover' },
  { section: 'software', title: 'نرم‌افزار آزمایشی مرور آثار', card: '.sp-row' },
]

async function seed(clear) {
  const url = new URL(process.env.DATABASE_URL)
  assert.match(url.pathname, /^\/(?:audit|mobocom_public_discovery_test_[\w]+)$/)
  const { PrismaClient } = require('@prisma/client')
  const db = new PrismaClient()
  try {
    const owners = [db.cinemaTitle, db.musicTrack, db.gameTitle, db.softwareTitle]
    if (clear) {
      for (const owner of owners) await owner.deleteMany({ where: { slug: { in: [slug, slug + '-draft'] } } })
      await db.musicArtist.deleteMany({ where: { slug } })
      return
    }
    const artist = await db.musicArtist.upsert({ where: { slug }, update: {}, create: { slug, name: 'هنرمند آزمایشی' } })
    const details = [{ kind: 'MOVIE', year: 2025 }, { artistId: artist.id, audioUrl: '/sample-ui.mp3' },
      { platforms: 'PC' }, { platforms: 'Windows', version: '2.4.0' }]
    for (const [index, owner] of owners.entries()) {
      const { title } = sections[index]
      const live = { title, ...details[index], status: 'PUBLISHED', publishedAt: new Date(Date.now() - 60000) }
      await owner.upsert({ where: { slug }, update: live, create: { slug, ...live } })
      const draft = { ...live, title: 'عنوان ساختگی منتشرنشده', status: 'DRAFT' }
      await owner.upsert({ where: { slug: slug + '-draft' }, update: draft, create: { slug: slug + '-draft', ...draft } })
    }
  } finally { await db.$disconnect() }
}

async function check() {
  const { chromium } = require('playwright')
  const axe = require('axe-core').source
  const baseURL = process.env.MOBOCOM_DISCOVERY_BASE || 'https://127.0.0.1:3084/'
  const base = new URL(baseURL)
  assert.match(base.hostname, /^(127\.0\.0\.1|localhost)$/)
  const output = process.env.MOBOCOM_DISCOVERY_EVIDENCE
  const baseline = process.argv[2] === 'before'
  const emptyCatalog = process.argv[2] === 'empty'
  if (output) await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch({ args: ['--no-proxy-server'] })
  const report = []
  try {
    for (const width of emptyCatalog ? [390] : [390, 1440, ...(baseline ? [] : [320])]) {
      for (const theme of ['light', 'dark']) {
        const context = await browser.newContext({
          baseURL, locale: 'fa-IR', ignoreHTTPSErrors: true, colorScheme: theme,
          viewport: { width, height: 900 }, reducedMotion: width === 320 ? 'reduce' : 'no-preference',
        })
        try {
          await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort())
          await context.addCookies([{ name: 'theme', value: theme, url: baseURL }])
          const page = await context.newPage()
          const errors = []
          page.on('pageerror', error => errors.push(error.message))
          for (const { section, title, card } of sections) {
            const route = `/${section}/browse`
            const search = new URLSearchParams({ q: 'عنوان ساختگی منتشرنشده' })
            assert.equal((await page.goto(emptyCatalog ? route : route + '?' + search, { timeout: 90000 })).status(), 200, route)
            const empty = baseline && section === 'cinema'
              ? page.getByRole('heading', { name: 'اثری با این مشخصات پیدا نشد' }).locator('..')
              : page.locator('.md-empty').last()
            await empty.waitFor()
            assert.equal(await page.locator(card).filter({ hasText: 'عنوان ساختگی منتشرنشده' }).count(), 0)
            await page.evaluate(() => document.fonts.ready)
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
            if (output) await empty.screenshot({ path: path.join(output, `${section}-${theme}-${width}-empty.png`), animations: 'disabled', caret: 'initial' })
            const row = { section, width, theme, overflow }
            if (!baseline) {
              assert.equal(await page.locator('html').getAttribute('dir'), 'rtl', route)
              assert.ok(overflow <= 1, JSON.stringify(row))
              const sort = page.getByRole('navigation', { name: /مرتب‌سازی/ }).last()
              assert.equal(await sort.locator('[aria-current="page"]').count(), 1, route)
              await page.evaluate(axe)
              row.accessibility = await page.evaluate(async () => (await axe.run('.md-empty', {
                runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
              })).violations.map(rule => rule.id))
              assert.deepEqual(row.accessibility, [], JSON.stringify(row))
              if (emptyCatalog) {
                assert.equal(await empty.getByRole('link').count(), 0, 'no dead-end reset action when the catalog is empty')
                await page.goto(`/${section}`)
                const landing = page.locator('.md-empty--panel').first()
                await landing.waitFor()
                if (output) await landing.screenshot({ path: path.join(output, `${section}-${theme}-390-landing.png`), animations: 'disabled', caret: 'initial' })
                report.push({ ...row, emptyCatalog: true, landing: true })
                continue
              }
              const action = empty.getByRole('link')
              assert.equal(await action.getAttribute('href'), route)
              const focus = await action.evaluate(element => {
                element.focus()
                const css = getComputedStyle(element)
                return { outline: css.outlineStyle, duration: css.transitionDuration, height: element.getBoundingClientRect().height }
              })
              assert.equal(focus.outline, 'solid')
              assert.ok(focus.height >= 44)
              if (width === 320) assert.equal(focus.duration, '0s')
              await action.press('Enter')
              await page.waitForURL(new URL(route, baseURL).href)
              const populated = page.locator(card).filter({ hasText: title }).first()
              await populated.waitFor()
              assert.equal(await page.locator('.md-empty__action').count(), 0)
              row.recovered = true
              if (output && width === 390) await populated.screenshot({
                path: path.join(output, `${section}-${theme}-${width}-populated.png`), animations: 'disabled', caret: 'initial',
              })
            }
            report.push(row)
          }
          assert.deepEqual(errors, [], `${width} ${theme}`)
        } finally { await context.close() }
      }
    }
    if (output) await fs.writeFile(path.join(output, 'receipt.json'), JSON.stringify(report, null, 2) + '\n')
    console.log(`Public discovery ${baseline ? 'baseline' : 'verified'}: ${report.length} browser observations.`)
  } finally { await browser.close() }
}

const command = process.argv[2]
const run = ['seed', 'unseed'].includes(command) ? seed(command === 'unseed') : check()
run.catch(error => {
  console.error(error)
  process.exitCode = 1
})
