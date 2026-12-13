// Local Nova fixture with an untranslated story and en + ar configured.
// The synthetic cookie exercises the private document branch, not account authentication.
const assert = require('node:assert/strict')
const { chromium, expect } = require('@playwright/test')

async function main() {
  const baseURL = 'http://localhost:3000'
  const browser = await chromium.launch({ channel: process.env.MOBOCOM_BROWSER_CHANNEL || undefined })
  try {
    const page = await browser.newPage({ baseURL, locale: 'fa-IR', viewport: { width: 1366, height: 840 } })
    page.setDefaultNavigationTimeout(150000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message.slice(0, 100)))
    await page.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.hostname === 'translate.google.com') errors.push('unexpected widget')
      return url.origin === baseURL && request.resourceType() !== 'image' ? route.continue() : route.abort()
    })
    const privateDocument = () => page.context().addCookies([
      { name: 'next-auth.session-token', value: 'fixture-private-document', url: baseURL },
    ])
    const panel = page.locator('.nv-mast .mc-lang-panel')
    const html = page.locator('html')
    async function open(path, lang, direction) {
      await privateDocument()
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' })
      assert.equal(response.status(), 200)
      await expect(html).toHaveAttribute('translate', 'no')
      await expect(html).toHaveAttribute('lang', lang)
      await expect(html).toHaveAttribute('dir', direction)
      await expect(panel.locator('[role=option][lang=ar]')).toHaveCount(1)
      await expect(panel.locator('[role=option][lang=en]')).toHaveCount(1)
      await expect(page.locator('#mc-translate-script')).toHaveCount(0)
    }
    await open('/blog', 'fa', 'rtl')
    const story = await page.locator('a[href*="/blog/"]').evaluateAll(anchors =>
      anchors.map(a => a.pathname).find(path => /^\/blog\/[^/]+$/.test(path)))
    assert.ok(story, 'The fixture needs a public Persian article')
    await open(story, 'fa', 'rtl')
    await expect(panel.locator('[lang=en][role=option] small')).toHaveText('فهرست')
    for (const [path, lang, dir] of [['/en/blog', 'en', 'ltr'], ['/ar', 'ar', 'rtl'], ['/ar/blog', 'ar', 'rtl']]) {
      if (lang === 'ar') await page.setViewportSize({ width: 390, height: 820 })
      await open(path, lang, dir)
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)
      await expect(page.locator('link[hreflang]')).toHaveCount(0)
      await expect(page.locator('main .prose a[hreflang=fa]')).toBeVisible()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    }
    await privateDocument()
    const missing = await page.goto('/fr/blog/never-published-edition-fixture', { waitUntil: 'domcontentloaded' })
    assert.equal(missing.status(), 404)
    await expect(page.locator('link[hreflang]')).toHaveCount(0)
    assert.deepEqual(errors, [])
    console.log('Nova private document, index labels, empty editions, directions and missing slug passed')
  } finally { await browser.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
