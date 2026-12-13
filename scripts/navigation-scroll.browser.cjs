// Run against local Nova with at least one public story. Never use authenticated pages.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')

async function main() {
  const baseURL = 'http://localhost:3000'
  const browser = await chromium.launch({ channel: process.env.MOBOCOM_BROWSER_CHANNEL || undefined })
  try {
    const page = await browser.newPage({ baseURL, locale: 'fa-IR' })
    page.setDefaultNavigationTimeout(140000)
    await page.route('**/*', route => {
      const request = route.request()
      return new URL(request.url()).origin === baseURL && request.resourceType() !== 'image'
        ? route.continue() : route.abort()
    })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const story = page.locator('a.nv-story[href^="/blog/"]:visible').first()
    await expect(story).toBeVisible()
    await story.evaluate(link => link.scrollIntoView({ behavior: 'instant', block: 'center' }))
    assert.ok(await page.evaluate(() => scrollY > innerHeight))
    for (const link of [story, page.locator('a[href="/blog"]:visible').first(), page.locator('a[href="/"]:visible').first()]) {
      const destination = await link.evaluate(element => element.href)
      await link.click()
      await page.waitForURL(destination, { waitUntil: 'domcontentloaded' })
      await expect(page.locator('html')).toHaveAttribute('data-scroll-behavior', 'smooth')
      await expect(page.locator('main').first()).toBeVisible()
      // Sample painted frames so a smooth animation that starts at zero cannot pass.
      const offsets = await page.evaluate(async () => {
        const samples = []
        for (let i = 0; i < 20; i++) {
          await new Promise(requestAnimationFrame)
          samples.push(window.scrollY)
        }
        return samples
      })
      assert.equal(Math.max(...offsets), 0, 'A page change scrolled away from the top')
    }
    console.log('Nova story, magazine and home opened at the top')
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
