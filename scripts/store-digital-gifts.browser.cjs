const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const f = JSON.parse(fs.readFileSync('var/professional/digital-gift.private.json', 'utf8'))
assert.equal(f.baseURL, 'http://localhost:3000')
const stage = process.argv[2]
assert(['buyer', 'pending', 'recipient'].includes(stage))
const out = 'var/professional/digital-gifts-browser'
fs.mkdirSync(out, { recursive: true })

async function main() {
  const browser = await chromium.launch({ channel: 'msedge' })
  try {
    const buyer = stage === 'buyer'
    const context = await browser.newContext({
      baseURL: f.baseURL, viewport: { width: buyer ? 390 : 1280, height: 900 }, locale: 'fa-IR', reducedMotion: 'reduce', timezoneId: 'Asia/Tehran',
    })
    await context.addCookies(f[buyer ? 'buyer' : 'recipient'])
    await context.addCookies([{ name: 'theme', value: buyer ? 'light' : 'dark', url: f.baseURL }])
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== f.baseURL) return /^(data|blob):/.test(url.protocol) ? route.continue() : route.abort()
      if (url.pathname === '/api/analytics/collect') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/') && !/^\/api\/(auth\/|me$|profile\/completion$|forwarder\/policy$|store\/orders\/\d+\/(?:digital-gifts$|lines\/\d+$)|me\/(?:store-gifts|virtual-purchases)(?:\/|$))/.test(url.pathname)) {
        return route.abort()
      }
      return route.continue()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(110000)
    page.setDefaultNavigationTimeout(175000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const observed = page.waitForResponse(item => item.url().includes(buyer ? '/lines/' : '/api/me/store-gifts'))
    await page.goto(buyer ? `/dashboard/orders/${f.orderId}` : '/dashboard/purchases', { waitUntil: 'domcontentloaded' })
    const first = await observed
    assert.equal(first.status(), 200)
    const summary = page.getByText('زمان‌بندی هدیهٔ دیجیتال', { exact: true })
    const panel = buyer ? page.locator('details').filter({ has: summary }) : page.getByRole('region', { name: 'هدیه‌های دیجیتال من' })
    if (buyer) {
      const endpoint = `/api/store/orders/${f.orderId}/digital-gifts`
      await summary.click()
      await panel.getByLabel('نام کاربری گیرنده').fill(f.username)
      await panel.getByLabel('پیام هدیه (اختیاری)').fill('هدیه برای تو')
      await panel.getByRole('button', { name: 'زمان دریافت به وقت تهران' }).click()
      const dialog = page.getByRole('dialog', { name: 'انتخاب تاریخ و ساعت شمسی' })
      const tomorrow = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran', dateStyle: 'short' }).format(new Date(Date.now() + 86400_000))
      const day = dialog.locator(`[data-day="${tomorrow}"]`)
      if (!await day.count()) await dialog.getByRole('button', { name: 'ماه بعد' }).click()
      await day.click()
      await dialog.getByLabel('ساعت').selectOption('12')
      await dialog.getByLabel('دقیقه').selectOption('00')
      await dialog.getByRole('button', { name: 'تأیید' }).click()
      const [saved] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith(endpoint) && item.request().method() === 'POST'),
        panel.getByRole('button', { name: 'ثبت زمان‌بندی' }).click(),
      ])
      assert.equal(saved.status(), 200, saved.status() === 200 ? undefined : await saved.text())
      const { gift } = await saved.json()
      assert.equal(gift.releaseAt, tomorrow + 'T08:30:00.000Z')
      await panel.getByText('زمان‌بندی هدیه ثبت شد.').waitFor()
      await panel.getByRole('button', { name: 'لغو زمان‌بندی' }).waitFor()
      assert(await panel.getByText('@' + f.username).isVisible())
    } else {
      const listed = await first.json()
      assert(!JSON.stringify(listed).includes(f.code))
      if (stage === 'pending') {
        assert.deepEqual(listed.gifts, [])
        assert.equal(await panel.count(), 0)
        fs.writeFileSync(`${out}/pending.json`, JSON.stringify({ stage, gifts: 0, errors }))
        assert.deepEqual(errors, [])
        console.log('Recipient dashboard hides the unreleased gift')
        return
      }
      assert.equal(listed.gifts[0]?.id, f.giftId)
      await panel.getByText('هدیه برای تو').waitFor()
      assert.equal(await panel.getByText(f.code).count(), 0)
      const [opened] = await Promise.all([
        page.waitForResponse(item => item.url().endsWith(`/api/me/store-gifts/${f.giftId}`)),
        panel.getByRole('button', { name: 'باز کردن هدیه' }).click(),
      ])
      assert.equal(opened.status(), 200)
      assert.deepEqual(Object.keys((await opened.json()).gift).sort(), ['codes', 'files', 'id', 'message', 'name', 'releaseAt', 'variant'])
      await panel.getByText(f.code).waitFor()
      assert(!(await panel.innerText()).includes('۷۸۹٬۱۲۳'))
    }

    await page.evaluate(source => {
      const script = document.createElement('script')
      script.nonce = document.querySelector('script[nonce]')?.nonce || ''
      script.textContent = source
      document.head.appendChild(script)
    }, fs.readFileSync(require.resolve('axe-core'), 'utf8'))
    const violations = await panel.evaluate(root => window.axe.run(root, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    }).then(value => value.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await panel.screenshot({ path: `${out}/${stage}.png`, animations: 'disabled' })
    fs.writeFileSync(`${out}/${stage}.json`, JSON.stringify({ stage, violations, overflow, errors }))
    assert.deepEqual(errors, [])
    assert.deepEqual(violations, [])
    assert(!overflow)
    if (!buyer) {
      await panel.getByRole('button', { name: 'بستن جزئیات هدیه' }).click()
      assert.equal(await panel.getByText(f.code).count(), 0)
    }
    console.log('Digital gift browser experience passed', stage)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
