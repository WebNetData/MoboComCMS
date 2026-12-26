const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const { encode } = require('next-auth/jwt')
const { startTranslationWorker } = require('./translation-worker-recovery.connected.cjs')

const host = 'http://site.invalid'
const secret = crypto.randomBytes(32).toString('hex')
const oldSecret = process.env.NEXTAUTH_SECRET
const oldUrl = process.env.NEXTAUTH_URL
process.env.NEXTAUTH_SECRET = secret
process.env.NEXTAUTH_URL = host

const db = new PrismaClient()
const backgroundLeaseKey = 'lease.content.translation.background'

async function workerUntilInterrupted() {
  const worker = startTranslationWorker({ pauseAtProvider: true })
  try {
    await worker.providerEntered
    const lease = await db.setting.findUniqueOrThrow({ where: { key: backgroundLeaseKey } })
    assert.ok(Date.parse(lease.value) > Date.now())
    assert.equal((await worker.terminate()).signal, 'SIGKILL')
  } finally { await worker.close() }
}

async function resumedTranslation(expected) {
  const worker = startTranslationWorker()
  try { assert.equal(await worker.result, expected) }
  finally { await worker.close() }
}

function expireBackgroundLease() {
  return db.setting.update({ where: { key: backgroundLeaseKey }, data: { value: new Date(Date.now() - 5000).toISOString() } })
}

let modelCalls = 0, modelReply, freeCalls = 0, freeReady = false
const mocks = {
  'next/headers': { headers: async () => new Headers({ host: new URL(host).host }) },
  '@/platform/database/prisma': { db },
  '@/modules/performance/server/pagecache': { purgeAll: async () => {} },
  react: { ...require('react'), cache: fn => fn },
  '@/modules/ai/server/generation': {
    AiError: class extends Error {},
    freeGenerationReady: async () => freeReady,
    backgroundGenerationReady: async () => true,
    async generateBackgroundCopy(prompt, signal, beforeFallback) {
      signal.throwIfAborted()
      await beforeFallback()
      return mocks['@/modules/ai/server/generation'].generate(prompt, undefined, 'translation')
    },
    async generateWithoutPaidFallback(prompt, purpose) {
      freeCalls++
      assert.equal(purpose, 'translation')
      if (!freeReady) throw new mocks['@/modules/ai/server/generation'].AiError('economy unavailable')
      const { segments, glossary } = JSON.parse(prompt.user)
      return { text: JSON.stringify(await modelReply(segments, prompt.system, glossary)) }
    },
    async generate(prompt, config, purpose) {
      modelCalls++
      assert.equal(purpose, 'translation')
      assert.equal(config, undefined)
      const { segments, glossary } = JSON.parse(prompt.user)
      return { text: JSON.stringify(await modelReply(segments, prompt.system, glossary)) }
    },
  },
}
const load = require('./connected-source-loader.cjs')(mocks)
const audit = load('src/platform/audit/server.ts')
let failPublicationAudit = false
let failDraftAudit = false
mocks['@/platform/audit/server'] = {
  ...audit,
  auditAdminStrict(input, tx) {
    if (failDraftAudit && input.action === 'content.translation.machine') throw new Error('injected draft audit failure')
    if (failPublicationAudit && input.action === 'content.translation.publish') throw new Error('injected audit failure')
    return audit.auditAdminStrict(input, tx)
  },
}
const editions = load('src/modules/content/server/translations/editions.ts')
const http = load('src/modules/content/server/translations/http.ts')
const batch = load('src/modules/content/server/translations/batch.ts')
const published = load('src/modules/content/server/translations/public.ts')
const sitemap = load('src/modules/site/server/pages/sitemap.ts').default
const editionSitemap = load('src/app/[section]/sitemap.xml/route.ts').GET
const robots = load('src/app/robots.ts').default
const { localizedRequest } = load('src/modules/content/domain/publication-locales.ts')
const editionRequest = (locale, suffix = '') => editionSitemap(
  new Request('http://untrusted.invalid/' + locale + '/sitemap.xml' + suffix),
  { params: Promise.resolve({ section: locale }) },
)
const { llmsTxt } = load('src/modules/seo/server/feeds.ts')
const kits = load('src/modules/packages/server/http/developer-kit.ts')
const { readZip } = load('src/modules/packages/domain/zip.ts')
const { PACKAGE_LIMITS } = load('src/modules/packages/domain/format.ts')

const value = 'publication-test-' + crypto.randomBytes(6).toString('hex')

const context = (kind, id, locale = 'en') => ({ params: Promise.resolve({ kind, id: String(id), locale }) })
const kitContext = resource => ({ params: Promise.resolve({ resource }) })
const tokenOf = user => encode({ secret, token: { uid: String(user.id), authAt: Date.now() } })
function request(path, method = 'GET', token, data) {
  const headers = { origin: host, host: 'site.invalid', 'content-type': 'application/json' }
  if (token) headers.cookie = 'next-auth.session-token=' + token
  return new NextRequest(host + path, { method, headers, ...(data ? { body: JSON.stringify(data) } : {}) })
}
const document = message => ({
  version: 1,
  blocks: [{ id: 'public_heading', type: 'content.heading', version: 1, props: { text: message, level: 2 } }],
})

