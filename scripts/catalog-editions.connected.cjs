const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const db = new PrismaClient()
const slug = 'edition-' + randomUUID()
let automatic = false
let scheduler = false
let autoPublish = false
let answerBody = segments => segments.map(({ id, text }) => ({
  id, text: 'Translated ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
}))
let requests = 0
let backgroundRequests = 0
let afterMetadata = () => {}
let afterFreeExhaustion = () => {}
const providerInputs = []
const providerInstructions = []
async function providerAnswer(prompt) {
  requests += 1
  const input = JSON.parse(prompt.user)
  providerInputs.push(input)
  providerInstructions.push(prompt.system)
  if (!input.segments) afterMetadata()
  return { text: JSON.stringify(input.segments ? { segments: await answerBody(input.segments) } : { title: 'Product', summary: 'A test item' }) }
}
let actor = null,
  open = true,
  enabled = true
let repositoryEnabled = true
let hostingEnabled = true
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/audit/server': { auditAdmin: async () => {}, auditSystemStrict: async () => {} },
  '@/modules/identity/server/access': { requireAdmin: async () => actor },
  '@/extensions/server/modules': {
    isModuleEnabled: async () => true,
    moduleGuard: async id =>
      (id === 'repository' && !repositoryEnabled) || (id === 'hosting' && !hostingEnabled) ? new Response(null, { status: 404 }) : null,
    getModuleStates: async () => ({ store: enabled, repository: repositoryEnabled, hosting: hostingEnabled }),
  },
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => new Set(open ? [] : ['store']) },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: true }) },
  '@/modules/ai/server/generation': {
    freeGenerationReady: async () => true,
    generateWithoutPaidFallback: providerAnswer,
    async generateBackgroundCopy(prompt, _signal, beforeFallback) {
      afterFreeExhaustion()
      await beforeFallback()
      backgroundRequests += 1
      return providerAnswer(prompt)
    },
  },
  './editions': {
    automaticDraftLocales: async () => (automatic ? ['en', 'ar'] : []),
    siteEditions: async () => ({ codes: ['en', 'ar'] }),
  },
  './background-authority': {
    backgroundPublicationEnabled: async () => autoPublish,
    backgroundTranslationActor: async () => scheduler ? actor : null,
    backgroundTranslationLocales: async () => scheduler ? ['ar'] : [],
  },
  react: { ...require('react'), cache: (fn) => fn },
})
const { POST } = load('src/modules/content/server/translations/catalog-http.ts')
const { GET } = load('src/modules/content/server/translations/catalog-coverage.ts')
const { glossaryKey } = load('src/modules/content/server/translations/glossary.ts')
const { catalogDetail, catalogList, catalogType } = load('src/modules/content/server/translations/catalog.ts')
const { catalogLanguagePaths } = load('src/modules/content/server/translations/catalog-language-paths.ts')
const { ITEM_TYPES } = load('src/modules/content/domain/items.ts')
const { localizedRequest } = load('src/modules/content/domain/publication-locales.ts')
const { localizedSitemap } = load('src/modules/site/server/pages/localized-sitemap.ts')
const send = (action, body = {}) =>
  POST(
    new NextRequest('https://site.invalid/api/admin/content-translations/catalog', {
      method: 'POST',
      headers: { Origin: 'https://site.invalid', 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'product', locale: 'en', q: slug, action, ...body }),
    }),
  )
