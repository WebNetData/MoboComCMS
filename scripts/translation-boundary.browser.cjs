// Use synthetic sessions from an isolated PostgreSQL-backed site. The Google
// script is simulated and every external request is intercepted.
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('playwright')

const baseURL = process.env.MOBOCOM_TRANSLATION_BASE_URL || 'https://127.0.0.1:3084/'
const fixture = process.env.MOBOCOM_TRANSLATION_SESSIONS
const output = process.env.MOBOCOM_TRANSLATION_EVIDENCE
const origin = new URL(baseURL).origin
assert.match(new URL(baseURL).hostname, /^(127\.0\.0\.1|localhost)$/)
assert.ok(fixture, 'Provide the synthetic session fixture')

const googleStub = `
  window.google = { translate: { TranslateElement: function (options, element) {
    if (options.pageLanguage !== 'fa' || !document.getElementById(element)) throw new Error('Bad translation mount');
    const heading = document.querySelector('main h1, h1');
    if (heading && !heading.closest('[translate="no"]')) {
      const translated = document.createElement('span');
      translated.dataset.translationFixtureText = 'true';
      translated.textContent = 'Translated public heading';
      heading.replaceChildren(translated);
    }
    document.documentElement.dataset.translationFixture = 'loaded';
  } } };
  window.mcTranslateInit();
`

async function openContext(browser, { token, theme = 'light', width = 1440, translated = false, provider = 'success', ...options } = {}) {
  const context = await browser.newContext({
    baseURL, ignoreHTTPSErrors: true, viewport: { width, height: width < 600 ? 844 : 1000 },
    locale: 'en-US', colorScheme: theme, ...options,
  })
  const attempts = []
  let currentProvider = provider
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    if (url.origin === 'https://translate.google.com' && url.pathname === '/translate_a/element.js') {
      attempts.push(url.pathname)
      if (currentProvider === 'abort') return route.abort()
      if (currentProvider === 'throw') return route.fulfill({ contentType: 'application/javascript', body: 'window.google={translate:{TranslateElement:function(){throw new Error("fixture")}}}; window.mcTranslateInit();' })
      if (currentProvider === 'missing') return route.fulfill({ contentType: 'application/javascript', body: '/* no callback */' })
      return route.fulfill({ contentType: 'application/javascript', body: googleStub })
    }
    return route.abort()
  })
  const cookies = [{ name: 'theme', value: theme, url: baseURL }]
  if (translated) cookies.push({ name: 'googtrans', value: '/fa/en', url: baseURL })
  if (token) cookies.push({ name: '__Secure-next-auth.session-token', value: token, secure: true, url: baseURL })
  await context.addCookies(cookies)
  await context.addInitScript(() => { window.mobocomTranslationDocument = Math.random() })
  return { context, attempts, page: await context.newPage(), setProvider: value => { currentProvider = value } }
}

async function providerFailure(browser, report) {
  for (const provider of ['abort', 'throw', 'missing']) {
    const { context, page, attempts, setProvider } = await openContext(browser, { translated: true, width: 390, provider })
    try {
      assert.equal((await page.goto('/')).status(), 200)
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-translation-failed'), null, { timeout: 20_000 })
      assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
      assert.equal(await page.locator('html').getAttribute('lang'), 'fa')
      assert.equal(await page.locator('html').getAttribute('data-translated'), null)
      assert.equal(await page.locator('#mc-translate-script').count(), 0)
      assert.match(await page.locator('main h1, h1').first().innerText(), /[\u0600-\u06ff]/)
      assert.equal(attempts.length, 1)
      assert.ok((await context.cookies()).some(cookie => cookie.name === 'googtrans' && cookie.value === '/fa/en'))
      await page.locator('.mc-lang-button').click()
      assert.equal(await page.locator('.mc-lang-option[lang="fa"]').getAttribute('aria-selected'), 'true')
      if (provider === 'throw') {
        await page.locator('.mc-lang-option[lang="fa"]').click()
        await page.waitForFunction(() => document.documentElement.dir === 'rtl' && !document.documentElement.hasAttribute('data-translation-failed'))
        assert.equal((await context.cookies()).some(cookie => cookie.name === 'googtrans'), false)
        assert.equal(attempts.length, 1, 'choosing original Persian after failure does not reload the provider')
        report.push({ providerFailure: provider, fallback: 'original Persian', attempts: attempts.length })
        continue
      }
      setProvider('success')
      await page.locator('.mc-lang-option[lang="en"]').click()
      await expectPublicTranslation(page)
      assert.equal(attempts.length, 2)
      assert.equal(await page.locator('#mc-translate-script').count(), 1)
      await page.locator('.mc-lang-button').click()
      await page.locator('.mc-lang-option[lang="fa"]').click()
      await page.waitForFunction(() => document.documentElement.dir === 'rtl' && !document.documentElement.hasAttribute('data-translation-failed'))
      assert.equal((await context.cookies()).some(cookie => cookie.name === 'googtrans'), false)
      report.push({ providerFailure: provider, fallback: 'original Persian', attempts: attempts.length })
    } finally { await context.close() }
  }
}

