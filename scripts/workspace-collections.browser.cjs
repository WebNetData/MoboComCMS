// Use only with a disposable workspace database and synthetic member/admin sessions.
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('playwright')
const axe = require('axe-core').source

const baseURL = process.env.MOBOCOM_COLLECTIONS_BASE_URL || 'https://127.0.0.1:3084/'
const origin = new URL(baseURL).origin
const stage = process.argv[2]
const evidence = process.env.MOBOCOM_COLLECTIONS_EVIDENCE
assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/)
assert.ok(['before', 'after'].includes(stage) && evidence && process.env.MOBOCOM_COLLECTIONS_SESSIONS)

const variants = [
  { width: 320, theme: 'light' },
  { width: 390, theme: 'dark' },
  { width: 1440, theme: 'light' },
  { width: 1440, theme: 'dark' },
]
const paths = { member: '/dashboard/collections', admin: '/admin/collections' }
const sections = stage === 'before'
  ? { member: '.collections-manage', admin: '.collections-admin' }
  : { member: '[data-workspace-collections="member"]', admin: '[data-workspace-collections="editorial"]' }
const title = 'فیلم و موسیقی · Archive 2026'
const adminTitle = 'پیش‌نویس تحریریه · Studio 2026'
const results = []

async function open(browser, session, { width, theme }) {
  const context = await browser.newContext({
    baseURL, ignoreHTTPSErrors: true, viewport: { width, height: 900 }, colorScheme: theme,
    reducedMotion: width === 320 ? 'reduce' : 'no-preference', serviceWorkers: 'block',
  })
  await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  await context.addCookies([
    { name: '__Secure-next-auth.session-token', value: session, secure: true, url: baseURL },
    { name: 'theme', value: theme, url: baseURL },
    { name: 'lang', value: 'fa', url: baseURL },
  ])
  return context
}

async function visit(page, surface, content) {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  const response = await page.goto(paths[surface])
  assert.equal(response.status(), 200)
  await page.getByText(content, { exact: true }).first().waitFor({ timeout: 15000 }).catch(async (error) => {
    throw new Error(`${error.message}\n${page.url()}: ${(await page.locator('body').innerText()).slice(0, 600)}\n${errors.join('\n')}`)
  })
  await page.evaluate(() => document.fonts.ready)
}

async function measure(page, surface, variant, state) {
  const { width, theme } = variant
  const row = { surface, width, theme, state }
  row.geometry = await page.locator(sections[surface]).evaluate((element) => {
    const root = document.documentElement
    return {
      dir: root.dir,
      theme: root.dataset.theme,
      overflow: Math.max(root.scrollWidth, document.body.scrollWidth) - root.clientWidth,
      rightOverflow: Math.round(Math.max(0, element.getBoundingClientRect().right - root.clientWidth)),
      leftOverflow: Math.round(Math.max(0, -element.getBoundingClientRect().left)),
    }
  })
  assert.equal(row.geometry.dir, 'rtl')
  assert.equal(row.geometry.theme, theme)
  if (stage === 'after') {
    assert.ok(Math.max(row.geometry.overflow, row.geometry.rightOverflow, row.geometry.leftOverflow) <= 1, JSON.stringify(row))
    await page.evaluate(axe)
    row.violations = await page.evaluate(async (selector) => (await axe.run(selector, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })), sections[surface])
    assert.deepEqual(row.violations, [], JSON.stringify(row))
    const formField = page.locator(sections[surface]).locator('input[type="text"], input:not([type])').first()
    await formField.focus()
    row.focus = await formField.evaluate((element) => {
      const style = getComputedStyle(element)
      return style.outlineStyle !== 'none' || style.boxShadow !== 'none'
    })
    assert.ok(row.focus, JSON.stringify(row))
    await formField.blur()
  }
  await page.screenshot({ path: path.join(evidence, `${surface}-${theme}-${width}-${state}.png`), fullPage: true, caret: 'initial' })
  results.push(row)
}

