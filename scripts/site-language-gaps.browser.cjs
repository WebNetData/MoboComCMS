// Local public Nova with Google Translate enabled, English selected and a source-only article.
// The provider is intercepted locally. This checks hand-off, not translation quality.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')

async function main() {
  const browser = await chromium.launch({ channel: process.env.MOBOCOM_BROWSER_CHANNEL || undefined })
  const baseURL = process.env.MOBOCOM_LANGUAGE_BASE_URL || 'http://localhost:3000'
  try {
    const page = await browser.newPage({ baseURL, locale: 'fa-IR', viewport: { width: 1366, height: 840 } })
    page.setDefaultNavigationTimeout(150000)
    page.setDefaultTimeout(150000)
    const errors = []
    let attempts = 0
    page.on('pageerror', error => { errors.push(error.message.slice(0, 100)); console.error(error.message.slice(0, 100)) })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === new URL(baseURL).origin) {
        if (route.request().resourceType() === 'image') return route.abort()
        if (/^\/api\/(?:promo|metrics|popups|media)\//.test(url.pathname)) return route.fulfill({ json: {} })
        return route.continue()
      }
      if (url.href.startsWith('https://translate.google.com/translate_a/element.js?')) {
        attempts++
        return route.fulfill({ contentType: 'application/javascript', body: `
          window.google = { translate: { TranslateElement: function(options) {
            if (options.pageLanguage !== 'fa' || !options.includedLanguages.split(',').includes('en')) throw Error('wrong locale')
            document.documentElement.dataset.fixture = 'ready'
          }}}
          window.mcTranslateInit()
        ` })
      }
      return route.abort()
    })
    assert.equal((await page.goto('/', { waitUntil: 'domcontentloaded' })).status(), 200)
    const menu = page.locator('.nv-mast .mc-lang-button')
    const panel = page.locator('.nv-mast .mc-lang-panel')
    await expect(async () => {
      if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click()
      await expect(menu).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 })
    }).toPass({ timeout: 60000 })
    console.log('Language choices ready')
    await panel.locator('.mc-lang-fill input').check()
    await panel.locator('[lang=en][role=option]').click({ noWaitAfter: true })
    await page.waitForURL('**/en', { waitUntil: 'domcontentloaded' })
    console.log('English home loaded')
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-fixture', 'ready', { timeout: 30000 })
    assert.equal(attempts, 1)
    const story = page.locator('a.nv-story[href^="/blog/"]').first()
    const href = await story.getAttribute('href')
    await story.click({ noWaitAfter: true })
    await page.waitForURL(url => url.pathname === new URL(href, baseURL).pathname, { waitUntil: 'domcontentloaded' })
    console.log('Source article loaded')
    await expect(html).toHaveAttribute('data-fixture', 'ready', { timeout: 30000 })
    await expect(html).toHaveAttribute('dir', 'ltr')
    await expect(html).toHaveAttribute('lang', 'en')
    await expect(page.locator('main h1').first()).toBeVisible()
    assert.equal(attempts, 2)
    await menu.click()
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), panel.locator('[lang=fa][role=option]').click({ noWaitAfter: true })])
    await expect(html).toHaveAttribute('dir', 'rtl')
    assert.equal((await page.context().cookies()).some(row => row.name === 'googtrans'), false)
    assert.equal(attempts, 2)
    assert.deepEqual(errors, [])
    console.log('Guest selected English, provider activated once per document, article retained English, Persian cleared translation')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