async function expectPublicTranslation(page) {
  await page.waitForFunction(() => document.documentElement.dataset.translationFixture === 'loaded')
  assert.equal(await page.locator('html').getAttribute('dir'), 'ltr')
  assert.equal(await page.locator('#mc-translate-script').count(), 1)
}

async function capture(page, name) {
  if (!output) return
  await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled', caret: 'initial' })
}

async function navigation(browser, report) {
  const { context, page, attempts } = await openContext(browser)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const documentId = () => page.evaluate(() => window.mobocomTranslationDocument)
  try {
    assert.equal((await page.goto('/')).status(), 200)
    await page.locator('.mc-lang-button').waitFor({ state: 'visible' })
    await page.locator('.mc-lang-button').click()
    await page.locator('.mc-lang-option[lang="fa"]').waitFor()
    await page.keyboard.press('Escape')
    const original = await documentId()
    await page.locator('a[href="/products"]').filter({ visible: true }).first().click()
    await page.waitForURL('**/products')
    assert.equal(await documentId(), original, 'ordinary public navigation keeps the running application')
    assert.equal(attempts.length, 0)

    await page.locator('.mc-lang-button').click()
    await page.locator('.mc-lang-option[lang="fa"]').waitFor()
    await page.keyboard.press('End')
    assert.equal(await page.locator('.mc-lang-option:focus').count(), 1)
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.mc-lang-button:focus').count(), 1)
    await page.locator('.mc-lang-button').click()
    await page.locator('.mc-lang-option[lang="en"]').click()
    await expectPublicTranslation(page)
    assert.notEqual(await documentId(), original)
    assert.equal(await page.locator('[data-translation-fixture-text]').count(), 1)
    const translated = await documentId()
    await capture(page, 'public-translated-desktop')

    await page.locator('a[href="/"]').filter({ visible: true }).first().click()
    await page.waitForURL(baseURL)
    await expectPublicTranslation(page)
    assert.notEqual(await documentId(), translated, 'translated, shared links reload the document')
    const beforeLogin = attempts.length
    await page.locator('a[href^="/login"]').filter({ visible: true }).first().click()
    await page.waitForURL(/\/login(?:\?|$)/)
    assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')
    assert.equal(await page.locator('html').getAttribute('translate'), 'no')
    assert.equal(await page.locator('#mc-translate-script').count(), 0)
    assert.equal(await page.locator('[data-translation-fixture-text]').count(), 0)
    assert.equal(attempts.length, beforeLogin)
    await page.goto('/forum')
    await expectPublicTranslation(page)
    await page.locator('.mc-lang-button').click()
    await page.locator('.mc-lang-option[lang="fa"]').click()
    await page.waitForFunction(() => document.documentElement.dir === 'rtl' && !document.getElementById('mc-translate-script'))
    assert.equal(await page.locator('[data-translation-fixture-text]').count(), 0)
    assert.equal((await context.cookies()).some(cookie => cookie.name === 'googtrans'), false)
    assert.deepEqual(errors, [])
    report.push({ navigation: 'guest, translated, login, return, original', googleFixtureRequests: attempts.length })
  } finally { await context.close() }
}

