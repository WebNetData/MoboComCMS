const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const { encode } = require('next-auth/jwt')

const host = 'http://site.invalid'
const secret = crypto.randomBytes(32).toString('hex')
const oldSecret = process.env.NEXTAUTH_SECRET
const oldUrl = process.env.NEXTAUTH_URL
process.env.NEXTAUTH_SECRET = secret
process.env.NEXTAUTH_URL = host

const db = new PrismaClient()
let modelCalls = 0, modelReply, freeCalls = 0, freeReady = false
const mocks = {
  '@/platform/database/prisma': { db },
  '@/modules/performance/server/pagecache': { purgeAll: async () => {} },
  react: { ...require('react'), cache: fn => fn },
  '@/modules/ai/server/generation': {
    AiError: class extends Error {},
    freeGenerationReady: async () => freeReady,
    async generateWithoutPaidFallback(prompt, purpose) {
      freeCalls++
      assert.equal(purpose, 'translation')
      if (!freeReady) throw new mocks['@/modules/ai/server/generation'].AiError('economy unavailable')
      return { text: JSON.stringify(await modelReply(JSON.parse(prompt.user).segments, prompt.system)) }
    },
    async generate(prompt, config, purpose) {
      modelCalls++
      assert.equal(purpose, 'translation')
      assert.equal(config, undefined)
      const { segments } = JSON.parse(prompt.user)
      return { text: JSON.stringify(await modelReply(segments, prompt.system)) }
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
  const roleIds = [], users = [], pages = [], posts = []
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
    await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: spanish.updatedAt, sourceVersion: spanish.sourceVersion }, 200, 'es')
    const liveSeo = await batchList(seoList)
    const coverageReport = await batchList(coverageList)
    assert.equal(coverageReport.counts.find(row => row.code === 'es').live, 1)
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
    await send('pages', second, author, 'POST', input, 403, 'fr')
    await send('pages', second, manager, 'POST', { ...input, sourceVersion: 'stale' }, 409, 'fr')
    assert.equal(modelCalls, 0)
    modelReply = () => ({ segments: [] })
    await send('pages', second, manager, 'POST', input, 502, 'fr')
    modelReply = (segments, system) => {
      assert.match(system, /French \(fr\)/)
      assert.equal(JSON.stringify(segments).includes('echo'), false)
      assert.equal(JSON.stringify(segments).includes('محتوای اختصاصی آزمون'), false)
      assert.ok(segments.find(segment => segment.text.includes('⟦0⟧')))
      return { segments: segments.map(({ id, text, context }) => ({
        id, text: context === 'article title' ? 'Guide français' : text.includes('⟦0⟧') ? 'Produit ⟦0⟧' : 'Voir le produit',
      })) }
    }
    let french = await send('pages', second, manager, 'POST', input, 200, 'fr')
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
    assert.equal((await published.readLocalizedPublication('pages', 'fr', french.slug)).title, 'Guide français')

    const validReply = modelReply
    modelReply = async (...args) => {
      const { segments } = await validReply(...args)
      segments[0].text = 'Guide révisé'
      return { segments }
    }
    const regenerated = await send('pages', second, manager, 'POST', { ...input, updatedAt: french.updatedAt }, 200, 'fr')
    assert.equal(regenerated.title, 'Guide révisé')
    assert.equal(regenerated.slug, french.slug)
    assert.equal((await published.readLocalizedPublication('pages', 'fr', french.slug)).title, 'Guide français')
    modelReply = async (...args) => {
      await db.page.update({ where: { id: second.id }, data: { title: 'Concurrent source edit' } })
      return validReply(...args)
    }
    await send('pages', second, manager, 'POST', { ...input, updatedAt: regenerated.updatedAt }, 409, 'fr')
    assert.equal((await db.contentTranslation.findUniqueOrThrow({ where: { id: french.id } })).updatedAt.toISOString(), regenerated.updatedAt)
    await send('pages', page, manager, 'PUT', { updatedAt: stale.updatedAt, document: document('Stale edit') }, 409)
    const writes = await Promise.all([0, 1].map(() => http.PUT(request('/api/admin/content-translations', 'PUT', manager, {
      updatedAt: version.updatedAt, document: document('Unpublished edit'),
    }), context('pages', page.id))))
    assert.deepEqual(writes.map(item => item.status).sort(), [200, 409])
    const draftAfter = await writes.find(item => item.ok).json()
    assert.match((await published.readLocalizedPublication('pages', 'en', value)).document, /First English edition/)
    assert.doesNotMatch((await published.readLocalizedPublication('pages', 'en', value)).document, /Unpublished edit/)
    let competing = await send('pages', second, manager, 'PATCH', draft, 201)
    competing = await send('pages', second, manager, 'PUT', { updatedAt: competing.updatedAt, document: document('Other page') }, 200)
    await send('pages', second, manager, 'PATCH', { action: 'publish', updatedAt: competing.updatedAt, sourceVersion: competing.sourceVersion }, 409)
    assert.equal((await published.listLocalizedPublications('en', 'pages')).length, 1)

    version = await send('pages', page, manager, 'PATCH', { action: 'details', updatedAt: draftAfter.updatedAt, title: 'Buying guide', summary: 'Learn how to buy.', slug: value + '-new' }, 200)
    await db.page.update({ where: { id: page.id }, data: { title: 'Edited source' } })
    await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: version.updatedAt, sourceVersion: version.sourceVersion }, 409)
    const latest = (await send('pages', page, manager, 'GET', undefined, 200)).translation
    assert.equal(latest.sourceChanged, true)
    failPublicationAudit = true
    try {
      await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: latest.updatedAt, sourceVersion: latest.sourceVersion }, 500)
    } finally { failPublicationAudit = false }
    assert.equal(await published.readLocalizedPublication('pages', 'en', value + '-new'), null)
    assert.equal((await published.readLocalizedPublication('pages', 'en', value)).redirect, false)
    assert.equal(await db.contentRevision.count({ where: { entityType: 'content-translations', entityId: version.id, snapshot: { contains: value + '-new' } } }), 1)
    version = await send('pages', page, manager, 'PATCH', { action: 'publish', updatedAt: latest.updatedAt, sourceVersion: latest.sourceVersion }, 200)
    assert.equal((await published.readLocalizedPublication('pages', 'en', value)).redirect, true)
    assert.match((await published.readLocalizedPublication('pages', 'en', value + '-new')).document, /Unpublished edit/)
    await db.page.update({ where: { id: page.id }, data: { status: 'DRAFT' } })
    assert.equal(await published.readLocalizedPublication('pages', 'en', value), null)
    assert.deepEqual(await published.translationLinks('pages', page.id), {})
    const retired = new Set([live.defaultPath, live.path, live.path + '-new'])
    assert.ok(!(await sitemap()).some(item => retired.has(new URL(item.url).pathname)))
    const discovery = await llmsTxt()
    for (const path of retired) assert.ok(!discovery.includes(path + ')'))
    await send('pages', page, manager, 'PATCH', { action: 'withdraw', updatedAt: version.updatedAt }, 200)
    assert.ok(await db.contentRevision.count({ where: { entityType: 'content-translations', entityId: version.id } }) >= 6)
    assert.ok(await db.auditLog.count({ where: { targetType: 'content-translations', targetId: String(version.id), action: 'content.translation.publish' } }) === 2)

    let postVersion = await send('posts', article, journal, 'PATCH', draft, 201)
    assert.equal((await published.englishStoryCards([article.id])).size, 0)
    postVersion = await send('posts', article, journal, 'PUT', { updatedAt: postVersion.updatedAt, document: document('English article') }, 200)
    await send('posts', article, journal, 'PATCH', { action: 'publish', updatedAt: postVersion.updatedAt, sourceVersion: postVersion.sourceVersion }, 200)
    assert.match((await published.readLocalizedPublication('posts', 'en', value)).document, /English article/)
    assert.deepEqual((await published.englishStoryCards([article.id])).get(article.id),
      { title: draft.title, summary: draft.summary, path: '/en/blog/' + value })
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
    console.log('content translations: AI draft, formatting, language paths, version claims, public projections, revisions and developer downloads passed')
  } finally {
    if (previous) await db.setting.update({ where: { key }, data: { value: previous.value } })
    else await db.setting.deleteMany({ where: { key } })
    const translations = await db.contentTranslation.findMany({ where: { OR: [{ pageId: { in: pages } }, { postId: { in: posts } }] }, select: { id: true } })
    const ids = translations.map(row => row.id)
    await db.contentRevision.deleteMany({ where: { entityType: 'content-translations', entityId: { in: ids } } })
    await db.auditLog.deleteMany({ where: { targetType: 'content-translations', targetId: { in: ids.map(String) } } })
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
