// Local Nova with Persian as the source language. No accounts or external translation requests.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')

async function main() {
  const browser = await chromium.launch({ channel: process.env.MOBOCOM_BROWSER_CHANNEL || undefined })
  const baseURL = process.env.MOBOCOM_LANGUAGE_BASE_URL || 'http://localhost:3000'
  try {
    const page = await browser.newPage({ baseURL, locale: 'fa-IR', viewport: { width: 1366, height: 850 } })
    page.setDefaultNavigationTimeout(150000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message.slice(0, 130)))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === new URL(baseURL).origin) return route.continue()
      if (url.hostname === 'translate.google.com') errors.push(url.hostname)
      return route.abort()
    })
    const html = page.locator('html')
    const select = page.locator('.nv-mast .mc-native-choice select')
    const locationIs = path => page.waitForURL(url => url.pathname === path && url.search === '?view=home' && url.hash === '#world')
    assert.equal((await page.goto('/?view=home#world')).status(), 200)
    await expect(html).toHaveAttribute('dir', 'rtl')
    const menu = page.locator('.nv-mast .mc-lang-button')
    if (await menu.count()) {
      await expect(async () => {
        if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click()
        await expect(page.locator('.mc-lang-option[lang="en"]')).toBeVisible({ timeout: 1000 })
      }).toPass({ timeout: 30000 })
      await page.locator('.mc-lang-option[lang="en"]').click()
    } else await select.selectOption('en')
    await locationIs('/en')
    await expect(html).toHaveAttribute('lang', 'en')
    await expect(html).toHaveAttribute('dir', 'ltr')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/en$/)
    await expect(page.locator('.nv-brand').first()).toHaveAttribute('href', '/en')
    await expect(page.locator('.nv-user').first()).toHaveAttribute('href', '/login')
    for (const width of [1366, 1024, 760, 390, 320]) {
      await page.setViewportSize({ width, height: 820 })
      await expect(select).toBeVisible()
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    }
    await select.selectOption('fa')
    await locationIs('/')
    await expect(html).toHaveAttribute('dir', 'rtl')
    assert.deepEqual(errors, [])
    console.log('Nova: language switch, canonical, filters, fragment, RTL return, 5 widths and no external translation passed')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