async function privateSurfaces(browser, sessions, report) {
  const views = [
    { route: '/dashboard', token: sessions.member, name: 'account' },
    { route: '/cloud/dashboard', token: sessions.member, name: 'cloud' },
    { route: '/pay/merchant', token: sessions.member, name: 'pay' },
    { route: '/admin', token: sessions.admin, name: 'admin' },
  ]
  const configurations = views.flatMap(view => [1920, 390].flatMap(width => ['light', 'dark'].map(theme =>
    ({ ...view, width, theme }))))
  configurations.push({ route: '/', token: sessions.member, width: 1440, theme: 'light', name: '' })
  for (const { route, token, name, width, theme } of configurations) {
    const { context, page, attempts } = await openContext(browser, { token, translated: true, width, theme })
    try {
      await page.setExtraHTTPHeaders({ 'x-mobocom-translation-scope': 'public' })
      assert.equal((await page.goto(route)).status(), 200, route)
      const active = await page.evaluate(async () => Boolean((await (await fetch('/api/auth/session')).json()).user))
      assert.equal(active, true, route)
      assert.equal(await page.locator('html').getAttribute('dir'), 'rtl', route)
      assert.equal(await page.locator('html').getAttribute('translate'), 'no', route)
      assert.equal(await page.locator('.mc-lang-button, .mc-translate-button, #mc-translate-script').count(), 0, route)
      assert.deepEqual(attempts, [], route)
      if (name) {
        await page.locator('main :is(h1,h2,h3)').first().waitFor({ state: 'visible' })
        if (width === 390) {
          const menu = page.locator('button[aria-controls$="-mobile-navigation"]').first()
          await menu.click()
          assert.equal(await menu.getAttribute('aria-expanded'), 'true', route)
          await page.keyboard.press('Escape')
          await page.waitForFunction(() => document.querySelector('button[aria-controls$="-mobile-navigation"]')?.getAttribute('aria-expanded') === 'false')
        }
        await capture(page, `private-${name}-${width}-${theme}`)
      }
      report.push({ route, width, theme, authenticated: true, googleFixtureRequests: attempts.length })
    } finally { await context.close() }
  }
}

async function crossTabAndChat(browser, sessions, report) {
  const signedIn = await openContext(browser, { translated: true })
  try {
    const { context, page, attempts } = signedIn
    await page.goto('/')
    await expectPublicTranslation(page)
    const documentId = await page.evaluate(() => window.mobocomTranslationDocument)
    await context.addCookies([{ name: '__Secure-next-auth.session-token', value: sessions.member, secure: true, url: baseURL }])
    const accountTab = await context.newPage()
    await accountTab.goto('/dashboard')
    await page.waitForFunction(previous => window.mobocomTranslationDocument !== previous &&
      document.documentElement.getAttribute('translate') === 'no', documentId)
    assert.equal(await page.locator('#mc-translate-script').count(), 0)
    assert.equal(attempts.length, 1)
    report.push({ transition: 'session acquired in a second tab', translatedDocumentReplaced: true })
  } finally { await signedIn.context.close() }

  const chat = await openContext(browser, { translated: true })
  try {
    const { context, page, attempts } = chat
    await context.addCookies([{ name: 'mc_chat', value: sessions.chat, url: baseURL, secure: true, httpOnly: true }])
    const anonymousRead = page.waitForResponse(response => new URL(response.url()).pathname === '/api/chat')
    await page.goto('/')
    await expectPublicTranslation(page)
    assert.deepEqual((await (await anonymousRead).json()).messages, [])
    await page.locator('.lc-bubble').click()
    await page.waitForURL(/\?chat=1$/)
    await page.getByText('پیام آزمایشی خصوصی', { exact: true }).waitFor()
    assert.equal(await page.locator('html').getAttribute('translate'), 'no')
    assert.equal(await page.locator('#mc-translate-script').count(), 0)
    assert.equal(attempts.length, 1)
    report.push({ transition: 'existing guest chat', translatedDocumentReplaced: true })
  } finally { await chat.context.close() }
}