async function main() {
  const roleIds = [], users = [], pages = [], posts = [], films = [], forms = []
  async function staff(permission) {
    const role = await db.role.create({ data: { name: value + permission + roleIds.length, permissions: permission } })
    roleIds.push(role.id)
    const user = await db.user.create({ data: { role: 'ADMIN', roleId: role.id, email: value + role.id + '@example.invalid', passwordHash: 'fixture' } })
    users.push(user.id)
    return tokenOf(user)
  }
  async function make(kind) {
    const data = { slug: value + '-' + (pages.length + posts.length), title: 'Source content', content: '<p>Source</p>', status: 'PUBLISHED' }
    const row = await (kind === 'pages' ? db.page.create({ data }) : db.post.create({ data: { ...data, publishedAt: new Date(Date.now() - 1000) } }))
    ;(kind === 'pages' ? pages : posts).push(row.id)
    return row
  }
  async function send(kind, source, who, method, data, status, locale) {
    const response = await http[method](request('/api/admin/content-translations', method, who, data), context(kind, source.id, locale))
    const body = await response.json()
    assert.equal(response.status, status, JSON.stringify(body))
    return body
  }
  const key = 'extension.publication-languages.state.v1'
  const previous = await db.setting.findUnique({ where: { key } })
  const backgroundKeys = [
    'content.translation.background.publish.authority.v1',
    'lease.content.translation.document.refresh.claims.v1',
    'content.translation.background.authority.v1',
    'content.translation.background.catalog.authority.v1',
    'content.translation.background.form.authority.v1',
    'content.translation.background.cursor.v1',
    'lease.content.translation.background',
    'lease.content.translation.catalog.automatic.claims.v1',
    'lease.content.translation.form.automatic.claims.v1',
    'content.translation.terms.v1.fr',
    'content.translation.terms.v1.en',
    'content.translation.terms.v1.es',
  ]
  const previousBackground = await db.setting.findMany({ where: { key: { in: backgroundKeys } } })
  async function configure(languages, auto_drafts, enabled = true) {
    const value = JSON.stringify({ enabled, settings: { languages, auto_drafts } })
    await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  }
  try {
    const manager = await staff('cms.pages')
    const journal = await staff('cms.posts')
    const author = await staff('journal.author')
    const studio = await staff('settings.manage')
    const page = await make('pages')
    const second = await make('pages')
    const article = await make('posts')
    await db.page.update({ where: { id: page.id }, data: { title: value + ' old page' } })
    const batchSearch = '/api/admin/content-translations/batch?kind=pages&locale=es&q=' + value
    async function batchList(path = batchSearch, user = manager, status = 200) {
      const response = await batch.GET(request(path, 'GET', user))
      assert.equal(response.status, status)
      return response.json()
    }
    await batchList(batchSearch, author, 403)
    await batchList(batchSearch + '&after=-1', manager, 400)
    const seoList = batchSearch + '&view=published'
    const coverageList = batchSearch + '&view=coverage'
    await batchList(coverageList, author, 403)
    const initial = await batchList(coverageList)
    assert.equal(initial.total, 1)
    assert.equal(initial.counts.find(row => row.code === 'es').missing, 1)
    assert.equal((await batchList(coverageList + '&after=' + page.id)).total, 0)
    await batchList(seoList, author, 403)
    const queue = await batchList()
    assert.equal(queue.freeReady, false)
    assert.deepEqual(queue.items.map(item => [item.id, item.legacy]), [[page.id, true]])
    assert.deepEqual((await batchList(batchSearch + '&after=' + page.id)).items, [])
    const oldPage = await db.page.findUniqueOrThrow({ where: { id: page.id } })
    const batchBody = { freeBatch: true, sourceVersion: queue.items[0].sourceVersion, updatedAt: null,
      legacyDocument: document('راهنمای محتوای قدیمی'), legacyUpdatedAt: oldPage.updatedAt.toISOString() }
    await send('pages', page, manager, 'POST', batchBody, 503, 'es')
    assert.equal(modelCalls, 0)
    assert.equal(freeCalls, 1)
    freeReady = true
    modelReply = segments => ({ segments: segments.map(({ id, text }) => ({
      id, text: 'Guía de compras ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
    })) })
    const auto = { ...batchBody, automatic: true }
    const automatic = batchSearch + '&view=automatic'
    const operator = await staff('cms.pages')
    await configure('en,es', false)
    await batchList(automatic, manager, 403)
    await send('pages', page, operator, 'POST', auto, 403, 'es')
    await configure('en,es', true, false)
    assert.deepEqual(await editions.automaticDraftLocales(), [])
    await configure('en,es', true)
    assert.deepEqual(await editions.automaticDraftLocales(), ['en', 'es'])
    assert.equal((await editions.siteEditions()).widget, false)
    await batchList(automatic, author, 403)
    assert.equal((await batchList(automatic)).items[0].id, page.id)
    await send('pages', page, operator, 'POST', { ...auto, freeBatch: false }, 403, 'es')
    await configure('en', true)
    await send('pages', page, operator, 'POST', auto, 403, 'es')
    assert.equal(freeCalls, 1)
    await configure('en,es', true)
    failDraftAudit = true
    try {
      await send('pages', page, manager, 'POST', auto, 500, 'es')
    } finally { failDraftAudit = false }
    assert.equal(freeCalls, 2)
    const spanish = await send('pages', page, manager, 'POST', auto, 200, 'es')
    assert.equal(freeCalls, 2, 'validated batch was reused after rollback')
    assert.equal((await published.publishedIndexes()).es, undefined)
    assert.equal(spanish.publishedAt, null)
    assert.deepEqual((await batchList(seoList)).items, [], 'review drafts must not appear as public URLs')
    assert.equal((await batchList(coverageList)).counts.find(row => row.code === 'es').unpublished, 1)
    assert.equal((await batchList()).items.length, 0)
    assert.deepEqual((await batchList(batchSearch + '&view=review')).items.map(item => item.id), [page.id])
    await send('pages', page, manager, 'POST', batchBody, 409, 'es')
    assert.equal(freeCalls, 2)
    assert.equal(modelCalls, 0)
    const draft = { action: 'create', title: 'Buying guide', slug: value, summary: 'Learn how to buy.' }
    await send('pages', page, journal, 'PATCH', draft, 403)
    await send('posts', article, author, 'PATCH', draft, 403)
    let version = await send('pages', page, manager, 'PATCH', draft, 201)
    assert.equal(await published.readLocalizedPublication('pages', 'en', value), null)
    version = await send('pages', page, manager, 'PUT', { updatedAt: version.updatedAt, document: document('First English edition') }, 200)
    const stale = version
    version = await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: version.updatedAt, sourceVersion: version.sourceVersion }, 200)
    const live = await published.readLocalizedPublication('pages', 'en', value)
    assert.equal(live.path, '/en/p/' + value)
    assert.equal((await db.contentTranslation.findUniqueOrThrow({ where: { id: version.id } })).liveSearchText, 'first english edition')
    assert.equal((await published.publishedIndexes()).en, '/en')
    assert.deepEqual(live.alternates, { fa: '/p/' + page.slug, en: live.path, 'x-default': '/p/' + page.slug })
    const index = await sitemap()
    const mainHome = index.find(item => new URL(item.url).pathname === '/')
    const englishHome = index.find(item => new URL(item.url).pathname === '/en')
    assert.ok(mainHome && englishHome)
    assert.deepEqual(mainHome.alternates, englishHome.alternates)
    assert.equal(englishHome.alternates.languages.en, englishHome.url)
    assert.equal(new URL(englishHome.alternates.languages.fa).pathname, '/')
    const english = index.find(item => new URL(item.url).pathname === live.path)
    const persian = index.find(item => new URL(item.url).pathname === live.defaultPath)
    assert.ok(english && persian)
    assert.deepEqual(english.alternates, persian.alternates)
    assert.equal(english.alternates.languages.en, english.url)
    assert.equal(english.alternates.languages.fa, persian.url)
    assert.ok((await llmsTxt()).includes(live.path))
    const spanishPath = '/es/p/' + encodeURIComponent(spanish.slug)
    assert.ok(!(await sitemap()).some(item => new URL(item.url).pathname === spanishPath))
    assert.equal((await editionRequest('es')).status, 404)
    assert.equal((await editionRequest('fr', '?part=pages&after=0')).status, 404)
    assert.equal((await editionRequest('admin')).status, 404)
    assert.equal((await editionRequest('en', '?part=pages&after=1')).status, 404)
    assert.deepEqual(localizedRequest('/es/sitemap.xml'), { locale: 'es', guardPath: '/' })
    await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: spanish.updatedAt, sourceVersion: spanish.sourceVersion }, 200, 'es')
    const liveSeo = await batchList(seoList)
    const coverageReport = await batchList(coverageList)
    assert.equal(coverageReport.counts.find(row => row.code === 'es').live, 1)
    const spanishAddress = { kind: 'pages', locale: 'es', slug: spanish.slug }
    const canonical = await db.contentTranslationPath.delete({ where: { kind_locale_slug: spanishAddress } })
    try {
      const { live, stale, unpublished, missing } = (await batchList(coverageList)).counts.find(row => row.code === 'es')
      assert.deepEqual({ live, stale, unpublished, missing }, { live: 0, stale: 0, unpublished: 1, missing: 0 })
      assert.equal(await published.readLocalizedPublication('pages', 'es', spanish.slug), null)
    } finally {
      await db.contentTranslationPath.create({ data: canonical })
    }
    assert.equal(new Set(coverageReport.counts.map(row => row.code)).size, coverageReport.counts.length)
    assert.equal(liveSeo.freeReady, false)
    assert.equal(liveSeo.items[0].publication.path, spanishPath)
    assert.equal(liveSeo.items[0].publication.sourceChanged, false)
    assert.equal(liveSeo.items[0].publication.title, spanish.title)
    const bilingual = await sitemap()
    assert.ok(bilingual.some(item => new URL(item.url).pathname === spanishPath))
    const spanishHome = bilingual.find(item => new URL(item.url).pathname === '/es')
    assert.equal(spanishHome.alternates.languages.es, spanishHome.url)
    assert.deepEqual(spanishHome.alternates, bilingual.find(item => new URL(item.url).pathname === '/').alternates)
    assert.deepEqual((await batchList(batchSearch + '&view=review')).items, [])

    const spanishMap = await editionRequest('es')
    assert.equal(spanishMap.status, 200)
    assert.equal(spanishMap.headers.get('content-type'), 'application/xml; charset=utf-8')
    assert.equal(spanishMap.headers.get('cache-control'), 'no-store')
    const spanishIndex = await spanishMap.text()
    const namedParts = (xml, kind) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map(([, loc]) => new URL(loc.replaceAll('&amp;', '&')))
      .filter(url => url.searchParams.get('part') === kind)
    const [firstSpanishPart] = namedParts(spanishIndex, 'pages')
    const [firstEnglishPart] = namedParts(await (await editionRequest('en')).text(), 'pages')
    assert.equal(firstSpanishPart.origin, host, 'the request host cannot change the sitemap address')
    const englishXml = await (await editionRequest('en', firstEnglishPart.search)).text()
    const spanishXml = await (await editionRequest('es', firstSpanishPart.search)).text()
    assert.match(spanishXml, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/)
    assert.ok(spanishXml.includes('<loc>' + host + spanishPath + '</loc>'))
    assert.ok(!spanishXml.includes('<loc>' + host + live.path + '</loc>'))
    const alternatives = text => [...text.matchAll(/<xhtml:link [^>]+\/>/g)].map(row => row[0]).sort()
    assert.deepEqual(alternatives(englishXml), alternatives(spanishXml), 'reciprocal links include each published edition')
    for (const [language, path] of Object.entries({ fa: live.defaultPath, en: live.path, es: spanishPath, 'x-default': live.defaultPath })) {
      assert.ok(spanishXml.includes('hreflang="' + language + '" href="' + host + path + '"'))
    }
    const sitemapLinks = (await robots()).sitemap
    assert.ok(sitemapLinks.includes(host + '/sitemap.xml'))
    assert.ok(sitemapLinks.includes(host + '/es/sitemap.xml'))
    assert.ok(!sitemapLinks.includes(host + '/fr/sitemap.xml'))

    const boundaryPage = await make('pages')
    const lastId = (await db.contentTranslation.aggregate({ _max: { id: true } }))._max.id
    const laterId = (Math.floor(lastId / 250) + 2) * 250 + 1
    const boundarySlug = value + '-late-sitemap'
    await db.contentTranslation.create({
      data: {
        id: laterId, kind: 'pages', locale: 'es', pageId: boundaryPage.id,
        slug: boundarySlug, title: 'Later edition', liveSlug: boundarySlug, liveTitle: 'Later edition',
        liveDocument: JSON.stringify(document('Later edition')), reviewedSource: 'fixture-reviewed',
        publishedAt: new Date(), publicationUpdated: new Date(),
        paths: { create: { slug: boundarySlug } },
      },
    })
    const laterParts = namedParts(await (await editionRequest('es')).text(), 'pages')
    assert.equal(laterParts.length, 2, 'empty ID ranges are skipped')
    assert.equal(laterParts[1].searchParams.get('after'), String(laterId - 1))
    const laterXml = await (await editionRequest('es', laterParts[1].search)).text()
    assert.ok(laterXml.includes('<loc>' + host + '/es/p/' + boundarySlug + '</loc>'))
    assert.ok(!laterXml.includes(spanishPath))
    assert.equal((await editionRequest('es', laterParts[1].search + '&after=0')).status, 404)
    await db.page.update({ where: { id: boundaryPage.id }, data: { status: 'DRAFT' } })
    assert.equal((await editionRequest('es', laterParts[1].search)).status, 404)

    await db.page.update({ where: { id: second.id }, data: {
      title: 'راهنمای خرید', editorFormat: 'blocks-v1',
      contentDocument: JSON.stringify({ version: 1, blocks: [
        { id: 'public_heading', type: 'content.heading', version: 1, props: { text: 'راهنمای محصول ۱۲۳', level: 2 } },
        { id: 'example_link', type: 'content.richText', version: 2, props: { dir: 'rtl', content: { type: 'doc', content: [
          { type: 'paragraph', attrs: { dir: 'rtl', textAlign: 'right' }, content: [
            { type: 'text', text: 'مشاهده محصول', marks: [{ type: 'link', attrs: { href: 'https://example.invalid/item' } }] },
            { type: 'text', text: ' echo 123', marks: [{ type: 'code' }] },
          ] },
        ] } } },
        { id: 'restricted_content', type: 'content.restricted', version: 1, props: { audience: 'signed-in' }, children: [
          { id: 'restricted_heading', type: 'content.heading', version: 1, props: { text: 'محتوای اختصاصی آزمون', level: 2 } },
        ] },
      ] }),
    } })
    const machineView = await send('pages', second, manager, 'GET', undefined, 200, 'fr')
    assert.equal(machineView.source.canGenerate, true)
    const input = { updatedAt: null, sourceVersion: machineView.source.generationVersion }
    const beforeSingle = freeCalls
    await send('pages', second, author, 'POST', input, 403, 'fr')
    await send('pages', second, manager, 'POST', { ...input, sourceVersion: 'stale' }, 409, 'fr')
    assert.equal(freeCalls, beforeSingle)
    freeReady = false
    // Keep this independent outage scenario outside the manager's ten-request window.
    await send('pages', second, await staff('cms.pages'), 'POST', { ...input, freeBatch: false }, 503, 'fr')
    assert.equal(freeCalls, beforeSingle + 1)
    assert.equal(await db.contentTranslation.count({ where: { pageId: second.id, locale: 'fr' } }), 0)
    freeReady = true
    assert.equal(modelCalls, 0)
    const frenchTerms = 'محصول = Produit'
    const englishTerms = 'محصول = Product'
    const { updateJsonSetting } = load('src/modules/settings/server.ts')
    for (const [locale, terms] of [['fr', frenchTerms], ['en', englishTerms]]) {
      await updateJsonSetting('content.translation.terms.v1.' + locale, async value => { value.terms = terms })
    }
    modelReply = () => ({ segments: [] })
    await send('pages', second, manager, 'POST', input, 502, 'fr')
    modelReply = (segments, system, terms) => {
      assert.match(system, /French \(fr\)/)
      assert.match(system, /Apply the provided glossary pairs/)
      assert.equal(terms, frenchTerms)
      assert.equal(JSON.stringify(segments).includes('echo'), false)
      assert.equal(JSON.stringify(segments).includes('محتوای اختصاصی آزمون'), false)
      assert.ok(segments.find(segment => segment.text.includes('⟦0⟧')))
      return { segments: segments.map(({ id, text, context }) => ({
        id, text: context === 'article title' ? 'Guide français' : text.includes('⟦0⟧') ? terms.split(' = ')[1] + ' ⟦0⟧' : 'Voir le produit',
      })) }
    }
    let french = await send('pages', second, manager, 'POST', input, 200, 'fr')
    assert.ok(freeCalls > beforeSingle + 1)
    assert.equal(modelCalls, 0)
    assert.equal(french.slug, 'guide-français')
    assert.equal(french.publishedAt, null)
    assert.equal(await published.readLocalizedPublication('pages', 'fr', french.slug), null)
    assert.equal(await db.auditLog.count({ where: { targetType: 'content-translations', targetId: String(french.id), action: 'content.translation.machine' } }), 1)
    const savedFrench = await db.contentTranslation.findUniqueOrThrow({ where: { id: french.id } })
    const [heading, prose, restricted] = JSON.parse(savedFrench.document).blocks
    assert.equal(heading.props.text, 'Produit ۱۲۳')
    assert.equal(prose.props.dir, 'auto')
    const paragraph = prose.props.content.content[0]
    assert.equal(paragraph.content[0].marks[0].attrs.href, 'https://example.invalid/item')
    assert.equal(paragraph.content[1].text, ' echo 123')
    assert.equal(restricted.children[0].props.text, 'محتوای اختصاصی آزمون')
    french = await send('pages', second, manager, 'PATCH', { action: 'publish', updatedAt: french.updatedAt, sourceVersion: french.sourceVersion }, 200, 'fr')
    assert.ok(french.publishedAt)
    assert.equal(await published.readLocalizedPublication('pages', 'fr', french.slug), null)
    await configure('en,es,fr', true)
    assert.equal((await published.readLocalizedPublication('pages', 'fr', french.slug)).title, 'Guide français')

    const validReply = modelReply
    modelReply = async (...args) => {
      const { segments } = await validReply(...args)
      segments[0].text = 'Guide révisé'
      return { segments }
    }
    const regenerated = await send('pages', second, manager, 'POST', { ...input, updatedAt: french.updatedAt }, 200, 'fr')
    assert.equal(regenerated.title, 'Guide révisé')
    assert.equal(modelCalls, 0)
    assert.equal(regenerated.slug, french.slug)
    assert.equal((await published.readLocalizedPublication('pages', 'fr', french.slug)).title, 'Guide français')
    modelReply = async (...args) => {
      await db.page.update({ where: { id: second.id }, data: { title: 'Concurrent source edit' } })
      return validReply(...args)
    }
    await send('pages', second, manager, 'POST', { ...input, updatedAt: regenerated.updatedAt }, 409, 'fr')
    assert.equal((await db.contentTranslation.findUniqueOrThrow({ where: { id: french.id } })).updatedAt.toISOString(), regenerated.updatedAt)
    await configure('en,es', true)
    assert.equal(await published.readLocalizedPublication('pages', 'fr', french.slug), null)
    await send('pages', page, manager, 'PUT', { updatedAt: stale.updatedAt, document: document('Stale edit') }, 409)
    const writes = await Promise.all([0, 1].map(() => http.PUT(request('/api/admin/content-translations', 'PUT', manager, {
      updatedAt: version.updatedAt, document: document('Unpublished edit'),
    }), context('pages', page.id))))
    assert.deepEqual(writes.map(item => item.status).sort(), [200, 409])
    const draftAfter = await writes.find(item => item.ok).json()
    assert.match((await published.readLocalizedPublication('pages', 'en', value)).document, /First English edition/)
    assert.doesNotMatch((await published.readLocalizedPublication('pages', 'en', value)).document, /Unpublished edit/)
    assert.equal((await db.contentTranslation.findUniqueOrThrow({ where: { id: version.id } })).liveSearchText, 'first english edition')
    let competing = await send('pages', second, manager, 'PATCH', draft, 201)
    competing = await send('pages', second, manager, 'PUT', { updatedAt: competing.updatedAt, document: document('Other page') }, 200)
    await send('pages', second, manager, 'PATCH', { action: 'publish', updatedAt: competing.updatedAt, sourceVersion: competing.sourceVersion }, 409)
    assert.equal((await published.listLocalizedPublications('en', 'pages')).length, 1)

    version = await send('pages', page, manager, 'PATCH', { action: 'details', updatedAt: draftAfter.updatedAt, title: 'Buying guide', summary: 'Learn how to buy.', slug: value + '-new' }, 200)
    await db.page.update({ where: { id: page.id }, data: { title: 'Edited source ' + value } })
    await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: version.updatedAt, sourceVersion: version.sourceVersion }, 409)
    const latest = (await send('pages', page, manager, 'GET', undefined, 200)).translation
    assert.equal(latest.sourceChanged, true)
    const oldPublication = (await batchList(coverageList)).counts.find(row => row.code === 'en')
    assert.equal(oldPublication.live, 0)
    assert.equal(oldPublication.stale, 1)
    failPublicationAudit = true
    try {
      await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: latest.updatedAt, sourceVersion: latest.sourceVersion }, 500)
    } finally { failPublicationAudit = false }
    assert.equal(await published.readLocalizedPublication('pages', 'en', value + '-new'), null)
    assert.equal((await published.readLocalizedPublication('pages', 'en', value)).redirect, false)
    assert.equal(await db.contentRevision.count({ where: { entityType: 'content-translations', entityId: version.id, snapshot: { contains: value + '-new' } } }), 1)
    version = await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: latest.updatedAt, sourceVersion: latest.sourceVersion }, 200)
    const reviewedPublication = (await batchList(coverageList)).counts.find(row => row.code === 'en')
    assert.equal(reviewedPublication.live, 1)
    assert.equal(reviewedPublication.stale, 0)
    assert.equal((await published.readLocalizedPublication('pages', 'en', value)).redirect, true)
    assert.match((await published.readLocalizedPublication('pages', 'en', value + '-new')).document, /Unpublished edit/)
    await db.page.update({ where: { id: page.id }, data: { status: 'DRAFT' } })
    assert.equal(await published.readLocalizedPublication('pages', 'en', value), null)
    assert.deepEqual(await published.translationLinks('pages', page.id), {})
    const retired = new Set([live.defaultPath, live.path, live.path + '-new'])
    assert.ok(!(await sitemap()).some(item => retired.has(new URL(item.url).pathname)))
    assert.equal((await editionRequest('es', firstSpanishPart.search)).status, 404)
    const discovery = await llmsTxt()
    for (const path of retired) assert.ok(!discovery.includes(path + ')'))
    await send('pages', page, manager, 'PATCH', { action: 'withdraw', updatedAt: version.updatedAt }, 200)
    assert.ok(await db.contentRevision.count({ where: { entityType: 'content-translations', entityId: version.id } }) >= 6)
    assert.ok(await db.auditLog.count({ where: { targetType: 'content-translations', targetId: String(version.id), action: 'content.translation.publish' } }) === 2)

    await db.post.update({ where: { id: article.id }, data: { title: value + ' article', excerpt: 'Original article excerpt' } })
    let postVersion = await send('posts', article, journal, 'PATCH', draft, 201)
    assert.equal((await published.englishStoryCards([article.id])).size, 0)
    postVersion = await send('posts', article, journal, 'PUT', { updatedAt: postVersion.updatedAt, document: document('English article') }, 200)
    postVersion = await send('posts', article, journal, 'PATCH', { action: 'publish', updatedAt: postVersion.updatedAt, sourceVersion: postVersion.sourceVersion }, 200)
    const postReport = '/api/admin/content-translations/batch?kind=posts&locale=en&view=coverage&q=' + value
    const englishPostCoverage = async () => (await batchList(postReport, journal)).counts.find(row => row.code === 'en')
    assert.equal((await englishPostCoverage()).live, 1)
    await db.post.update({ where: { id: article.id }, data: { excerpt: 'Revised article excerpt' } })
    assert.equal((await englishPostCoverage()).live, 0)
    assert.equal((await englishPostCoverage()).stale, 1)
    await send('posts', article, journal, 'PATCH', { action: 'publish', updatedAt: postVersion.updatedAt, sourceVersion: postVersion.sourceVersion }, 409)
    postVersion = (await send('posts', article, journal, 'GET', undefined, 200)).translation
    assert.equal(postVersion.sourceChanged, true)
    await send('posts', article, journal, 'PATCH', { action: 'publish', updatedAt: postVersion.updatedAt, sourceVersion: postVersion.sourceVersion }, 200)
    assert.equal((await englishPostCoverage()).live, 1)
    assert.match((await published.readLocalizedPublication('posts', 'en', value)).document, /English article/)
    assert.deepEqual((await published.englishStoryCards([article.id])).get(article.id),
      { title: draft.title, summary: draft.summary, path: '/en/blog/' + value })
    const previousEditions = (await editions.siteEditions()).codes
    await configure('ar', false)
    assert.deepEqual(await published.translationLinks('posts', article.id), {})
    assert.equal(await published.readLocalizedPublication('posts', 'en', value), null)
    assert.equal((await published.englishStoryCards([article.id])).size, 0)
    await configure(previousEditions.join(','), true)
    assert.deepEqual(await published.translationLinks('posts', article.id), { en: '/en/blog/' + value })
    await db.post.update({ where: { id: article.id }, data: { audienceGroups: '["restricted"]' } })
    assert.equal(await published.readLocalizedPublication('posts', 'en', value), null)
    assert.deepEqual(await published.listLocalizedPublications('en', 'posts'), [])
    assert.equal((await published.englishStoryCards([article.id])).size, 0)
    assert.ok(!(await batchList('/api/admin/content-translations/batch?kind=posts&locale=es', journal)).items.some(item => item.id === article.id))

    assert.equal((await kits.GET(request('/api/admin/extension-developer/ocean'), kitContext('ocean'))).status, 403)
    assert.equal((await kits.GET(request('/api/admin/extension-developer/ocean', 'GET', manager), kitContext('ocean'))).status, 403)
    const bundle = await kits.GET(request('/api/admin/extension-developer/ocean', 'GET', studio), kitContext('ocean'))
    assert.equal(bundle.status, 200)
    assert.match(bundle.headers.get('content-disposition'), /ocean-1\.0\.0\.zip/)
    assert.equal(JSON.parse(readZip(Buffer.from(await bundle.arrayBuffer()), PACKAGE_LIMITS).get('manifest.json')).id, 'ocean')
    const guide = await kits.GET(request('/api/admin/extension-developer/authoring?download', 'GET', studio), kitContext('authoring'))
    assert.match(guide.headers.get('content-disposition'), /authoring\.md/)
    assert.match(await guide.text(), /package:zip/)
    assert.equal((await kits.GET(request('/api/admin/extension-developer/missing', 'GET', studio), kitContext('__proto__'))).status, 404)
    await configure('es', true)
    await db.setting.deleteMany({ where: { key: { in: backgroundKeys } } })
    const fullAdmin = await db.user.create({ data: { role: 'ADMIN', email: value + 'owner@example.invalid', passwordHash: 'fixture' } })
    users.push(fullAdmin.id)
    const fullSession = await tokenOf(fullAdmin)
    const extension = load('src/app/api/admin/extensions/route.ts')
    const background = load('src/modules/content/server/translations/background.ts')
    const toggle = (token, on) => extension.PATCH(request('/api/admin/extensions', 'PATCH', token, {
      id: 'publication-languages', settings: { languages: 'es', background_drafts: on },
    }))
    assert.equal(await background.runBackgroundTranslation(), 'disabled')
    assert.equal((await toggle(studio, true)).status, 403)
    assert.equal((await toggle(fullSession, true)).status, 200)
    const pending = await make('pages')
    const source = await db.page.update({ where: { id: pending.id }, data: {
      editorFormat: 'blocks-v1', contentDocument: JSON.stringify(document('عنوان آزمایشی پس‌زمینه')),
    } })
    const last = 'content.translation.background.cursor.v1'
    await db.setting.create({ data: { key: last, value: JSON.stringify({ 'pages:es': pending.id - 1 }) } })
    const counts = { free: freeCalls, paid: modelCalls }
    modelReply = segments => ({ segments: segments.map(({ id, text }) => ({
      id, text: 'Traducción de prueba ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
    })) })
    const sourceVersion = load('src/modules/content/server/translations/source.ts').generationSourceDigest(source)
    await send('pages', source, manager, 'POST', { automatic: true, freeBatch: true, updatedAt: null, sourceVersion }, 409, 'es')
    freeReady = false
    assert.equal(await background.runBackgroundTranslation(), 'provider-unavailable')
    freeReady = true
    const attempts = await Promise.all([background.runBackgroundTranslation(), background.runBackgroundTranslation()])
    assert.deepEqual(attempts.sort(), ['busy', 'draft-created'])
    const scheduled = await db.contentTranslation.findFirstOrThrow({ where: { pageId: pending.id, locale: 'es' } })
    assert.equal(scheduled.publishedAt, null)
    assert.equal(await db.contentTranslationPath.count({ where: { translationId: scheduled.id } }), 0)
    assert.ok(freeCalls > counts.free)
    assert.equal(modelCalls, counts.paid)
    assert.equal(await db.auditLog.count({ where: { actorUserId: fullAdmin.id, targetType: 'content-translations', targetId: String(scheduled.id), requestId: 'background' } }), 1)

    const editorialReviewPage = await make('pages')
    const editorialReviewHtml = '<details class="mc-decor mc-decor-spoiler" data-mc-decoration="spoiler"><summary>جزئیات</summary><div><img src="/images/review.png" alt="تصویر" /></div></details>'
    await db.page.update({ where: { id: editorialReviewPage.id }, data: { editorFormat: 'legacy', content: editorialReviewHtml } })
    const backgroundLegacyPage = await make('pages')
    const tableHtml = '<table><thead><tr><th colspan="2">مشخصات محصول</th><th>وضعیت</th></tr></thead><tbody><tr><th rowspan="2">گروه</th><td><a href="/products/table-item">عنوان محصول</a></td><td>فعال</td></tr><tr><td>عنوان دوم</td><td>ناموجود</td></tr></tbody></table>'
    const linkedFigure = '<figure><a href="/products/linked-figure" target="_self"><img src="/images/linked.png" alt="تصویر پیونددار" width="800" height="450"></a><figcaption>توضیح تصویر پیونددار</figcaption></figure>'
    const { scheduledLegacyDocument } = load('src/modules/content/server/translations/legacy-source.ts')
    for (const unsupportedFigure of [
      linkedFigure.replace('/products/linked-figure', 'javascript:void(0)'),
      linkedFigure.replace('target="_self"', 'target="_blank"'),
      linkedFigure.replace('target="_self"', 'rel="nofollow"'),
      linkedFigure.replace('توضیح تصویر پیونددار', '<img src="/images/second.png" alt="عکس دوم">'),
      linkedFigure.replace('</a>', 'متن پیوند</a>'),
    ]) assert.equal(scheduledLegacyDocument(unsupportedFigure), null)
    const linkedParagraph = scheduledLegacyDocument('<p><a href="/products/image"><img src="/images/paragraph.png" alt="تصویر"></a></p>')
    assert.equal(linkedParagraph.blocks[0].props.link, '/products/image')
    assert.equal(linkedParagraph.blocks[0].props.image.src, '/images/paragraph.png')
    const decorations = '[note]یادداشت مرجع[/note][tip]نکتهٔ مرجع[/tip][warning]توجه به <a href="/products/warning-link">راهنما</a>[/warning][success]جمع‌بندی مرجع[/success]'
      + '<blockquote class="mc-decor mc-decor-quote" data-mc-decoration="quote"><p>گفتهٔ مرجع</p></blockquote>'
      + '<details class="mc-decor mc-decor-spoiler" data-mc-decoration="spoiler" open><summary>جزئیات مرجع</summary><div><p>[highlight]متن پنهان[/highlight]</p></div></details>'
      + '<div class="mc-decor mc-decor-columns" data-mc-decoration="columns">'
      + '<div><p>پیش از تصویر</p><a href="/products/column-image"><img src="/images/column.png" alt="عکس ستون" width="640" height="360"></a><p>پس از تصویر</p></div>'
      + '<div>' + linkedFigure.replace('/products/linked-figure', '/products/column-figure').replace('/images/linked.png', '/images/column-figure.png')
      + '<figure style="text-align: center"><img src="/images/second-column.png" alt="عکس دیگر" width="640"><figcaption><em>توضیح ستون</em> <a href="/blog">راهنما</a></figcaption></figure><p>ستون دوم</p></div></div>'
    const { cleanRichText } = load('src/shared/content/sanitize.ts')
    const savedStructure = cleanRichText('<blockquote dir="ltr"><p>نقل قول نمونه</p></blockquote><ol start="4" dir="rtl"><li>بند شماره‌دار</li></ol>')
    const richStructure = scheduledLegacyDocument(savedStructure).blocks[0].props.content.content
    assert.deepEqual(richStructure.map(node => [node.type, node.attrs.dir, node.attrs.start]), [
      ['blockquote', 'ltr', undefined], ['orderedList', 'rtl', 4],
    ])
    assert.equal(scheduledLegacyDocument(savedStructure.replace('dir="ltr"', 'dir="invalid"')), null)
    assert.equal(scheduledLegacyDocument('<p>متن قدیمی</p><ul></ul>'), null)
    assert.match(cleanRichText('<ol start="0"><li>بند</li></ol>'), /^<ol>/)
    const savedCode = cleanRichText('<pre><code>echo original-code &lt;literal&gt; &amp;&amp; ls</code></pre>')
    assert.match(savedCode, /tabindex="0" role="region" aria-label="بلوک کد"/)
    assert.equal(scheduledLegacyDocument(savedCode.replace('tabindex="0"', 'tabindex="1"')), null)
    const groupedList = '<ul><li><div class="archive-summary"><h1>عنوان گروه</h1><p>توضیح <a href="/blog">گروه</a></p><img src="/images/archive.png" alt="عکس آرشیو" width="640" height="360"><p><img src="/images/item.png" alt="عکس بند" width="320"></p></div><div class="archive-space"></div><h2>عنوان بعدی</h2></li></ul>'
    assert.equal(scheduledLegacyDocument(groupedList.replace('class="archive-summary"', 'class="archive-summary" onclick="alert(1)"')), null)
    assert.equal(scheduledLegacyDocument(groupedList.replace('/images/archive.png', 'javascript:void(0)')), null)
    const legacyHtml = '<h2>راهنمای خرید</h2><p>برای دیدن <a href="/products/test" target="_blank">محصول</a> کلیک کنید.</p><ul><li>مورد اول</li><li>مورد دوم</li></ul><figure><img src="https://example.invalid/fixture.png" alt="تصویر نمونه" width="800"><figcaption>توضیح عکس</figcaption></figure>' + savedCode + savedStructure + groupedList + tableHtml + decorations + linkedFigure
    await db.page.update({ where: { id: backgroundLegacyPage.id }, data: { editorFormat: 'legacy', content: legacyHtml } })
    const legacySource = await db.page.findUniqueOrThrow({ where: { id: backgroundLegacyPage.id } })
    const legacyQueue = '/api/admin/content-translations/batch?kind=pages&locale=es&view=automatic&after=' + (backgroundLegacyPage.id - 1)
    const editorialQueue = await batchList('/api/admin/content-translations/batch?kind=pages&locale=es&view=automatic&after=' + (editorialReviewPage.id - 1))
    assert.ok(editorialQueue.items.some(item => item.id === editorialReviewPage.id))
    assert.ok(!editorialQueue.items.some(item => item.id === backgroundLegacyPage.id))
    const beforeBrowser = freeCalls
    await send('pages', legacySource, operator, 'POST', {
      automatic: true, freeBatch: true, updatedAt: null,
      sourceVersion: load('src/modules/content/server/translations/source.ts').generationSourceDigest(legacySource),
      legacyDocument: document('نسخهٔ مرورگر'), legacyUpdatedAt: legacySource.updatedAt.toISOString(),
    }, 409, 'es')
    assert.equal(freeCalls, beforeBrowser, 'scheduled legacy items must not be sent by the browser')
    const pointAtPage = async id => {
      await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ 'pages:es': id - 1 }) } })
      await db.setting.deleteMany({ where: { key: 'lease.content.translation.background' } })
    }
    await pointAtPage(editorialReviewPage.id)
    assert.equal(await background.runBackgroundTranslation(), 'draft-created', 'editorial review must not use a worker slot ahead of convertible content')
    assert.equal(await db.contentTranslation.count({ where: { pageId: editorialReviewPage.id, locale: 'es' } }), 0)
    assert.equal((await db.page.findUniqueOrThrow({ where: { id: editorialReviewPage.id } })).content, editorialReviewHtml)
    const converted = await db.contentTranslation.findFirstOrThrow({ where: { pageId: backgroundLegacyPage.id, locale: 'es' } })
    const migratedDocument = JSON.parse(converted.document)
    assert.deepEqual(migratedDocument.blocks.map(block => block.type), [
      'content.richText', 'content.image', 'content.richText', 'content.callout', 'content.callout', 'content.callout',
      'content.callout', 'content.quote', 'content.faq', 'layout.columns', 'content.image',
    ])
    assert.deepEqual(migratedDocument.blocks.slice(3, 7).map(block => block.props.tone), ['info', 'info', 'warning', 'success'])
    assert.match(JSON.stringify(migratedDocument.blocks[5]), /\/products\/warning-link/)
    assert.match(migratedDocument.blocks[5].props.title, /Traducción de prueba/)
    const disclosure = migratedDocument.blocks[8]
    assert.equal(disclosure.props.open, 'all')
    assert.match(disclosure.props.items[0].question, /Traducción de prueba/)
    assert.match(JSON.stringify(disclosure.props.items[0].answer), /"type":"highlight"/)
    assert.deepEqual(migratedDocument.blocks[9].props.columns, { desktop: 2, tablet: 2, mobile: 1 })
    assert.equal(migratedDocument.blocks[9].children.length, 2)
    const [firstColumn, secondColumn] = migratedDocument.blocks[9].children
    assert.deepEqual(firstColumn.children.map(block => block.type), ['content.richText', 'content.image', 'content.richText'])
    assert.equal(firstColumn.children[0].id, firstColumn.id + '_text')
    assert.equal(firstColumn.children[2].id, firstColumn.id + '_text_2')
    const columnImage = firstColumn.children[1].props
    assert.equal(columnImage.link, '/products/column-image')
    assert.equal(columnImage.image.src, '/images/column.png')
    assert.equal(columnImage.image.width, 640)
    assert.equal(columnImage.image.height, 360)
    assert.match(columnImage.image.alt, /Traducción de prueba/)
    assert.deepEqual(secondColumn.children.map(block => block.type), ['content.image', 'content.image', 'content.richText'])
    const nestedFigure = secondColumn.children[0].props
    assert.equal(nestedFigure.link, '/products/column-figure')
    assert.equal(nestedFigure.image.src, '/images/column-figure.png')
    assert.match(nestedFigure.image.caption, /Traducción de prueba/)
    const formattedImage = secondColumn.children[1].props.image
    assert.equal(formattedImage.align, 'center')
    assert.equal(formattedImage.width, 640)
    const formattedCaption = formattedImage.captionRich.content[0].content
    assert.match(formattedCaption[0].text, /Traducción de prueba/)
    assert.equal(formattedCaption[0].marks[0].type, 'italic')
    assert.deepEqual(formattedCaption.at(-1).marks, [{ type: 'link', attrs: { href: '/blog' } }])
    const translatedFigure = migratedDocument.blocks.at(-1).props
    assert.equal(translatedFigure.link, '/products/linked-figure')
    assert.equal(translatedFigure.image.src, '/images/linked.png')
    assert.equal(translatedFigure.image.width, 800)
    assert.equal(translatedFigure.image.height, 450)
    assert.match(translatedFigure.image.alt, /Traducción de prueba/)
    assert.match(translatedFigure.image.caption, /Traducción de prueba/)
    for (const column of [firstColumn, secondColumn]) assert.match(JSON.stringify(column), /Traducción de prueba/)
    assert.equal(migratedDocument.blocks[1].props.image.src, 'https://example.invalid/fixture.png')
    assert.equal(migratedDocument.blocks[1].props.image.width, 800)
    assert.match(converted.document, /\/products\/test/)
    assert.match(converted.document, /echo original-code <literal> && ls/)
    const refreshedStructure = migratedDocument.blocks[2].props.content.content.filter(node => node.type === 'blockquote' || node.type === 'orderedList')
    assert.deepEqual(refreshedStructure.map(node => [node.type, node.attrs.dir, node.attrs.start]), [
      ['blockquote', 'auto', undefined], ['orderedList', 'auto', 4],
    ])
    const group = migratedDocument.blocks[2].props.content.content.find(node => node.type === 'bulletList').content[0].content[0]
    assert.equal(group.type, 'legacyTextGroup')
    assert.equal(group.attrs.className, 'archive-summary')
    assert.deepEqual(group.content.map(node => node.type), ['heading', 'paragraph', 'legacyGroupImage', 'paragraph'])
    assert.equal(group.content[0].attrs.level, 2)
    assert.match(group.content[0].content[0].text, /Traducción de prueba/)
    assert.equal(group.content[1].content.at(-1).marks[0].attrs.href, '/blog')
    assert.equal(group.content[2].attrs.src, '/images/archive.png')
    assert.equal(group.content[2].attrs.height, 360)
    assert.match(group.content[2].attrs.alt, /Traducción de prueba/)
    assert.equal(group.content[3].content[0].attrs.src, '/images/item.png')
    const table = migratedDocument.blocks[2].props.content.content.find(node => node.type === 'table')
    assert.deepEqual(table.content.map(row => row.content.map(cell => [cell.type, cell.attrs.colspan, cell.attrs.rowspan])), [
      [['tableHeader', 2, 1], ['tableHeader', 1, 1]],
      [['tableHeader', 1, 2], ['tableCell', 1, 1], ['tableCell', 1, 1]],
      [['tableCell', 1, 1], ['tableCell', 1, 1]],
    ])
    assert.match(JSON.stringify(table), /Traducción de prueba/)
    assert.match(JSON.stringify(table), /\/products\/table-item/)
    assert.doesNotMatch(JSON.stringify(table), /مشخصات محصول|عنوان محصول|ناموجود/)
    assert.equal(converted.publishedAt, null)
    assert.equal((await db.page.findUniqueOrThrow({ where: { id: backgroundLegacyPage.id } })).content, legacyHtml)

    const interruptedPage = await make('pages')
    const interruptedPost = await make('posts')
    await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({
      last: 'posts:es', 'pages:es': interruptedPage.id - 1, 'posts:es': interruptedPost.id - 1,
    }) } })
    await db.setting.deleteMany({ where: { key: backgroundLeaseKey } })
    const draftOf = (field, id) => db.contentTranslation.findMany({ where: { [field]: id, locale: 'es' } })
    await workerUntilInterrupted()
    assert.equal((await draftOf('pageId', interruptedPage.id)).length, 0)
    await resumedTranslation('busy')
    await expireBackgroundLease()
    await workerUntilInterrupted()
    assert.equal((await draftOf('postId', interruptedPost.id)).length, 0)
    await expireBackgroundLease()
    await resumedTranslation('draft-created')
    assert.equal((await draftOf('postId', interruptedPost.id)).length, 0, 'resuming the page lane leaves the article for its own turn')
    await expireBackgroundLease()
    await resumedTranslation('draft-created')
    for (const [field, id] of [['pageId', interruptedPage.id], ['postId', interruptedPost.id]]) {
      const drafts = await draftOf(field, id)
      assert.equal(drafts.length, 1)
      assert.equal(drafts[0].publishedAt, null)
    }

    const unsupported = await make('pages')
    await db.page.update({ where: { id: unsupported.id }, data: { editorFormat: 'legacy', content: '<p>[form sample]</p><p style="display:none">private example</p>' } })
    assert.ok((await batchList(legacyQueue)).items.some(item => item.id === unsupported.id))
    await pointAtPage(unsupported.id)
    const beforeUnsupported = freeCalls
    assert.equal(await background.runBackgroundTranslation(), 'skipped')
    assert.equal(freeCalls, beforeUnsupported)
    assert.equal(await db.contentTranslation.count({ where: { pageId: unsupported.id } }), 0)
    const longPage = await make('pages')
    const sourceLine = ('بند نمونه با پیوند https://example.invalid/path و شماره ۱۲۳ و نشان 🧪. ').repeat(230).trim()
    const embeddedFixture = 'https://player.vimeo.com/video/123456789#t=60s'
    assert.equal(scheduledLegacyDocument(`<iframe src="${embeddedFixture.replace('#', '?autoplay=1#')}" width="640" height="480"></iframe>`), null)
    assert.equal(scheduledLegacyDocument(`<iframe src="${embeddedFixture}" width="640" height="160"></iframe>`), null)
    const formShortcode = '[form slug="fixture-validation"]'
    assert.equal(scheduledLegacyDocument('<p>[form id="42"]</p>'), null)
    const { editorialMediaHtml } = load('src/shared/media/editorial.ts')
    const listedAudio = editorialMediaHtml({
      kind: 'audio', src: '/files/legacy-list-audio.mp3', title: 'صوت داخل فهرست',
      poster: '/files/legacy-list-art.jpg', ratio: '4:3', audioKind: 'voice',
    })
    const listedVideo = editorialMediaHtml({ kind: 'embed', src: embeddedFixture, title: 'ویدیو داخل فهرست' })
      .replace('</figure>', `<div class="mc-media-slot" data-mc-player="">${listedAudio}</div></figure>`)
    const listedMedia = `<ul><li style="text-align: center"><p>رسانهٔ آزمایشی</p>${listedVideo}</li></ul>`
    const audio = editorialMediaHtml({
      kind: 'audio', src: '/files/test-podcast.mp3', title: 'گفت‌وگو', caption: 'توضیح قسمت',
      audioKind: 'podcast',
    })
    const video = cleanRichText(editorialMediaHtml({
      kind: 'video', src: '/files/test-video.mp4', poster: '/files/test-poster.jpg', title: 'نمایش نمونه', ratio: '4:3',
    }))
    assert.equal(scheduledLegacyDocument(audio.replace('توضیح قسمت', '<strong>توضیح قسمت</strong>')), null)
    const checklist = '<ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label>' +
      '<div><p>بند اول <a href="/blog">پیوند راهنما</a></p></div></li><li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>بند دوم</p></div></li></ul>'
    assert.equal(scheduledLegacyDocument(checklist.replace('data-checked="true"', 'data-checked="false"')), null)
    const longHtml = '<div><div><p dir="rtl" style="text-align: center;">' + sourceLine + '</p></div><div><details open><summary>پرسش نمونه</summary><p>پاسخ با <a href="/blog">پیوند اصلی</a></p></details></div>' +
      `<iframe src="${embeddedFixture}" title="ویدیو نمونه" width="640" height="480" loading="lazy"></iframe>${audio}${video}${checklist}<p>H<sub>2</sub>O · x<sup>2</sup></p><p style="line-height:1.6"><span style="font-size:18px;color:#ea0060"><span style="background-color:#ffffff">عبارت آزمون</span></span></p>${listedMedia}<p>${formShortcode}</p></div>`
    assert.deepEqual(scheduledLegacyDocument(longHtml).blocks[0].props.content.content[0].attrs, { dir: 'rtl', textAlign: 'center' })
    await db.page.update({ where: { id: longPage.id }, data: { editorFormat: 'legacy', content: longHtml } })
    await pointAtPage(longPage.id)
    const priorReply = modelReply
    const segmentIds = new Set()
    let longRequests = 0
    modelReply = segments => {
      longRequests++
      for (const { id } of segments) {
        assert.ok(!segmentIds.has(id))
        segmentIds.add(id)
      }
      assert.ok(JSON.stringify(segments).length <= 8_000)
      return { segments: segments.map(({ id, context, text }) => ({
        id, text: context === 'search description' ? 'Resumen ' + (text.match(/⟦\d+⟧/g) ?? []).join(' ')
          : text.replaceAll('بند', 'Párrafo').replaceAll('گفت‌وگو', 'Conversación').replaceAll('توضیح قسمت', 'Texto del episodio'),
      })) }
    }
    try {
      assert.equal(await background.runBackgroundTranslation(), 'draft-created')
      assert.ok(longRequests >= 2, 'the long paragraph must cross provider request boundaries')
      const row = await db.contentTranslation.findUniqueOrThrow({ where: { pageId_locale: { pageId: longPage.id, locale: 'es' } } })
      assert.equal(row.publishedAt, null)
      const blocks = JSON.parse(row.document).blocks
      assert.equal(blocks[0].props.content.content[0].content[0].text, sourceLine.replaceAll('بند', 'Párrafo'))
      assert.deepEqual(blocks[0].props.content.content[0].attrs, { dir: 'auto', textAlign: 'center' })
      assert.equal(blocks[1].type, 'content.faq')
      assert.equal(blocks[1].props.open, 'all')
      assert.deepEqual(blocks[1].props.items[0].answer.content[0].content.at(-1).marks, [{ type: 'link', attrs: { href: '/blog' } }])
      assert.equal(blocks[2].type, 'content.embed')
      assert.equal(blocks[2].props.embed.url, embeddedFixture)
      const lastParagraph = blocks.at(-1).props.content.content.at(-1)
      assert.equal(lastParagraph.content[0].text, formShortcode)
      assert.equal(blocks[2].props.ratio, '4:3')
      assert.equal(blocks[3].type, 'content.audio')
      assert.equal(blocks[3].props.audioKind, 'podcast')
      assert.equal(blocks[3].props.title, 'Conversación')
      assert.equal(blocks[3].props.file.src, '/files/test-podcast.mp3')
      assert.equal(blocks[3].props.file.caption, 'Texto del episodio')
      assert.equal(blocks[4].type, 'content.video')
      assert.equal(blocks[4].props.file.src, '/files/test-video.mp4')
      assert.equal(blocks[4].props.poster.src, '/files/test-poster.jpg')
      assert.equal(blocks[4].props.ratio, '4:3')
      const tasks = blocks[5].props.content.content[0]
      assert.equal(tasks.type, 'taskList')
      assert.deepEqual(tasks.content.map(item => item.attrs.checked), [true, false])
      assert.equal(tasks.content[0].content[0].content[1].marks[0].attrs.href, '/blog')
      const notation = blocks[5].props.content.content[1].content.filter(node => node.marks)
      assert.deepEqual(notation.map(node => [node.text, node.marks[0].type]), [['2', 'subscript'], ['2', 'superscript']])
      const styled = blocks[5].props.content.content[2]
      assert.deepEqual(styled.attrs.typography, { 'line-height': '1.6' })
      assert.deepEqual(styled.content[0].marks[0].attrs.typography, { 'font-size': '18px', color: '#ea0060', 'background-color': '#ffffff' })
      const listItem = blocks[5].props.content.content[3].content[0]
      assert.equal(listItem.attrs.textAlign, 'center')
      assert.deepEqual(listItem.content.slice(1).map(node => [node.type, node.attrs.media.kind, node.attrs.media.src]), [
        ['editorialMedia', 'embed', embeddedFixture], ['editorialMedia', 'audio', '/files/legacy-list-audio.mp3'],
      ])
      assert.equal(listItem.content[2].attrs.media.poster, '/files/legacy-list-art.jpg')
      assert.equal(listItem.content[2].attrs.media.audioKind, 'voice')
      assert.equal((await db.page.findUniqueOrThrow({ where: { id: longPage.id } })).content, longHtml)
    } finally { modelReply = priorReply }

    const { translatedLocales } = load('src/i18n/publication-languages.ts')
    const matrix = []
    const original = '<p>متن قدیمی و <a href="/blog">پیوند نمونه</a> با شماره ۱۲۳</p>'
    const modern = JSON.stringify(document('عنوان تازه ۱۲۳'))
    for (const kind of ['pages', 'posts']) {
      const owner = kind === 'pages' ? db.page : db.post
      for (const [editorFormat, fields] of [['legacy', { content: original }], ['blocks-v1', { contentDocument: modern }]]) {
        const row = await make(kind)
        const source = await owner.update({ where: { id: row.id }, data: { editorFormat, ...fields } })
        matrix.push({ kind, row: source, owner })
      }
    }
    const languageSetting = await db.setting.findUniqueOrThrow({ where: { key } })
    const enabled = JSON.parse(languageSetting.value)
    const languages = translatedLocales.join(',')
    try {
      await db.setting.update({ where: { key }, data: { value: JSON.stringify({ ...enabled, settings: { ...enabled.settings, languages } }) } })
      const lanes = translatedLocales.flatMap(locale => ['pages', 'posts'].map(kind => `${kind}:${locale}`))
      const expected = new Set()
      const beforeMatrix = modelCalls
      for (const { kind, row, owner } of matrix) {
        for (const locale of translatedLocales) {
          const lane = `${kind}:${locale}`
          const predecessor = lanes.at(lanes.indexOf(lane) - 1)
          await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ last: predecessor, [lane]: row.id - 1 }) } })
          await db.setting.deleteMany({ where: { key: backgroundLeaseKey } })
          assert.equal(await background.runBackgroundTranslation(), 'draft-created', `${kind} ${row.editorFormat} ${locale}`)
          const target = kind === 'pages' ? { pageId: row.id } : { postId: row.id }
          const result = await db.contentTranslation.findFirstOrThrow({ where: { ...target, locale } })
          assert.equal(result.publishedAt, null)
          assert.match(result.document, /۱۲۳/)
          assert.equal(result.document.includes('/blog'), row.editorFormat === 'legacy')
          expected.add(result.id)
        }
        const source = await owner.findUniqueOrThrow({ where: { id: row.id } })
        assert.equal(source.content, row.content)
        assert.equal(source.contentDocument, row.contentDocument)
      }
      assert.equal(expected.size, 100)
      assert.equal(await db.contentTranslationPath.count({ where: { translationId: { in: [...expected] } } }), 0)
      assert.equal(modelCalls, beforeMatrix)
      console.log('Translation generation matrix: 25 locales, 100 unpublished page/article drafts, both source formats, original content and links retained')
    } finally {
      await db.setting.update({ where: { key }, data: { value: languageSetting.value } })
    }

    const unsupportedTable = await make('pages')
    await db.page.update({ where: { id: unsupportedTable.id }, data: { editorFormat: 'legacy',
      content: '<table><tbody><tr><td colspan="3">جدول ناقص</td></tr><tr><td>ردیف ناسازگار</td></tr></tbody></table>' } })
    assert.ok((await batchList(legacyQueue)).items.some(item => item.id === unsupportedTable.id))
    await pointAtPage(unsupportedTable.id)
    const beforeUnsupportedTable = freeCalls
    assert.equal(await background.runBackgroundTranslation(), 'skipped')
    assert.equal(freeCalls, beforeUnsupportedTable)
    assert.equal(await db.contentTranslation.count({ where: { pageId: unsupportedTable.id } }), 0)
    const another = await make('pages')
    await db.page.update({ where: { id: another.id }, data: {
      title: 'عنوان دیگر برای کنترل دسترسی', editorFormat: 'blocks-v1', contentDocument: JSON.stringify(document('پیش‌نویس باید متوقف شود')),
    } })
    await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ 'pages:es': another.id - 1 }) } })
    await db.setting.delete({ where: { key: 'lease.content.translation.background' } })
    const backgroundReply = modelReply
    modelReply = async (...args) => {
      await db.user.update({ where: { id: fullAdmin.id }, data: { role: 'CUSTOMER' } })
      return backgroundReply(...args)
    }
    assert.equal(await background.runBackgroundTranslation(), 'skipped')
    assert.equal(await db.contentTranslation.count({ where: { pageId: another.id, locale: 'es' } }), 0)
    assert.equal(await background.runBackgroundTranslation(), 'authorization-required')
    assert.equal((await toggle(studio, false)).status, 200)
    assert.equal(await background.runBackgroundTranslation(), 'disabled')
    console.log('Background translations: default off, full admin binding, free-only, single worker, draft-only write and revoked authority passed')

    const catalogAdmin = await db.user.create({ data: { role: 'ADMIN', email: value + 'catalog-owner@example.invalid', passwordHash: 'fixture' } })
    users.push(catalogAdmin.id)
    const catalogSession = await tokenOf(catalogAdmin)
    const toggleCatalog = (token, on) => extension.PATCH(request('/api/admin/extensions', 'PATCH', token, {
      id: 'publication-languages', settings: { languages: 'es', background_catalog_drafts: on },
    }))
    assert.equal((await toggleCatalog(studio, true)).status, 403)
    assert.equal((await toggleCatalog(catalogSession, true)).status, 200)
    assert.equal(await db.setting.count({ where: { key: 'content.translation.background.authority.v1' } }), 0)
    const registry = load('src/modules/content/server/registry.ts')
    const catalog = load('src/modules/content/server/translations/catalog.ts')
    const catalogHttp = load('src/modules/content/server/translations/catalog-http.ts')
    const types = (await registry.enabledItemTypes()).filter(catalog.catalogType)
    const previousType = types[(types.indexOf('title') + types.length - 1) % types.length]
    const film = async (suffix, summary = '') => {
      const item = await db.cinemaTitle.create({ data: { slug: value + '-' + suffix, title: 'فیلم نمونه', summary, status: 'PUBLISHED', publishedAt: new Date(Date.now() - 1000) } })
      films.push(item.id)
      return item
    }
    const pointAtFilm = async id => {
      await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ 'catalog:es:type': previousType, 'catalog:es:title': id - 1 }) } })
      await db.setting.deleteMany({ where: { key: 'lease.content.translation.background' } })
    }
    const publicFilm = await film('scheduled-catalog', '<p>داستان فیلم <a href="/cinema">سینما</a></p>')
    await pointAtFilm(publicFilm.id)
    const requestCatalog = (action, extra = {}) => catalogHttp.POST(request('/api/admin/content-translations/catalog', 'POST', catalogSession,
      { action, type: 'title', locale: 'es', ...extra }))
    const queueResponse = await requestCatalog('queue', { after: publicFilm.id - 1 })
    assert.equal(queueResponse.status, 200)
    assert.equal((await queueResponse.json()).item, null)
    const beforeCatalog = freeCalls
    const hash = catalog.catalogDigest(await registry.itemCard({ type: 'title', id: publicFilm.id }, true))
    assert.equal((await requestCatalog('automatic', { id: publicFilm.id, version: 0, hash })).status, 409)
    assert.equal(freeCalls, beforeCatalog)
    modelReply = (segments, system) => {
      if (segments) return { segments: segments.map(({ id }) => ({ id, text: id ? 'Cine' : 'La historia' })) }
      assert.match(system, /Persian to es/)
      return { title: 'Película traducida', summary: 'Una descripción de prueba' }
    }
    const catalogAttempts = await Promise.all([background.runBackgroundTranslation(), background.runBackgroundTranslation()])
    assert.deepEqual(catalogAttempts.sort(), ['busy', 'draft-created'])
    const savedCatalog = await db.catalogEdition.findUniqueOrThrow({ where: { type_itemId_locale: { type: 'title', itemId: publicFilm.id, locale: 'es' } } })
    assert.equal(savedCatalog.title, 'Película traducida')
    assert.equal(savedCatalog.publishedAt, null)
    assert.equal(savedCatalog.editedBy, catalogAdmin.id)
    assert.equal(savedCatalog.sourceHash, hash)
    assert.equal(savedCatalog.body, '<p>La historia <a href="/cinema">Cine</a></p>')
    assert.equal(await catalog.catalogDetail('title', publicFilm.id, 'es'), null)
    assert.equal(await db.auditLog.count({ where: { actorUserId: catalogAdmin.id, action: 'content.catalog.automatic', targetId: `es:title:${publicFilm.id}`, requestId: 'background' } }), 1)
    assert.equal(freeCalls, beforeCatalog + 2)

    const interruptedFilm = await film('interrupted-catalog', '<p>داستان فیلم</p>')
    await pointAtFilm(interruptedFilm.id)
    const leaseKey = 'lease.content.translation.background'
    const claimsKey = 'lease.content.translation.catalog.automatic.claims.v1'
    const slot = `es:title:${interruptedFilm.id}`
    const interruptedWorker = startTranslationWorker({ pauseAtProvider: true })
    try {
      await interruptedWorker.providerEntered
      const abandonedLease = await db.setting.findUniqueOrThrow({ where: { key: leaseKey } })
      const abandonedClaims = await db.setting.findUniqueOrThrow({ where: { key: claimsKey } })
      const claims = JSON.parse(abandonedClaims.value)
      assert.ok(Date.parse(abandonedLease.value) > Date.now())
      assert.ok(claims[slot]?.expires > Date.now())
      assert.equal((await interruptedWorker.terminate()).signal, 'SIGKILL')
      assert.equal(await db.catalogEdition.count({ where: { type: 'title', itemId: interruptedFilm.id, locale: 'es' } }), 0)
      assert.equal((await db.setting.findUniqueOrThrow({ where: { key: claimsKey } })).value, abandonedClaims.value)

      const busyWorker = startTranslationWorker()
      try { assert.equal(await busyWorker.result, 'busy') }
      finally { await busyWorker.close() }

      const laterFilm = await film('after-interrupted-catalog')
      const expiredAt = Date.now() - 5000
      await db.$transaction([
        db.setting.update({ where: { key: leaseKey }, data: { value: new Date(expiredAt).toISOString() } }),
        db.setting.update({ where: { key: claimsKey }, data: { value: JSON.stringify({
          ...claims, [slot]: { ...claims[slot], expires: expiredAt },
        }) } }),
      ])
      const recoveredWorker = startTranslationWorker()
      try { assert.equal(await recoveredWorker.result, 'draft-created') }
      finally { await recoveredWorker.close() }

      const recovered = await db.catalogEdition.findMany({ where: { type: 'title', itemId: interruptedFilm.id, locale: 'es' } })
      assert.equal(recovered.length, 1, 'a new process must retry the interrupted item before moving the catalog cursor')
      assert.equal(recovered[0].editedBy, catalogAdmin.id)
      assert.equal(recovered[0].publishedAt, null)
      assert.equal(await db.auditLog.count({ where: {
        actorUserId: catalogAdmin.id, action: 'content.catalog.automatic', targetId: slot, requestId: 'background',
      } }), 1)
      assert.equal(await db.catalogEdition.count({ where: { type: 'title', locale: 'es', itemId: laterFilm.id } }), 0)
      const resumedCursor = JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: last } })).value)
      assert.equal(resumedCursor['catalog:es:title'], interruptedFilm.id)
      console.log('Catalog restart recovery: hard-killed worker, blocked active lease, retried expired item ahead of a newer item and wrote one owned draft and audit')
    } finally { await interruptedWorker.close() }

    const expiredFilm = await film('expired-running-catalog', '<p>داستان فیلم</p>')
    await pointAtFilm(expiredFilm.id)
    const normalCatalogReply = modelReply
    modelReply = async (...args) => {
      await db.setting.update({ where: { key: leaseKey }, data: { value: new Date(Date.now() - 5000).toISOString() } })
      const claims = JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: claimsKey } })).value)
      assert.ok(claims[`es:title:${expiredFilm.id}`].expires > Date.now(), 'the per-item claim is still current')
      return normalCatalogReply(...args)
    }
    try { assert.equal(await background.runBackgroundTranslation(), 'skipped') }
    finally { modelReply = normalCatalogReply }
    assert.equal(await db.catalogEdition.count({ where: { type: 'title', locale: 'es', itemId: expiredFilm.id } }), 0)
    assert.equal(await db.auditLog.count({ where: { action: 'content.catalog.automatic', targetId: `es:title:${expiredFilm.id}` } }), 0)
    const expiredCursor = JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: last } })).value)
    assert.equal(expiredCursor['catalog:es:title'], expiredFilm.id - 1)

    const overlappingFilm = await film('browser-catalog')
    assert.equal((await toggleCatalog(studio, false)).status, 200)
    const overlappingHash = catalog.catalogDigest(await registry.itemCard({ type: 'title', id: overlappingFilm.id }))
    const catalogReply = modelReply
    let entered
    let resume
    const inProvider = new Promise(resolve => { entered = resolve })
    const continueProvider = new Promise(resolve => { resume = resolve })
    modelReply = async (...args) => {
      entered()
      await continueProvider
      return catalogReply(...args)
    }
    const beforeOverlap = freeCalls
    const browserAttempt = requestCatalog('automatic', { id: overlappingFilm.id, version: 0, hash: overlappingHash })
    try {
      await Promise.race([inProvider, browserAttempt.then(response => { throw new Error('Browser did not reach provider: ' + response.status) })])
      assert.equal((await toggleCatalog(catalogSession, true)).status, 200)
      await pointAtFilm(overlappingFilm.id)
      assert.equal(await background.runBackgroundTranslation(), 'skipped')
      assert.equal(freeCalls, beforeOverlap + 1)
    } finally { resume() }
    assert.equal((await browserAttempt).status, 409)
    assert.equal(await db.catalogEdition.count({ where: { type: 'title', itemId: overlappingFilm.id } }), 0)
    modelReply = catalogReply

    const alteredFilm = await film('altered-catalog')
    await pointAtFilm(alteredFilm.id)
    const reply = modelReply
    modelReply = async (...args) => {
      await db.cinemaTitle.update({ where: { id: alteredFilm.id }, data: { access: 'MEMBERS' } })
      return reply(...args)
    }
    assert.equal(await background.runBackgroundTranslation(), 'skipped')
    assert.equal(await db.catalogEdition.count({ where: { type: 'title', itemId: alteredFilm.id } }), 0)
    const revokedFilm = await film('revoked-catalog')
    await pointAtFilm(revokedFilm.id)
    modelReply = async (...args) => {
      assert.equal((await toggleCatalog(studio, false)).status, 200)
      return reply(...args)
    }
    assert.equal(await background.runBackgroundTranslation(), 'skipped')
    assert.equal(await db.catalogEdition.count({ where: { type: 'title', itemId: revokedFilm.id } }), 0)
    assert.equal(await background.runBackgroundTranslation(), 'disabled')
    assert.equal(modelCalls, counts.paid)
    console.log('Catalog background queue: separate opt-in, browser exclusivity, atomic draft and audit, free generation, source and grant rechecks passed')

    const toggleForms = (token, on) => extension.PATCH(request('/api/admin/extensions', 'PATCH', token, {
      id: 'publication-languages', settings: { languages: 'es', background_form_drafts: on },
    }))
    const makeForm = async (suffix, published = true, requireLogin = false) => {
      const form = await db.siteForm.create({ data: {
        slug: value + suffix, title: 'فرم نمونه', published, settings: JSON.stringify({ requireLogin }),
        fields: JSON.stringify([{ id: 'name', type: 'text', label: 'نام' }]),
      } })
      forms.push(form.id)
      return form.id
    }
    const privateForm = await makeForm('private-form', true, true)
    const unpublishedForm = await makeForm('unpublished-form', false)
    const oldForm = await makeForm('existing-form')
    assert.equal((await toggleForms(studio, true)).status, 403)
    assert.equal((await toggleForms(catalogSession, true)).status, 200)
    await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ 'forms:es': privateForm - 1 }) } })
    const clearLease = () => db.setting.deleteMany({ where: { key: 'lease.content.translation.background' } })
    const translationRow = id => db.setting.findUnique({ where: { key: `forms.translation.${id}.es` } })
    const formTerms = 'فرم = Formulario'
    await updateJsonSetting('content.translation.terms.v1.es', async value => { value.terms = formTerms })
    const translateForm = (segments, system, terms) => {
      assert.match(system, /Apply the provided glossary pairs/)
      assert.equal(terms, formTerms)
      return { segments: segments.map(({ id, text }) => ({ id,
        text: ['Texto traducido', ...(text.match(/⟦\d+⟧/g) || [])].join(' '),
      })) }
    }
    const beforeForms = freeCalls
    modelReply = translateForm
    await clearLease()
    assert.equal(await background.runBackgroundTranslation(), 'draft-created')
    const oldDraft = JSON.parse((await translationRow(oldForm)).value)
    assert.equal(oldDraft.draft.values.title, 'Texto traducido')
    assert.equal(oldDraft.live, null)
    assert.equal(await translationRow(privateForm), null)
    assert.equal(await translationRow(unpublishedForm), null)
    const newForm = await makeForm('new-form')
    await clearLease()
    assert.equal(await background.runBackgroundTranslation(), 'draft-created')
    assert.equal(JSON.parse((await translationRow(newForm)).value).live, null)
    assert.equal(await db.auditLog.count({ where: {
      actorUserId: catalogAdmin.id, action: 'forms.translation.background', targetId: { in: [oldForm, newForm].map(String) }, requestId: 'background',
    } }), 2)
    const interruptedForm = await makeForm('interrupted-form')
    const laterForm = await makeForm('after-interrupted-form')
    await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ 'forms:es': interruptedForm - 1 }) } })
    await clearLease()
    await workerUntilInterrupted()
    assert.equal(await translationRow(interruptedForm), null)
    await resumedTranslation('busy')
    const formClaimsKey = 'lease.content.translation.form.automatic.claims.v1'
    const formSlot = interruptedForm + ':es'
    const formClaims = JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: formClaimsKey } })).value)
    assert.ok(formClaims[formSlot]?.expires > Date.now())
    await db.$transaction([
      expireBackgroundLease(),
      db.setting.update({ where: { key: formClaimsKey }, data: { value: JSON.stringify({
        ...formClaims, [formSlot]: { ...formClaims[formSlot], expires: Date.now() - 5000 },
      }) } }),
    ])
    await resumedTranslation('draft-created')
    const recoveredForm = JSON.parse((await translationRow(interruptedForm)).value)
    assert.equal(recoveredForm.live, null)
    assert.equal(recoveredForm.version, 1)
    assert.equal(await translationRow(laterForm), null)
    assert.equal(await db.auditLog.count({ where: {
      actorUserId: catalogAdmin.id, action: 'forms.translation.background', targetId: String(interruptedForm), requestId: 'background',
    } }), 1)
    await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ 'forms:es': laterForm }) } })
    const cancelledForm = await makeForm('cancelled-form')
    modelReply = async (...args) => {
      assert.equal((await toggleForms(studio, false)).status, 200)
      return translateForm(...args)
    }
    await clearLease()
    assert.equal(await background.runBackgroundTranslation(), 'skipped')
    assert.equal(await translationRow(cancelledForm), null)
    assert.equal(await background.runBackgroundTranslation(), 'disabled')
    assert.equal(freeCalls, beforeForms + 3)
    assert.equal(modelCalls, counts.paid)
    console.log('Form background queue: opt-in bound to full admin, existing and new public forms drafted with no browser, private and unpublished forms skipped, revoked opt-in prevents persistence.')

    const formMatrix = await makeForm('matrix-form')
    const formOriginal = await db.siteForm.findUniqueOrThrow({ where: { id: formMatrix } })
    assert.equal((await toggleForms(catalogSession, true)).status, 200)
    const formEditionSetting = await db.setting.findUniqueOrThrow({ where: { key } })
    const matrixSetting = JSON.parse(formEditionSetting.value)
    const formKeys = translatedLocales.map(locale => `forms.translation.${formMatrix}.${locale}`)
    try {
      await db.setting.update({ where: { key }, data: { value: JSON.stringify({ ...matrixSetting, settings: { ...matrixSetting.settings, languages } }) } })
      modelReply = segments => ({ segments: segments.map(({ id, text }) => ({
        id, text: ['Borrador', ...(text.match(/⟦\d+⟧/g) || [])].join(' '),
      })) })
      for (const [index, locale] of translatedLocales.entries()) {
        const lane = 'forms:' + locale
        const previous = 'forms:' + translatedLocales.at(index - 1)
        await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ last: previous, [lane]: formMatrix - 1 }) } })
        await clearLease()
        assert.equal(await background.runBackgroundTranslation(), 'draft-created', locale)
        const draft = JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: formKeys[index] } })).value)
        assert.equal(draft.draft.values.title, 'Borrador')
        assert.equal(draft.live, null)
      }
      assert.deepEqual(await db.siteForm.findUniqueOrThrow({ where: { id: formMatrix } }), formOriginal)
      assert.equal(await db.setting.count({ where: { key: { in: formKeys } } }), translatedLocales.length)
      assert.equal(await db.auditLog.count({ where: {
        actorUserId: catalogAdmin.id, action: 'forms.translation.background', targetId: String(formMatrix), requestId: 'background',
      } }), translatedLocales.length)
      console.log('Form generation matrix: 25 unpublished drafts, original form and audit ownership preserved')
    } finally {
      await db.setting.deleteMany({ where: { key: { in: formKeys } } })
      await db.setting.update({ where: { key }, data: { value: formEditionSetting.value } })
    }

    const { createSearchFamilies, clearSearchFamilies } = require('./search-family-fixture.cjs')
    const { prepareBackgroundCatalogDraft } = load('src/modules/content/server/translations/catalog-background.ts')
    const extensionKeys = ['extension.businesses.state.v1', 'extension.hosting.state.v1', 'extension.repository.state.v1', 'repository.vendor.v1']
    const previousSettings = await db.setting.findMany({ where: { key: { in: extensionKeys } } })
    const namespace = 'translation' + crypto.randomBytes(9).toString('hex')
    const fixture = await createSearchFamilies(db, namespace, catalogAdmin.id)
    const refs = fixture.refs.filter(({ type }) => catalog.catalogType(type))
    try {
      const enabled = '{"enabled":true,"settings":{}}'
      for (const key of extensionKeys) {
        await db.setting.upsert({ where: { key }, create: { key, value: enabled }, update: { value: enabled } })
      }
      assert.equal((await toggleCatalog(catalogSession, true)).status, 200)
      const current = JSON.parse((await db.setting.findUniqueOrThrow({ where: { key } })).value)
      await db.setting.update({ where: { key }, data: { value: JSON.stringify({ ...current, settings: { ...current.settings, languages } }) } })
      modelReply = (segments, system) => segments
        ? { segments: segments.map(({ id, text }) => ({ id, text })) }
        : { title: 'Catalog fixture ' + system.match(/Persian to ([a-z-]+)[.]/)?.[1], summary: 'Synthetic catalogue draft' }
      assert.deepEqual(refs.map(row => row.type).sort(), (await registry.enabledItemTypes()).filter(catalog.catalogType).sort())
      assert.equal(refs.length, 14)
      for (const { type, id } of refs) {
        const card = await registry.itemCard({ type, id }, true)
        assert.equal(card?.access, 'PUBLIC', type)
        const source = catalog.catalogDigest(card)
        for (const locale of translatedLocales) {
          assert.equal(await prepareBackgroundCatalogDraft({ type, id, locale }, catalogAdmin.id, source), true, `${type} ${locale}`)
        }
        const rows = await db.catalogEdition.findMany({ where: { type, itemId: id } })
        assert.equal(rows.length, translatedLocales.length)
        for (const row of rows) {
          assert.equal(row.editedBy, catalogAdmin.id)
          assert.equal(row.publishedAt, null)
          assert.equal(row.sourceHash, source)
          assert.equal(row.title, 'Catalog fixture ' + row.locale)
        }
        assert.equal(catalog.catalogDigest(await registry.itemCard({ type, id }, true)), source)
      }
      console.log(`Catalog generation matrix: ${refs.length * translatedLocales.length} unpublished drafts across ${refs.length} kinds and 25 locales`)
    } finally {
      await db.setting.deleteMany({ where: { key: { in: extensionKeys } } })
      if (previousSettings.length) await db.setting.createMany({ data: previousSettings })
      await db.auditLog.deleteMany({ where: {
        actorUserId: catalogAdmin.id, action: 'content.catalog.automatic', targetId: {
          in: refs.flatMap(({ type, id }) => translatedLocales.map(locale => `${locale}:${type}:${id}`)),
        },
      } })
      await clearSearchFamilies(db, fixture)
    }
    const setAutoPublish = (token, on) => extension.PATCH(request('/api/admin/extensions', 'PATCH', token, {
      id: 'publication-languages', settings: { languages: 'es', background_publish: on },
    }))
    assert.equal((await setAutoPublish(studio, true)).status, 403)
    assert.equal((await setAutoPublish(catalogSession, true)).status, 200)
    assert.deepEqual(await editions.automaticDraftLocales(), [])
    freeReady = false
    const startCalls = modelCalls
    let firstPageSlug
    for (const kind of ['pages', 'posts', 'pages']) {
      const original = await make(kind)
      const itemKey = kind === 'pages' ? 'pageId' : 'postId'
      const previousLane = kind === 'pages' ? 'forms:es' : 'pages:es'
      const select = async () => {
        await db.setting.upsert({ where: { key: last }, create: { key: last, value: '{}' },
          update: { value: JSON.stringify({ last: previousLane, [kind + ':es']: original.id - 1 }) } })
        await db.setting.deleteMany({ where: { key: backgroundLeaseKey } })
      }
      modelReply = segments => ({ segments: segments.map(({ id, text }) => ({
        id, text: 'Publicación ' + kind + ' ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
      })) })
      await select()
      assert.equal(await background.runBackgroundTranslation(), 'published')
      const copy = await db.contentTranslation.findFirstOrThrow({ where: { [itemKey]: original.id, locale: 'es' } })
      assert.ok(copy.publishedAt)
      assert.equal(copy.liveDocument, copy.document)
      if (kind === 'pages') {
        if (firstPageSlug) assert.equal(copy.liveSlug, firstPageSlug + '-' + original.id)
        else firstPageSlug = copy.liveSlug
      }
      assert.equal(await db.contentTranslationPath.count({ where: { translationId: copy.id } }), 1)
      const once = modelCalls
      for (let visitor = 0; visitor < 3; visitor++) {
        assert.equal((await published.readLocalizedPublication(kind, 'es', copy.liveSlug)).title, copy.title)
      }
      assert.equal(modelCalls, once)
      const model = kind === 'pages' ? db.page : db.post
      await model.update({ where: { id: original.id }, data: { status: 'DRAFT' } })
      assert.equal(await published.readLocalizedPublication(kind, 'es', copy.liveSlug), null)
    }
    assert.equal(modelCalls, startCalls + 3)
    const siteKey = 'site.config.v1'
    const originalSite = await db.setting.findUnique({ where: { key: siteKey } })
    const fixtureSite = structuredClone(load('src/modules/site/config/defaults.ts').defaultSite)
    fixtureSite.navigation = [
      { href: '/', label: { fa: 'خانه', en: 'Home' } },
      { href: '/admin', label: { fa: 'متن محرمانه', en: 'Admin' } },
    ]
    fixtureSite.tagline = { fa: 'پیشنهاد ۱۲۳', en: 'Existing English' }
    const siteValue = JSON.stringify(fixtureSite)
    try {
      await db.setting.upsert({ where: { key: siteKey }, create: { key: siteKey, value: siteValue }, update: { value: siteValue } })
      const readSite = async () => JSON.parse((await db.setting.findUniqueOrThrow({ where: { key: siteKey } })).value)
      const nextScope = async lastLane => {
        await db.setting.update({ where: { key: last }, data: { value: JSON.stringify({ last: lastLane }) } })
        await db.setting.deleteMany({ where: { key: backgroundLeaseKey } })
        assert.equal(await background.runBackgroundTranslation(), 'published')
      }
      modelReply = segments => {
        assert.deepEqual(segments.map(segment => segment.text), ['خانه'])
        return { translations: ['Inicio'] }
      }
      await nextScope('posts:es')
      const menu = (await readSite()).navigation
      assert.equal(menu[0].label.es, 'Inicio')
      assert.equal(menu[1].label.es, undefined)
      modelReply = segments => ({ segments: segments.map(({ id, text }) => ({
        id, text: 'Texto ' + (text.match(/⟦\d+⟧/g) || []).join(' '),
      })) })
      await nextScope('menus:es')
      const copy = await readSite()
      assert.equal(copy.tagline.es, 'Texto ۱۲۳')
      assert.equal(copy.tagline.en, 'Existing English')
      assert.deepEqual(copy.navigation, menu)
      assert.equal(modelCalls, startCalls + 5)
      assert.equal(await load('src/modules/site/server/public-copy-translation.ts').publishNextSiteCopy('es', catalogAdmin.id, async () => true), 'idle')
      assert.equal(modelCalls, startCalls + 5)
      console.log('Stored site translations: public menu, hidden Admin link, footer and repeat scan passed')
    } finally {
      if (originalSite) await db.setting.update({ where: { key: siteKey }, data: { value: originalSite.value } })
      else await db.setting.deleteMany({ where: { key: siteKey } })
      await db.contentRevision.deleteMany({ where: { entityType: 'settings-site', actorId: catalogAdmin.id } })
      await db.auditLog.deleteMany({ where: { actorUserId: catalogAdmin.id, targetId: siteKey } })
    }
    assert.equal((await setAutoPublish(catalogSession, false)).status, 200)
    console.log('Stored background publication: three sources, three calls, nine visitor reads, duplicate titles and source withdrawal passed')
    console.log('content translations: AI draft, formatting, language paths, version claims, public projections, revisions and developer downloads passed')
  } finally {
    await db.setting.deleteMany({ where: { key: { in: backgroundKeys } } })
    if (previousBackground.length) await db.setting.createMany({ data: previousBackground })
    if (previous) await db.setting.update({ where: { key }, data: { value: previous.value } })
    else await db.setting.deleteMany({ where: { key } })
    const translations = await db.contentTranslation.findMany({ where: { OR: [{ pageId: { in: pages } }, { postId: { in: posts } }] }, select: { id: true } })
    const ids = translations.map(row => row.id)
    await db.contentRevision.deleteMany({ where: { entityType: 'content-translations', entityId: { in: ids } } })
    await db.auditLog.deleteMany({ where: { targetType: 'content-translations', targetId: { in: ids.map(String) } } })
    await db.auditLog.deleteMany({ where: { actorUserId: { in: users }, action: 'extensions.configure', targetId: 'publication-languages' } })
    await db.auditLog.deleteMany({ where: { actorUserId: { in: users }, action: 'content.catalog.automatic', targetId: { in: films.map(id => `es:title:${id}`) } } })
    await db.catalogEdition.deleteMany({ where: { type: 'title', itemId: { in: films } } })
    await db.setting.deleteMany({ where: { key: { in: forms.map(id => `forms.translation.${id}.es`) } } })
    await db.auditLog.deleteMany({ where: { targetType: 'form', targetId: { in: forms.map(String) } } })
    await db.siteForm.deleteMany({ where: { id: { in: forms } } })
    await db.cinemaTitle.deleteMany({ where: { id: { in: films } } })
    await db.page.deleteMany({ where: { id: { in: pages } } })
    await db.post.deleteMany({ where: { id: { in: posts } } })
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.role.deleteMany({ where: { id: { in: roleIds } } })
    if (oldSecret === undefined) delete process.env.NEXTAUTH_SECRET
    else process.env.NEXTAUTH_SECRET = oldSecret
    if (oldUrl === undefined) delete process.env.NEXTAUTH_URL
    else process.env.NEXTAUTH_URL = oldUrl
    await db.$disconnect()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