const coverage = (after, type = 'product') => {
  const params = new URLSearchParams({ after: String(after), type })
  return GET(new NextRequest('https://site.invalid/api/admin/content-translations/catalog?' + params))
}
async function repositoryEditions() {
  const type = 'repository-package'
  const key = 'repository.vendor.v1'
  const previous = await db.setting.findUnique({ where: { key } })
  const records = []
  async function make(suffix, state) {
    const row = await db.repoProduct.create({ data: {
      slug: slug + suffix, name: 'بستهٔ آزمایشی', summary: 'معرفی بسته', description: '',
      active: true, ...(state.kind && { kind: state.kind }),
      releases: { create: { version: '1.0.0', fileId: slug, size: 1, sha256: '0'.repeat(64), ...state.release } },
    } })
    records.push(row.id)
    return row
  }
  try {
    await db.setting.upsert({ where: { key }, create: { key, value: '{"enabled":true}' }, update: { value: '{"enabled":true}' } })
    const published = await make('', { release: { published: true } })
    await make('-d', { release: { published: false } })
    await make('-s', { release: { storageState: 'STAGING', published: false, uploadTokenHash: '0'.repeat(64) } })
    await make('-p', { kind: 'PLATFORM' })
    const list = async () => (await (await send('list', { type, q: slug })).json()).items
    const count = async () => {
      const report = await coverage(published.id - 1, type)
      assert.equal(report.status, 200)
      const data = await report.json()
      assert.equal(data.total, 1)
      return data.counts.find(row => row.code === 'en').live
    }
    const draft = { ...(await list())[0], type, title: 'Test package', summary: 'Translated summary', body: '' }
    assert.equal(draft.id, published.id)
    assert.equal((await list()).length, 1)
    assert.equal(await count(), 0)
    assert.equal((await send('save', draft)).status, 200)
    assert.equal(await catalogDetail(type, published.id, 'en'), null)
    assert.equal((await send('publish', { ...(await list())[0], type })).status, 200)
    const detail = await catalogDetail(type, published.id, 'en')
    assert.equal(detail.body, draft.body)
    assert.equal(detail.defaultPath, '/repository/' + published.slug)
    assert.deepEqual(await catalogLanguagePaths({ type, id: published.id }), { en: '/en/catalog/' + type + '/' + published.id })
    assert.equal(await count(), 1)
    repositoryEnabled = false
    assert.equal(await catalogDetail(type, published.id, 'en'), null)
    assert.equal((await coverage(0, type)).status, 404)
    repositoryEnabled = true
    await db.repoProduct.update({ where: { id: published.id }, data: { description: 'متن به‌روز بسته' } })
    assert.equal(await catalogDetail(type, published.id, 'en'), null)
    assert.deepEqual(await catalogLanguagePaths({ type, id: published.id }), {})
    assert.equal(await count(), 0)
    const revised = { ...(await list())[0], type, body: 'Translated description' }
    assert.equal((await send('save', revised)).status, 200)
    assert.equal((await send('publish', { ...(await list())[0], type })).status, 200)
    assert.equal((await catalogDetail(type, published.id, 'en')).body, revised.body)
    assert.equal(await count(), 1)
  } finally {
    repositoryEnabled = true
    await db.catalogEdition.deleteMany({ where: { type, itemId: { in: records } } })
    await db.repoProduct.deleteMany({ where: { id: { in: records } } })
    if (previous) await db.setting.update({ where: { key }, data: { value: previous.value } })
    else await db.setting.deleteMany({ where: { key } })
  }
}
async function hostingEditions() {
  const type = 'hosting-plan'
  const records = []
  async function create(suffix, active, currency) {
    const offer = await db.hostingProduct.create({ data: {
      slug: slug + suffix, name: 'سرور آزمایشی ' + slug, kind: 'VPS', active, currency: 'IRT',
      tagline: 'معرفی سرور', description: 'توضیحات تکمیلی سرور',
      prices: { create: { currency, amountMinor: 2500n, cycle: 'MONTH' } },
    } })
    records.push(offer.id)
    return offer
  }
  try {
    const offer = await create('', true, 'IRT')
    await create('-hidden', false, 'IRT')
    await create('-wrong-currency', true, 'USD')
    const list = async () => (await (await send('list', { type, q: slug })).json()).items
    const report = async () => {
      const response = await coverage(offer.id - 1, type)
      assert.equal(response.status, 200)
      const data = await response.json()
      return [data.total, data.counts.find(row => row.code === 'en').live]
    }
    const items = await list()
    assert.deepEqual(items.map(item => item.id), [offer.id])
    assert.deepEqual(await report(), [1, 0])
    const draft = { ...items[0], type, title: 'Test server', summary: 'Test server summary', body: 'Translated server description' }
    assert.equal((await send('save', draft)).status, 200)
    assert.equal(await catalogDetail(type, offer.id, 'en'), null)
    assert.equal((await send('publish', { ...(await list())[0], type })).status, 200)
    const detail = await catalogDetail(type, offer.id, 'en')
    assert.equal(detail.body, draft.body)
    assert.equal(detail.defaultPath, '/servers?plan=' + offer.slug + '#plan-' + offer.slug)
    assert.deepEqual(await report(), [1, 1])
    hostingEnabled = false
    assert.equal(await catalogDetail(type, offer.id, 'en'), null)
    assert.equal((await coverage(0, type)).status, 404)
    hostingEnabled = true
    await db.hostingProduct.update({ where: { id: offer.id }, data: { description: 'ویرایش توضیحات' } })
    assert.equal(await catalogDetail(type, offer.id, 'en'), null)
    assert.deepEqual(await report(), [1, 0])
    await db.hostingPrice.deleteMany({ where: { productId: offer.id } })
    assert.deepEqual(await report(), [0, 0])
  } finally {
    hostingEnabled = true
    await db.catalogEdition.deleteMany({ where: { type, itemId: { in: records } } })
    await db.hostingProduct.deleteMany({ where: { id: { in: records } } })
  }
}
async function main() {
  for (const type of ITEM_TYPES.filter((t) => t !== 'post')) {
    assert.equal(catalogType(type), true)
    assert.equal(localizedRequest('/ar/catalog/' + type + '/1').rewrite, '/en/catalog/' + type + '/1')
  }
  assert.equal(catalogType('user'), false)
  const { id } = await db.product.create({
    data: {
      name: 'نمونه',
      description: 'محصول',
      priceMinor: 200n,
      slug,
      approval: 'APPROVED',
      active: true,
      access: 'PUBLIC',
    },
  })
  const glossaryKeys = ['en', 'ar'].map(glossaryKey)
  const previousGlossaries = await db.setting.findMany({ where: { key: { in: glossaryKeys } } })
  try {
    const languages = () => catalogLanguagePaths({ type: 'product', id })
    assert.equal((await send('list')).status, 403)
    const forbidden = await coverage(0)
    assert.equal(forbidden.status, 403)
    assert.equal(forbidden.headers.get('cache-control'), 'private, no-store')
    actor = { id: 1, roleId: 4 }
    assert.equal((await send('list')).status, 403)
    assert.equal((await coverage(0)).status, 403)
    actor.roleId = null
    await repositoryEditions()
    await hostingEditions()
    assert.equal((await coverage(-1)).status, 400)
    assert.equal((await coverage(0, 'post')).status, 400)
    assert.equal((await send('list', { locale: 'es' })).status, 404)
    const readTerms = async locale => (await (await send('list', { locale })).json()).terms
    const english = 'نمونه = Test fixture'
    const arabic = 'نمونه = نموذج الاختبار'
    const previousEnglish = await readTerms('en')
    const previousArabic = await readTerms('ar')
    assert.equal((await send('terms', { previous: previousEnglish, terms: '<invalid>' })).status, 400)
    assert.equal((await send('terms', { previous: previousEnglish, terms: english })).status, 200)
    assert.equal((await send('terms', { locale: 'ar', previous: previousArabic, terms: arabic })).status, 200)
    assert.equal((await send('terms', { previous: previousEnglish, terms: 'stale edit' })).status, 409)
    assert.equal(await readTerms('en'), english)
    assert.equal(await readTerms('ar'), arabic)
    const read = async () => (await (await send('list')).json()).items[0]
    const item = await read()
    assert.equal(item.id, id)
    assert.equal((await send('queue', { after: 0 })).status, 403)
    automatic = true
    const job = await (await send('queue', { after: id - 1, locale: 'ar' })).json()
    assert.equal(job.item.id, id)
    assert.equal((await send('automatic', { ...job.item, version: 0, locale: 'ar' })).status, 200)
    assert.equal((await send('automatic', { ...job.item, version: 0, locale: 'ar' })).status, 409)
    assert.equal(await catalogDetail('product', id, 'ar'), null)
    const glossaryStart = providerInputs.length
    const suggested = await (await send('generate', item)).json()
    assert.equal(suggested.title, 'Product')
    assert.ok(providerInputs.length > glossaryStart)
    assert.ok(providerInputs.slice(glossaryStart).every(input => input.terms === english))
    assert.ok(providerInstructions.slice(glossaryStart).every(system => system.includes('Apply the provided glossary pairs')))
    assert.ok(providerInputs.slice(0, glossaryStart).some(input => input.terms === arabic))
    assert.equal((await send('terms', { locale: 'ar', previous: arabic, terms: '' })).status, 200)
    assert.equal(await readTerms('ar'), '')
    assert.equal(await readTerms('en'), english)
    console.log('Catalog glossary: stored language values, stale edit refusal, clearing and exact provider glossary passed')
    const data = { ...item, ...suggested, body: 'Edition text' }
    assert.equal((await send('publish', data)).status, 409)
    assert.deepEqual(
      (await Promise.all([send('save', data), send('save', data)])).map((r) => r.status).sort(),
      [200, 409],
    )
    const detail = () => catalogDetail('product', id, 'en')
    assert.equal(await detail(), null)
    assert.deepEqual(await languages(), {})
    const first = await read()
    assert.equal((await send('publish', { ...first, body: 'Unreviewed' })).status, 409)
    assert.equal((await send('publish', first)).status, 200)
    assert.equal((await detail()).body, data.body)
    assert.deepEqual(await languages(), { en: '/en/catalog/product/' + id })
    const counts = async () => {
      const response = await coverage(id - 1)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      const report = await response.json()
      assert.equal(report.total, 1)
      assert.deepEqual(report.counts.map(row => row.code), ['en', 'ar'])
      return report.counts
    }
    assert.deepEqual(await counts(), [
      { code: 'en', live: 1, stale: 0, unpublished: 0, missing: 0, incomplete: 0, withoutBody: 0 },
      { code: 'ar', live: 0, stale: 0, unpublished: 1, missing: 0, incomplete: 0, withoutBody: 0 },
    ])
    const published = await read()
    assert.equal(published.current, true)
    assert.equal((await (await send('publish', published)).json()).unchanged, true)
    assert.equal((await read()).version, published.version)
    assert((await catalogList('en')).some((e) => e.sourceId === id))
    const after = Math.floor((id - 1) / 250) * 250
    const productSitemap = () => localizedSitemap(new Request('https://site.invalid/en/sitemap.xml?part=product&after=' + after), 'en')
    const productXml = await productSitemap()
    assert.equal(productXml.status, 200)
    const productBody = await productXml.text()
    assert.ok(productBody.includes('/en/catalog/product/' + id))
    assert.ok(productBody.includes('/products/' + slug))
    assert.ok(!productBody.includes('/ar/catalog/'), 'unpublished Arabic draft is not an alternate')
    assert.equal((await send('save', { ...(await read()), body: 'Draft edit' })).status, 200)
    assert.equal((await detail()).body, data.body)
    assert.deepEqual(await languages(), { en: '/en/catalog/product/' + id })
    assert.equal((await read()).current, false)
    assert.equal((await read()).published, true)
    open = false
    assert.equal(await detail(), null)
    assert.deepEqual(await languages(), {})
    assert.equal((await coverage(id - 1)).status, 404)
    open = true
    enabled = false
    assert.equal(await detail(), null)
    assert.equal((await coverage(id - 1)).status, 404)
    enabled = true
    await db.product.update({ where: { id }, data: { active: false } })
    assert.equal(await detail(), null)
    await db.product.update({ where: { id }, data: { name: 'تغییر عنوان', active: true } })
    assert.equal(await detail(), null)
    assert.deepEqual(await languages(), {})
    const [changed] = await counts()
    assert.equal(changed.live, 0)
    assert.equal(changed.stale, 1)
    assert(!(await catalogList('en')).some((e) => e.sourceId === id))
    const hidden = await read()
    assert.equal(hidden.live, '')
    assert.equal(hidden.published, true, 'withdrawal remains possible after the source changes')
    assert.equal((await productSitemap()).status, 404, 'catalog source changes remove the affected translation')
    assert.equal((await send('withdraw', hidden)).status, 200)
    assert.equal((await read()).published, false)
    await db.product.update({ where: { id }, data: { name: 'نمونه' } })
    assert.equal(await detail(), null)

    const sourceLead = 'شرح محصول '.repeat(43)
    const source = '<div><p>' + sourceLead + 'مدل ۱۲۳ <a href="/product/specs?ref=42">مشخصات</a></p>'
      + '<figure><img src="/images/product.webp" alt="نمای محصول"><figcaption>تصویر</figcaption></figure>'
      + '<pre><code>const value = 42</code></pre></div>'
    await db.product.update({ where: { id }, data: { description: source } })
    const richItem = await read()
    const registry = load('src/modules/content/server/registry.ts')
    const { catalogDigest } = load('src/modules/content/server/translations/catalog.ts')
    assert.equal((await registry.itemCard({ type: 'product', id })).catalogBody, undefined)
    const legacyHash = catalogDigest(await registry.itemCard({ type: 'product', id }))
    await db.catalogEdition.update({
      where: { type_itemId_locale: { type: 'product', itemId: id, locale: 'en' } },
      data: { publishedAt: new Date(), publishedBy: actor.id, liveHash: legacyHash, translationBaseline: '' },
    })
    assert.equal((await detail()).body, data.body, 'a published metadata-only version remains readable')
    assert.notEqual(richItem.hash, legacyHash)
    const missingBaseline = await send('refresh', richItem)
    assert.equal(missingBaseline.status, 409)
    assert.equal((await missingBaseline.json()).code, 'CATALOG_REFRESH_BASELINE_REQUIRED')
    const before = requests
    const rich = await (await send('generate', richItem)).json()
    assert.equal(requests, before + 2)
    assert.match(rich.body, /۱۲۳/)
    assert.match(rich.bodyHtml, /href="\/product\/specs\?ref=42"/)
    assert.match(rich.bodyHtml, /<img src="\/images\/product.webp" alt="Translated"/)
    assert.match(rich.bodyHtml, /<figcaption>Translated<\/figcaption>/)
    assert.match(rich.bodyHtml, /<pre><code>const value = 42<\/code><\/pre>/)
    assert.equal((await send('save', { ...richItem, ...rich })).status, 200)
    assert.equal((await detail()).body, data.body, 'saving keeps the older reviewed publication visible')
    assert.equal((await send('publish', await read())).status, 200)
    assert.equal((await detail()).bodyHtml, rich.bodyHtml)
    const reviewed = await read()
    const manual = rich.body.replace('<p>Translated', '<p>Editor terminology')
    assert.notEqual(manual, rich.body)
    assert.equal((await send('save', { ...reviewed, body: manual })).status, 200)
    const changedSource = source.replace('تصویر', 'تصویر تازه')
    await db.product.update({ where: { id }, data: { description: changedSource } })
    assert.equal((await send('publish', richItem)).status, 409)
    assert.equal(await detail(), null, 'a body-only edit invalidates the newly published snapshot')
    assert.equal((await counts())[0].stale, 1)

    const validReply = answerBody
    const stale = await read()
    assert.equal(stale.refreshable, true)
    const beforeRefresh = requests
    answerBody = segments => segments.map(({ id }) => ({ id, text: id === 0 ? 'Product image' : 'New caption' }))
    const refresh = await send('refresh', stale)
    assert.equal(refresh.status, 200)
    const change = await refresh.json()
    assert.equal(requests, beforeRefresh + 1)
    assert.deepEqual(providerInputs.at(-1).segments.map(part => part.text), ['نمای محصول', 'تصویر تازه'])
    assert.equal(change.body.slice(0, change.body.indexOf('<figure>')), manual.slice(0, manual.indexOf('<figure>')))
    assert.match(change.body, /<figcaption>New caption<\/figcaption>/)
    assert.match(change.body, /<pre><code>const value = 42<\/code><\/pre>/)
    assert.equal((await read()).body, stale.body, 'preview does not overwrite the saved draft')
    assert.equal((await send('save', { ...stale, ...change })).status, 200)
    assert.equal((await send('publish', await read())).status, 200)
    assert.equal((await detail()).body, change.body)
    answerBody = validReply

    await db.product.update({ where: { id }, data: { name: 'عنوان تازه' } })
    const metadata = await send('refresh', await read())
    assert.equal(metadata.status, 200)
    assert.equal((await metadata.json()).body, change.body)
    assert.equal(providerInputs.at(-1).title, 'عنوان تازه')
    assert.equal(providerInputs.at(-1).description, undefined)
    assert.equal(providerInputs.at(-1).segments, undefined)
    // Put the title back so the next conflict concerns the independently edited description.
    await db.product.update({ where: { id }, data: { name: 'نمونه' } })
    const manualCaption = change.body.replace('New caption', 'Reviewed caption')
    assert.equal((await send('save', { ...(await read()), body: manualCaption })).status, 200)
    await db.product.update({ where: { id }, data: { description: changedSource.replace('تصویر تازه', 'تصویر بازنگری‌شده') } })
    const beforeConflict = requests
    const overlap = await send('refresh', await read())
    assert.equal(overlap.status, 409)
    const { code, section } = await overlap.json()
    assert.deepEqual({ code, section }, { code: 'CATALOG_REFRESH_CONFLICT', section: 'body' })
    assert.equal(requests, beforeConflict)
    assert.equal((await read()).body, manualCaption)

    const codeBlock = '<pre><code>const value = 42</code></pre>'
    const reordered = changedSource.replace(codeBlock, '').replace('<figure>', codeBlock + '<figure>')
    await db.product.update({ where: { id }, data: { description: reordered } })
    const order = await send('refresh', await read())
    assert.equal(order.status, 200)
    assert.equal((await order.json()).body, manualCaption.replace(codeBlock, '').replace('<figure>', codeBlock + '<figure>'))
    assert.equal(requests, beforeConflict, 'reordering reviewed blocks requires no provider request')

    const editionKey = { type_itemId_locale: { type: 'product', itemId: id, locale: 'en' } }
    await db.product.update({ where: { id }, data: { description: changedSource.replace('مشخصات', 'مشخصات تازه') } })
    answerBody = async segments => {
      await db.catalogEdition.update({ where: editionKey, data: { version: { increment: 1 } } })
      return validReply(segments)
    }
    assert.equal((await send('refresh', await read())).status, 409, 'a concurrent draft update invalidates the preview')
    assert.equal((await read()).body, manualCaption)

    await db.product.update({ where: { id }, data: { name: 'عنوان بازنگری‌شده' } })
    const revokedEntry = await read()
    const beforeRevocation = requests
    afterMetadata = () => { actor.roleId = 4 }
    assert.equal((await send('refresh', revokedEntry)).status, 409)
    assert.equal(requests, beforeRevocation + 1, 'role revocation stops the second provider request')
    actor.roleId = null
    afterMetadata = () => {}
    await db.product.update({ where: { id }, data: { name: 'نمونه' } })

    answerBody = segments => segments.map(({ id }) => ({ id, text: 'Placeholder omitted' }))
    assert.equal((await send('generate', await read())).status, 503)
    answerBody = segments => validReply(segments).map(segment => ({
      ...segment, text: segment.text + ' <a href="/other">fake link</a>',
    }))
    const escaped = await (await send('generate', await read())).json()
    assert.match(escaped.bodyHtml, /&lt;a href="\/other"&gt;/)
    assert.doesNotMatch(escaped.bodyHtml, /<a href="\/other"/)
    answerBody = async segments => {
      await db.product.update({ where: { id }, data: { description: source.replace('تصویر', 'جزئیات تازه‌تر') } })
      return validReply(segments)
    }
    assert.equal((await send('generate', await read())).status, 409, 'the exact body is checked again after generation')
    answerBody = validReply
    await db.product.update({ where: { id }, data: { description: source + '<iframe src="https://example.invalid/"></iframe>' } })
    const deferred = await (await send('generate', await read())).json()
    assert.equal(deferred.bodyDeferred, true)
    assert.equal(deferred.body, undefined)

    const longBody = '<p>' + 'بند طولانی با شناسه ۱۲۳ و متن نمونه برای ترجمه. '.repeat(210).trim() + '</p>'
    assert.ok(longBody.length > 8_000 && longBody.length < 12_000)
    await db.product.update({ where: { id }, data: { description: longBody } })
    const beforeLong = requests
    answerBody = parts => parts.map(({ id, text }) => ({ id, text: text.replaceAll('بند', 'Text') }))
    const long = await send('generate', await read())
    assert.equal(long.status, 200)
    assert.equal((await long.json()).body, longBody.replaceAll('بند', 'Text'))
    assert.ok(requests > beforeLong + 2, 'one metadata request and multiple body requests are required')
    const beforeBodyRevocation = requests
    answerBody = parts => {
      actor.roleId = 4
      return parts.map(({ id, text }) => ({ id, text }))
    }
    assert.equal((await send('generate', await read())).status, 409)
    assert.equal(requests, beforeBodyRevocation + 2, 'revocation blocks transmission of the second body batch')
    actor.roleId = null
    answerBody = validReply

    const extendedSource = longBody.replace('</p>', 'متنِ بازبینی گسترش‌یافته. '.repeat(850) + '</p>')
    const reviewedBody = '<p>' + '公開前に内容を手動で確認しました。 '.repeat(1600).trim() + '</p>'
    assert.ok(extendedSource.length > 12_000 && Buffer.byteLength(reviewedBody) > 80_000)
    await db.product.update({ where: { id }, data: { description: extendedSource } })
    const reviewEntry = await read()
    const reviewInput = { id, hash: reviewEntry.hash, version: reviewEntry.version, title: reviewEntry.title, summary: reviewEntry.summary }
    assert.equal((await (await send('generate', reviewInput)).json()).bodyDeferred, true)
    assert.equal((await send('save', { ...reviewInput, body: reviewedBody })).status, 200)
    assert.equal(await detail(), null, 'the long draft is private until it is published')
    const extendedDraft = await read()
    assert.equal(extendedDraft.body, reviewedBody)
    assert.equal(extendedDraft.bodyHtml, reviewedBody)
    assert.equal((await send('publish', { ...reviewInput, version: extendedDraft.version, body: reviewedBody })).status, 200)
    assert.equal((await detail()).body, reviewedBody)
    assert.equal((await db.product.findUniqueOrThrow({ where: { id } })).description, extendedSource)

    const suffix = slug + '-coverage-'
    const publicData = { name: 'Coverage', priceMinor: 200n, approval: 'APPROVED', active: true }
    try {
      await db.product.createMany({
        data: Array.from({ length: 100 }, (_, i) => ({ ...publicData, slug: suffix + i, access: 'MEMBERS' })),
      })
      const publicItem = await db.product.create({ data: { ...publicData, slug: suffix + 'public' } })
      await db.product.create({ data: { ...publicData, active: false, slug: suffix + 'inactive' } })
      const firstPage = await (await coverage(id)).json()
      assert.equal(firstPage.total, 0, 'restricted items do not contribute to the denominator')
      assert.ok(firstPage.nextAfter > id && firstPage.nextAfter < publicItem.id, 'empty chunks advance the scan')
      const secondPage = await (await coverage(firstPage.nextAfter)).json()
      assert.equal(secondPage.total, 1)
      assert.equal(secondPage.counts[0].missing, 1, 'a public item after the first chunk contributes to coverage')
      assert.equal(secondPage.nextAfter, null)
    } finally {
      await db.product.deleteMany({ where: { slug: { startsWith: suffix } } })
    }

    const plainReference = sourceLead + '\nپاراگراف ثابت\nپاراگراف قابل تغییر'
    await db.product.update({ where: { id }, data: { description: plainReference } })
    const plainDraft = 'Reviewed introduction\nManually written paragraph\nPrevious paragraph'
    assert.equal((await send('save', { ...(await read()), body: plainDraft })).status, 200)
    await db.product.update({ where: { id }, data: { description: plainReference.replace('پاراگراف قابل تغییر', 'پاراگراف جدید') } })
    const plainRefresh = await send('refresh', await read())
    assert.equal(plainRefresh.status, 200)
    assert.equal((await plainRefresh.json()).body, 'Reviewed introduction\nManually written paragraph\nTranslated')
    assert.deepEqual(providerInputs.at(-1).segments.map(part => part.text), ['پاراگراف جدید'])

    const scheduledSource = '<p>داستان <a href="/shop">فروشگاه</a></p>'
    await db.product.update({ where: { id }, data: { description: scheduledSource } })
    const { prepareBackgroundCatalogDraft } = load('src/modules/content/server/translations/catalog-background.ts')
    const target = { type: 'product', id, locale: 'ar' }
    const targetKey = { type: target.type, itemId: id, locale: target.locale }
    await db.catalogEdition.delete({ where: { type_itemId_locale: targetKey } })
    const scheduledHash = (await read()).hash
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), false)
    scheduler = true
    const beforeRestricted = requests
    await db.product.update({ where: { id }, data: { access: 'MEMBERS' } })
    assert.equal((await send('generate', { id, hash: scheduledHash, version: 0 })).status, 404)
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), false)
    assert.equal(requests, beforeRestricted)
    await db.product.update({ where: { id }, data: { access: 'PUBLIC' } })
    await db.product.update({ where: { id }, data: { description: longBody } })
    const longScheduledHash = (await read()).hash
    const beforeLeaseExpiry = requests
    let activeLease = true
    answerBody = parts => {
      activeLease = false
      return validReply(parts)
    }
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, longScheduledHash, async () => activeLease), false)
    assert.equal(requests, beforeLeaseExpiry + 2, 'lease loss after the first body batch prevents its successor')
    assert.equal(await db.catalogEdition.findUnique({ where: { type_itemId_locale: targetKey } }), null)
    answerBody = validReply
    await db.product.update({ where: { id }, data: { description: scheduledSource } })
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), true)
    const draft = await db.catalogEdition.findUniqueOrThrow({ where: { type_itemId_locale: targetKey } })
    assert.match(draft.body, /<a href="\/shop">Translated<\/a>/)
    assert.equal(JSON.parse(draft.translationBaseline).stamp, scheduledHash)
    assert.equal(draft.publishedAt, null)
    assert.equal(await catalogDetail('product', id, 'ar'), null)
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), false)
    assert.equal(backgroundRequests, 0)

    autoPublish = true
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), false)
    assert.equal(backgroundRequests, 0, 'an existing draft stays under review')
    await db.catalogEdition.delete({ where: { type_itemId_locale: targetKey } })

    afterFreeExhaustion = () => { autoPublish = false }
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), false)
    assert.equal(backgroundRequests, 0, 'a revoked mode blocks configured AI after free exhaustion')
    afterFreeExhaustion = () => {}
    autoPublish = true
    answerBody = parts => {
      autoPublish = false
      return validReply(parts)
    }
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), false)
    assert.equal(await db.catalogEdition.findUnique({ where: { type_itemId_locale: targetKey } }), null)

    autoPublish = true
    answerBody = validReply
    const beforePublication = backgroundRequests
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), 'published')
    assert.equal(backgroundRequests, beforePublication + 2)
    const scheduledPublication = await db.catalogEdition.findUniqueOrThrow({ where: { type_itemId_locale: targetKey } })
    assert.equal(scheduledPublication.publishedBy, actor.id)
    assert.equal(scheduledPublication.liveHash, scheduledHash)
    assert.equal(scheduledPublication.liveBody, scheduledPublication.body)
    assert.match(scheduledPublication.liveSearchText, /Translated/i)
    assert.equal((await catalogDetail('product', id, 'ar'))?.title, scheduledPublication.title)
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, scheduledHash), false)

    await db.catalogEdition.delete({ where: { type_itemId_locale: targetKey } })
    await db.product.update({ where: { id }, data: { description: '<div><iframe src="https://example.invalid/"></iframe></div>' } })
    const deferredHash = (await read()).hash
    assert.equal(await prepareBackgroundCatalogDraft(target, actor.id, deferredHash), true)
    const deferredDraft = await db.catalogEdition.findUniqueOrThrow({ where: { type_itemId_locale: targetKey } })
    assert.equal(deferredDraft.publishedAt, null)
    assert.equal(await catalogDetail('product', id, 'ar'), null)
  } finally {
    await db.setting.deleteMany({ where: { key: { in: glossaryKeys } } })
    if (previousGlossaries.length) await db.setting.createMany({ data: previousGlossaries })
    await db.catalogEdition.deleteMany({ where: { type: 'product', itemId: id } })
    await db.product.delete({ where: { id } })
  }
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