async function visualChecks(browser, report) {
  const axe = require('axe-core').source
  const routes = ['/', '/blog', '/music', '/cinema', '/cinema/browse?kind=SERIES', '/games', '/software', '/products', '/forum']
  for (const width of [1440, 390, 320]) {
    for (const theme of ['light', 'dark']) {
      const { context, page } = await openContext(browser, { width, theme, reducedMotion: width === 320 ? 'reduce' : 'no-preference' })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      try {
        for (const route of width === 320 ? ['/', '/cinema/browse?kind=SERIES', '/products'] : routes) {
          assert.equal((await page.goto(route)).status(), 200, route)
          await page.locator('.mc-lang-button').waitFor({ state: 'visible' })
          await page.evaluate(() => document.fonts.ready)
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
          assert.ok(overflow <= 0, `${route} ${width} ${theme} overflow: ${overflow}`)
          await page.evaluate(axe)
          const findings = await page.evaluate(async () => (await axe.run(document, { runOnly: ['color-contrast', 'label-content-name-mismatch'] })).violations
            .flatMap(rule => rule.nodes.map(node => ({ rule: rule.id, target: node.target }))))
          const touched = findings.filter(finding => finding.target.flat().some(target => /mb-brand|Footer_brand|mc-lang-yes|mc-translate-yes|discovery_submit/.test(target)))
          assert.deepEqual(touched, [], `${route} ${width} ${theme}`)
          if (route === '/products') {
            const trust = page.locator('.sx-landing > .sx-trust')
            const style = await trust.evaluate(element => {
              const { opacity, animationName } = getComputedStyle(element)
              return { opacity, animationName }
            })
            assert.equal(style.opacity, '1')
            if (width === 320) assert.equal(style.animationName, 'none')
            assert.deepEqual(findings, [], `Store trust text remains legible at ${width}px in ${theme}`)
            if (width === 390 && output) {
              await trust.screenshot({
                path: path.join(output, `store-trust-${width}-${theme}.png`),
                animations: 'disabled', caret: 'initial',
              })
            }
          }
          if (route.startsWith('/cinema/browse')) {
            const action = page.locator('button[class*="discovery_submit"]')
            const style = await action.evaluate(button => {
              const { backgroundImage, color, transitionDuration } = getComputedStyle(button)
              return { backgroundImage, color, transitionDuration }
            })
            assert.match(style.backgroundImage, /linear-gradient/)
            assert.equal(style.color, 'rgb(255, 255, 255)')
            if (width === 320) assert.equal(style.transitionDuration, '0s')
            if (width === 390) {
              await action.scrollIntoViewIfNeeded()
              await capture(page, `cinema-action-${width}-${theme}`)
              await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
            }
          }
          if (route === '/' || route.startsWith('/cinema/browse')) {
            const name = route === '/' ? 'public-home' : 'cinema-discovery'
            await capture(page, `${name}-${width}-${theme}`)
          }
          report.push({ route, width, theme, overflow, findings })
        }
        assert.deepEqual(errors, [], `visual viewport ${width} ${theme}`)
      } finally { await context.close() }
    }
  }
}

async function main() {
  const sessions = JSON.parse(await fs.readFile(fixture, 'utf8'))
  if (output) await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch({ args: ['--no-proxy-server'] })
  const report = []
  try {
    await navigation(browser, report)
    await providerFailure(browser, report)
    await privateSurfaces(browser, sessions, report)
    await crossTabAndChat(browser, sessions, report)
    await visualChecks(browser, report)
    if (output) await fs.writeFile(path.join(output, 'receipt.json'), JSON.stringify(report, null, 2) + '\n')
    console.log(`Translation boundary and visual checks passed. ${report.length} recorded observations.`)
  } finally { await browser.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
