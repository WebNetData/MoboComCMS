// Local Nova with Persian as the source language. No accounts or external translation requests.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')

async function main() {
  const browser = await chromium.launch({ channel: process.env.MOBOCOM_BROWSER_CHANNEL || undefined })
  const baseURL = process.env.MOBOCOM_LANGUAGE_BASE_URL || 'http://localhost:3000'
  try {
    const page = await browser.newPage({ baseURL, locale: 'fa-IR', viewport: { width: 1366, height: 850 } })
    page.setDefaultNavigationTimeout(150000)
    page.setDefaultTimeout(150000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message.slice(0, 130)))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === new URL(baseURL).origin) return route.continue()
      if (url.hostname === 'translate.google.com') errors.push(url.hostname)
      return route.abort()
    })
    const html = page.locator('html')
    const panel = page.locator('.nv-mast .mc-lang-panel')
    const locationIs = path => page.waitForURL(url => url.pathname === path && url.search === '?view=home' && url.hash === '#world')
    assert.equal((await page.goto('/?view=home#world')).status(), 200)
    await expect(html).toHaveAttribute('dir', 'rtl')
    const menu = page.locator('.nv-mast .mc-lang-button')
    await expect(menu).toHaveCount(1)
    await expect(menu).toContainText('فارسی')
    await expect(async () => {
      if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click()
      await expect(page.locator('.mc-lang-option[lang="en"]')).toBeVisible({ timeout: 1000 })
    }).toPass({ timeout: 60000 })
    await expect(panel.locator('[lang="en"][role=option]')).toContainText('English')
    await expect(panel.locator('svg.mc-lang-option-flag').first()).toBeVisible()
    const gaps = panel.locator('.mc-lang-fill input')
    if (await gaps.count()) await gaps.uncheck()
    await page.locator('.mc-lang-option[lang="en"]').click()
    await locationIs('/en')
    await expect(html).toHaveAttribute('lang', 'en')
    await expect(html).toHaveAttribute('dir', 'ltr')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/en$/)
    await expect(page.locator('.nv-brand').first()).toHaveAttribute('href', '/en')
    await expect(page.locator('.nv-user').first()).toHaveAttribute('href', '/login')
    for (const width of [1366, 1024, 760, 390, 320]) {
      await page.setViewportSize({ width, height: 820 })
      await expect(menu).toBeVisible()
      await expect(menu).toContainText('English')
      await menu.click()
      await expect(panel).toBeVisible()
      await expect.poll(() => panel.evaluate(element => {
        const box = element.getBoundingClientRect()
        return box.x >= 0 && box.right <= innerWidth && box.bottom <= innerHeight
      })).toBe(true)
      await page.keyboard.press('Escape')
      await expect(menu).toBeFocused()
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    }
    await menu.click()
    await panel.locator('[lang="fa"][role=option]').click()
    await locationIs('/')
    await expect(html).toHaveAttribute('dir', 'rtl')
    assert.deepEqual(errors, [])
    console.log('Nova: language switch, canonical, filters, fragment, RTL return, 5 widths and no external translation passed')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