async function memberCreate(browser, session) {
  const context = await open(browser, session, variants[1])
  try {
    const page = await context.newPage()
    await visit(page, 'member', 'هنوز مجموعه‌ای نساخته‌اید.')
    await page.route('**/api/collections', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      await route.fulfill({ status: 503, json: { error: 'ساخت آزمایشی ناموفق بود.' } })
    }, { times: 1 })
    const titleField = page.getByLabel('عنوان', { exact: true })
    const submit = page.getByRole('button', { name: 'ساخت مجموعه', exact: true })
    await titleField.fill(title)
    await page.getByLabel('نمایش', { exact: true }).selectOption('PUBLIC')
    await submit.click()
    await page.getByRole('alert').filter({ hasText: 'مجموعه ساخته نشد.' }).waitFor()
    await page.screenshot({ path: path.join(evidence, 'member-dark-390-error.png'), fullPage: true, caret: 'initial' })
    assert.equal(await titleField.inputValue(), title)
    await submit.focus()
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/collections\/\d+$/)
    assert.match(await page.getByRole('heading', { level: 1 }).innerText(), /Archive 2026/)
    const itemFixture = JSON.parse(await fs.readFile(process.env.MOBOCOM_COLLECTIONS_ITEM, 'utf8'))
    assert.match(itemFixture.item, /^track:\d+$/)
    const added = await context.request.post(`/api${new URL(page.url()).pathname}/items`, {
      headers: { origin }, data: { item: itemFixture.item },
    })
    assert.equal(added.status(), 200)
    const denied = await context.request.get('/api/admin/collections')
    assert.ok([401, 403].includes(denied.status()), `Unexpected admin response: ${denied.status()}`)
  } finally { await context.close() }
}

async function adminActions(browser, session) {
  const context = await open(browser, session, variants[0])
  try {
    const page = await context.newPage()
    let release
    const paused = new Promise((resolve) => { release = resolve })
    await page.route('**/api/admin/collections?page=1', async (route) => {
      await paused
      await route.fulfill({ status: 503, json: { error: 'Fixture read failure' } })
    }, { times: 1 })
    await page.goto(paths.admin)
    await page.getByRole('status').filter({ hasText: 'در حال بارگذاری…' }).waitFor()
    release()
    await page.getByRole('alert').filter({ hasText: 'فهرست مجموعه‌ها بارگذاری نشد.' }).waitFor()
    await page.screenshot({ path: path.join(evidence, 'admin-light-320-error.png'), fullPage: true, caret: 'initial' })
    const retry = page.getByRole('button', { name: 'تلاش دوباره', exact: true })
    await retry.focus()
    await page.keyboard.press('Enter')
    const member = page.locator('.collections-admin-list li').filter({ hasText: title })
    const feature = await Promise.all([
      page.waitForResponse((response) => /\/api\/admin\/collections\/\d+\/feature$/.test(response.url()) && response.request().method() === 'PUT'),
      member.getByRole('button', { name: 'انتخاب تحریریه', exact: true }).click(),
    ])
    assert.equal(feature[0].status(), 200)
    await member.getByRole('button', { name: 'حذف از منتخب‌ها', exact: true }).waitFor()
    await member.getByRole('button', { name: 'حذف از منتخب‌ها', exact: true }).click()
    await member.getByRole('button', { name: 'انتخاب تحریریه', exact: true }).waitFor()
    await page.getByLabel('عنوان مجموعهٔ تازه', { exact: true }).fill(adminTitle)
    await page.getByRole('button', { name: 'ساخت پیش‌نویس', exact: true }).click()
    await page.waitForURL(/\/admin\/collections\/\d+$/)
    assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), adminTitle)
  } finally { await context.close() }
}

async function main() {
  await fs.mkdir(evidence, { recursive: true })
  const sessions = JSON.parse(await fs.readFile(process.env.MOBOCOM_COLLECTIONS_SESSIONS, 'utf8'))
  const browser = await chromium.launch({ args: ['--no-proxy-server'] })
  try {
    for (const [surface, text] of Object.entries({ member: 'هنوز مجموعه‌ای نساخته‌اید.', admin: 'هنوز مجموعه‌ای برای سایت نساخته‌اید.' })) {
      for (const variant of variants) {
        const context = await open(browser, sessions[surface], variant)
        try {
          const page = await context.newPage()
          await visit(page, surface, text)
          await measure(page, surface, variant, 'empty')
        } finally { await context.close() }
      }
    }
    if (stage === 'after') {
      await memberCreate(browser, sessions.member)
      await adminActions(browser, sessions.admin)
      for (const [surface, text] of Object.entries({ member: title, admin: adminTitle })) {
        for (const variant of variants) {
          const context = await open(browser, sessions[surface], variant)
          try {
            const page = await context.newPage()
            await visit(page, surface, text)
            await measure(page, surface, variant, 'populated')
          } finally { await context.close() }
        }
      }
    }
    await fs.writeFile(path.join(evidence, 'receipt.json'), JSON.stringify({ stage, results, actions: stage === 'after' }, null, 2) + '\n')
    console.log(`Workspace collections ${stage} passed (${results.length} views).`)
  } finally { await browser.close() }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
