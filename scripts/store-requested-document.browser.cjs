const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/requested-document.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['request', 'upload', 'submitted', 'correct', 'corrected', 'replace', 'resubmitted', 'accept', 'history'].includes(stage))
const staff = ['request', 'correct', 'corrected', 'accept'].includes(stage)
const folder = 'var/professional/requested-document-browser'
fs.mkdirSync(folder, { recursive: true })
const original = Buffer.from('%PDF-1.4\nSynthetic test document\n%%EOF')
const revised = Buffer.from('%PDF-1.4\nSynthetic corrected test document\n%%EOF')
const label = 'مدرک آزمایشی سفارش'

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  let page
  try {
    const context = await browser.newContext({
      baseURL: f.baseURL, viewport: { width: staff ? 1440 : 390, height: 980 }, locale: 'fa-IR', reducedMotion: 'reduce', acceptDownloads: true,
    })
    await context.addCookies(f[staff ? 'staff' : 'buyer'])
    await context.addCookies([{ name: 'theme', value: staff || stage === 'replace' ? 'dark' : 'light', url: f.baseURL }])
    await context.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
      if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/') &&
        !/^\/api\/(auth\/|me$|profile\/completion$|forwarder\/policy$)/.test(url.pathname) &&
        !/\/secure-requests$|\/expert-ticket$|\/conversation$|^\/api\/admin\/store\/orders\/\d+$/.test(url.pathname)) {
        return route.abort()
      }
      return route.continue()
    })
    page = await context.newPage()
    page.setDefaultTimeout(110000)
    page.setDefaultNavigationTimeout(175000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${staff ? '/admin/store' : '/dashboard'}/orders/${f.orderId}`, { waitUntil: 'domcontentloaded' })
    const panel = page.getByRole('region', { name: 'درخواست امن اطلاعات' })
    const row = panel.locator('ul > li').filter({ hasText: label }).first()
    async function accessibility() {
      await page.evaluate(source => {
        if (window.axe) return
        const script = document.createElement('script')
        script.nonce = document.querySelector('script[nonce]')?.nonce || ''
        script.textContent = source
        document.head.appendChild(script)
      }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
      return panel.evaluate(root => window.axe.run(root, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      }).then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
    }
    async function post(button, status) {
      const [response] = await Promise.all([
        page.waitForResponse(item => item.url().includes('/secure-requests') && item.request().method() === 'POST'),
        panel.getByRole('button', { name: button, exact: true }).click(),
      ])
      assert.equal(response.status(), status, response.status() === status ? undefined : await response.text())
    }

    if (stage === 'request') {
      await panel.getByLabel('چه چیزی از مشتری لازم است؟').fill(label)
      await panel.getByLabel('نوع پاسخ').selectOption('DOCUMENT')
      await post('درخواست از مشتری', 201)
      await row.getByText('منتظر پاسخ مشتری').waitFor()
    }
    if (stage === 'upload' || stage === 'replace') {
      const replacing = stage === 'replace'
      if (replacing) await row.getByText('مدرک خوانا نیست').waitFor()
      await row.getByLabel(replacing ? 'نسخهٔ اصلاح‌شدهٔ مدرک' : 'فایل مدرک').waitFor()
      assert.deepEqual(await accessibility(), [])
      await row.getByLabel(replacing ? 'نسخهٔ اصلاح‌شدهٔ مدرک' : 'فایل مدرک').setInputFiles({
        name: 'synthetic-order-document.pdf', mimeType: 'application/pdf', buffer: replacing ? revised : original,
      })
      await post('ارسال امن مدرک', 201)
      await page.reload({ waitUntil: 'domcontentloaded' })
      await row.getByText('دریافت شد، در انتظار بررسی').waitFor()
    }
    if (stage === 'submitted' || stage === 'resubmitted') {
      await row.getByText('دریافت شد، در انتظار بررسی').waitFor()
      if (stage === 'resubmitted') await row.getByText('نیازمند اصلاح', { exact: true }).waitFor()
      assert.equal(await row.locator('input[type=file]').count(), 0)
    }
    if (stage === 'corrected') {
      await row.getByText('نیازمند اصلاح', { exact: true }).waitFor()
      assert.equal(await row.getByRole('link', { name: 'دریافت فایل مدرک' }).count(), 0)
    }
    if (stage === 'correct' || stage === 'accept') {
      await row.getByRole('link', { name: 'دریافت فایل مدرک' }).waitFor()
      assert.deepEqual(await accessibility(), [])
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        row.getByRole('link', { name: 'دریافت فایل مدرک' }).click(),
      ])
      assert.match(download.suggestedFilename(), /^order-document-\d+\.pdf$/)
      assert.deepEqual(fs.readFileSync(await download.path()), stage === 'correct' ? original : revised)
      await download.delete()
      if (stage === 'correct') {
        await row.getByLabel('دلیل اصلاح').selectOption('ILLEGIBLE')
        await post('درخواست اصلاح مدرک', 200)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await row.getByText('نیازمند اصلاح').waitFor()
      } else {
        await post('تأیید مدرک', 200)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await row.getByText('تأیید شد', { exact: true }).waitFor()
      }
    }
    if (stage === 'history') {
      await row.getByText('نیازمند اصلاح').waitFor()
      await row.getByText('تأیید شد', { exact: true }).waitFor()
      assert.equal(await row.locator('input[type=file]').count(), 0)
    }
    const violations = await accessibility()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await panel.screenshot({ path: `${folder}/${stage}.png`, animations: 'disabled' })
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    fs.writeFileSync(`${folder}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors }))
    console.log('Verified requested document', stage)
  } catch (error) {
    if (page) {
      await page.screenshot({ path: `${folder}/${stage}-failed.png`, timeout: 5000 }).catch(() => undefined)
      const state = await page.evaluate(() => ({
        path: location.pathname,
        panel: !!document.querySelector('[aria-labelledby^="secure-title-"]'),
        scripts: document.scripts.length,
      })).catch(() => ({}))
      console.error(JSON.stringify(state))
    }
    throw error
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
