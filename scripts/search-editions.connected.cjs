const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const { renderToStaticMarkup } = require('react-dom/server')
const { createElement } = require('react')
const sourceLoader = require('./connected-source-loader.cjs')
const { createSearchFamilies, clearSearchFamilies } = require('./search-family-fixture.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test|check/i)
const db = new PrismaClient()
const stamp = 'editionsearch' + Date.now()
const pages = []
const posts = []
const staleCatalogIds = Array.from({ length: 85 }, (_, index) => 900_000_000 + (Date.now() % 100_000_000) + index)
let movie
let editor
const off = new Set()
const closed = new Set()
const languageSetting = { key: 'extension.publication-languages.state.v1' }
const initialLocales = ['es', 'ar']
const searchEvents = []
const searchStyles = Object.fromEntries(Array.from(
  fs.readFileSync('src/components/search/SearchPage.module.css', 'utf8').matchAll(/\.([a-z][A-Za-z]*)\b/g),
  ([, name]) => [name, name],
))
const load = sourceLoader({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/extensions/server/modules': {
    isModuleEnabled: async id => !off.has(id),
    getModuleStates: async () => Object.fromEntries([...off].map(id => [id, false])),
    moduleGuard: async id => off.has(id) ? new Response(null, { status: 404 }) : null,
    requireModule: async id => assert.ok(!off.has(id)),
  },
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => closed },
  '@/modules/analytics/server/collect': { recordSearch: async (...args) => { searchEvents.push(args) } },
  '@/modules/membership/server/membership': { getViewer: async () => ({ userId: null }) },
  '@/components/AppLink': ({ children, prefetch, ...props }) => createElement('a', props, children),
  '@/components/media/MediaShell': ({ children }) => createElement('main', null, children),
  '@/components/content/builder/ThemeFrame': ({ children }) => children,
  '@/components/site/Icon': () => null,
  '@/components/site/ContentRequest': () => null,
  '@/components/engage/RatingMeter': { RatingMeter: () => null },
  '@/components/search/SearchHistory': () => null,
  '@/components/search/SearchQueryForm': () => null,
  '@/components/search/SearchPage.module.css': searchStyles,
  './SearchPage.module.css': searchStyles,
})
const { searchEditions, suggestEditionCorrection } = load('src/modules/search/server/editions.ts')
const { editionCandidates } = load('src/modules/search/server/edition-candidates.ts')
const { GET } = load('src/modules/search/server/http/routes.ts')
const { catalogDigest, catalogDetail, catalogType } = load('src/modules/content/server/translations/catalog.ts')
const { ITEM_TYPES, itemKey } = load('src/modules/content/domain/items.ts')
const { SEARCH_TYPES } = load('src/modules/search/domain/types.ts')
const { itemCard, itemCards } = load('src/modules/content/server/registry.ts')
const { reindexItem, searchSite } = load('src/modules/search/server/search.ts')
const { backfillPublicationSearchText } = load('src/modules/content/server/translations/search-text.ts')
const { backfillCatalogSearchText } = load('src/modules/content/server/translations/catalog-search-text.ts')
const { parseForm } = load('src/modules/forms/domain/forms.ts')
const { formTranslationPrefix } = load('src/modules/forms/domain/localization.ts')
const { formCopyHash } = load('src/modules/forms/server/localization.ts')
const { translatedLocales } = load('src/i18n/publication-languages.ts')
const { readLocalizedPublication } = load('src/modules/content/server/translations/public.ts')
const now = new Date(Date.now() - 1000)
const forms = []
const formSettingKeys = []

async function setActiveLocales(locales) {
  const value = JSON.stringify({ enabled: true, settings: { languages: locales.join(',') } })
  await db.setting.upsert({ where: languageSetting, create: { ...languageSetting, value }, update: { value } })
}

async function publish(kind, title, { suffix, locale = 'es', summary = '', published = true, path = true, blocks = [] } = {}) {
  const slug = stamp + '-' + suffix
  const owner = kind === 'pages' ? await db.page.create({ data: { slug, title: 'عنوان بومی', status: 'PUBLISHED' } })
    : await db.post.create({ data: { slug, title: 'عنوان بومی', content: '<p>متن مرجع</p>', status: 'PUBLISHED', publishedAt: now } })
  ;(kind === 'pages' ? pages : posts).push(owner.id)
  const liveSlug = slug + '-' + locale
  const row = await db.contentTranslation.create({
    data: {
      kind, locale, ...(kind === 'pages' ? { pageId: owner.id } : { postId: owner.id }),
      slug: liveSlug, title, summary, liveTitle: title, liveSummary: summary, liveSlug,
      ...(published ? { publishedAt: now, publicationUpdated: now, reviewedSource: 'fixture', liveDocument: JSON.stringify({ version: 1, blocks }) } : {}),
    },
  })
  if (path) await db.contentTranslationPath.create({ data: { kind, locale, slug: liveSlug, translationId: row.id } })
  return { owner, row, path: `/${locale}/${kind === 'pages' ? 'p' : 'blog'}/${liveSlug}` }
}

function localized(q, input = {}) {
  return searchEditions({ q, locale: 'es', log: false, ...input })
}

const prose = (id, ...parts) => ({
  id, type: 'content.richText', version: 2,
  props: { dir: 'auto', content: { type: 'doc', content: [{
    type: 'paragraph', content: parts.map(part => typeof part === 'string' ? { type: 'text', text: part } : part),
  }] } },
})

async function api(params) {
  const url = 'https://fixture.invalid/api/search?' + new URLSearchParams(params)
  const response = await GET(new NextRequest(url))
  return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() }
}

async function checkFormEditions() {
  const phrase = 'Constelación Vecinal ' + stamp
  const source = async (suffix, values = {}, opts = {}) => {
    const form = await db.siteForm.create({ data: {
      slug: stamp + '-' + suffix, title: 'درخواست محلی', description: 'توضیح زمینه', published: true,
      ...opts,
    } })
    forms.push(form.id)
    const key = formTranslationPrefix(form.id) + 'es'
    formSettingKeys.push(key)
    const live = { source: formCopyHash(parseForm(form)), values: { title: phrase, ...values } }
    return { form, key, live }
  }
  const save = ({ key, live }, extra = {}) => {
    const value = JSON.stringify({ version: 1, live, ...extra })
    return db.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
  }
  const ordinary = await source('public-form', { description: 'Orientación barrial', success: 'resultadooculto' })
  const draft = await source('draft-form')
  const restricted = await source('restricted-form', {}, { settings: '{"requireLogin":true}' })
  const paid = await source('paid-form', {}, { settings: '{"payment":{"enabled":true}}' })
  const broken = await source('broken-form')
  const unpublished = await source('unpublished-form', {}, { published: false })
  await Promise.all([
    save(ordinary, { draft: { ...ordinary.live, values: { title: 'borradorindividual' } } }),
    save(draft, { draft: draft.live, live: null }),
    save(restricted), save(paid), save(unpublished),
    db.setting.create({ data: { key: broken.key, value: '{' } }),
  ])
  const url = '/es/forms/' + ordinary.form.slug
  const localizedForm = (q, extra = {}) => localized(q, { type: 'form', ...extra })
  const titleResult = await localizedForm(phrase)
  assert.equal(titleResult.type, 'form')
  assert.deepEqual(titleResult.hits.map(hit => [hit.url, hit.rating, hit.access]), [[url, null, 'PUBLIC']])
  assert.deepEqual(titleResult.counts, { form: 1 })
  assert.equal((await localizedForm('orientación barrial')).hits[0].url, url)
  assert.equal((await localized(phrase)).counts.form, 1)
  assert.equal((await localizedForm(phrase, { facets: { access: 'members' } })).total, 0)
  assert.equal((await localizedForm(phrase, { facets: { rated: '4' } })).total, 0)
  assert.equal((await localizedForm(phrase, { locale: 'ar' })).total, 0)
  assert.equal((await localizedForm('resultadooculto')).total, 0)
  assert.equal((await localizedForm('borradorindividual')).total, 0)
  const misspelled = 'constelación veicnal ' + stamp
  assert.equal(await suggestEditionCorrection(misspelled, 'es', 'form'), 'constelación vecinal ' + stamp)
  const result = await api({ q: phrase, type: 'form', lang: 'es' })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.hits.map(hit => hit.url), [url])
  const suggestions = await api({ q: phrase, types: 'form', lang: 'es', suggest: '1' })
  assert.deepEqual(suggestions.body.results.map(hit => hit.url), [url])
  await db.siteForm.update({ where: { id: ordinary.form.id }, data: { description: 'تغییر متن منبع' } })
  assert.equal((await localizedForm(phrase)).total, 0)
  await db.siteForm.update({ where: { id: ordinary.form.id }, data: { description: ordinary.form.description } })
  assert.equal((await localizedForm(phrase)).total, 1)
  await save(ordinary, { live: { ...ordinary.live, publishedAt: new Date(Date.now() + 60_000).toISOString() } })
  assert.equal((await localizedForm(phrase)).total, 0)
  await save(ordinary)
  off.add('forms')
  try { assert.equal((await localizedForm(phrase)).total, 0) } finally { off.delete('forms') }
  closed.add('forms')
  try { assert.equal((await localizedForm(phrase)).total, 0) } finally { closed.delete('forms') }
  await save(ordinary, { live: null })
  assert.equal((await localizedForm(phrase)).total, 0)
}

async function checkFormLocaleMatrix() {
  const row = await db.siteForm.create({ data: {
    slug: stamp + '-locale-matrix', title: 'فرم ماتریس', description: 'متن اصلی', published: true,
  } })
  forms.push(row.id)
  const samples = [
    'Community', 'مكتبة', 'Kütüphane', 'Bücherei', 'Bibliothèque', 'Jardín', 'Biblioteca', 'Informação', 'Библиотека', 'Читальня',
    'Informatie', 'Biblioteksfrågor', 'Książka', 'पुस्तकालय', 'کتب خانہ', 'গ্রন্থাগার', '図書館', '도서관', '图书馆', '圖書館',
    'Kitabxana', 'Perpustakaan', 'ספרייה', 'کتێبخانە', 'کتابتون',
  ]
  assert.equal(samples.length, translatedLocales.length)
  const source = formCopyHash(parseForm(row))
  const byLanguage = translatedLocales.map((locale, index) => {
    const key = formTranslationPrefix(row.id) + locale
    formSettingKeys.push(key)
    const title = stamp + ' ' + samples[index]
    return { locale, key, title }
  })
  await db.setting.createMany({ data: byLanguage.map(({ key, title }) => ({
    key, value: JSON.stringify({ version: 1, draft: null, live: { source, publishedAt: now.toISOString(), values: { title } } }),
  })) })
  await setActiveLocales(translatedLocales)
  try {
    for (const { locale, title } of byLanguage) {
      const { hits, counts } = await localized(title, { type: 'form', locale })
      assert.deepEqual(hits.map(hit => [hit.title, hit.url]), [[title, `/${locale}/forms/${row.slug}`]], locale)
      assert.equal(counts.form, 1, locale)
    }
  } finally { await setActiveLocales(initialLocales) }
}

async function checkPublicFamilies(userId) {
  const fixture = await createSearchFamilies(db, stamp + 'families', userId)
  const refs = fixture.refs.filter(ref => ref.type)
  const allTypes = [...SEARCH_TYPES].sort()
  const native = (q, type) => searchSite({ q, type, log: false })
  const vendor = { key: 'repository.vendor.v1' }
  const previousVendor = await db.setting.findUnique({ where: vendor })
  try {
    assert.deepEqual(refs.map(ref => ref.type).sort(), allTypes, 'every registered Search type has a fixture')
    const value = JSON.stringify({ enabled: true, name: 'Search fixture' })
    await db.setting.upsert({ where: vendor, create: { ...vendor, value }, update: { value } })
    for (const { type, id } of refs) await reindexItem({ type, id })
    const result = await native(fixture.name)
    assert.deepEqual(result.hits.map(hit => hit.type).sort(), allTypes)
    for (const { type, id, expectedPath } of refs) {
      const { hits } = await native(fixture.name, type)
      assert.deepEqual(hits.map(hit => [hit.id, hit.url]), [[id, expectedPath]], type)
    }

    const { id: thread } = refs.find(ref => ref.type === 'thread')
    assert.equal((await native(fixture.forumText)).total, 1)
    await db.forumPost.updateMany({ where: { threadId: thread, postNumber: 1 }, data: { status: 'HIDDEN' } })
    assert.equal((await native(fixture.forumText, 'thread')).total, 0)
    assert.doesNotMatch((await native(fixture.name, 'thread')).hits[0].snippet, /بازبینیشده/)
    await db.forumPost.updateMany({ where: { threadId: thread, postNumber: 1 }, data: { status: 'VISIBLE' } })

    await setActiveLocales(translatedLocales)
    const catalog = refs.filter(ref => catalogType(ref.type))
    assert.deepEqual(catalog.map(ref => ref.type).sort(), ITEM_TYPES.filter(type => type !== 'post').sort())
    const cards = await itemCards(catalog, db, true)
    assert.equal(cards.size, catalog.length)
    await db.catalogEdition.createMany({ data: translatedLocales.flatMap(locale => catalog.map(ref => {
      const digest = catalogDigest(cards.get(itemKey(ref)))
      const title = fixture.name + ' ' + locale
      return { type: ref.type, itemId: ref.id, locale, editedBy: userId, title, summary: '', body: '', sourceHash: digest,
        liveHash: digest, liveTitle: title, publishedAt: now, publishedBy: userId }
    })) })
    const publications = await db.$transaction(async tx => {
      const entries = []
      for (const { type, id } of refs.filter(ref => ref.type === 'page' || ref.type === 'post')) {
        const kind = type === 'page' ? 'pages' : 'posts'
        const source = type === 'page' ? { pageId: id } : { postId: id }
        for (const locale of translatedLocales) {
          const slug = stamp + '-families-' + locale
          const title = fixture.name + ' ' + locale
          const row = await tx.contentTranslation.create({ data: {
            kind, locale, ...source, slug, title, liveTitle: title, liveSlug: slug, publishedAt: now,
            publicationUpdated: now, reviewedSource: 'fixture', liveDocument: JSON.stringify({ version: 1, blocks: [] }),
          } })
          await tx.contentTranslationPath.create({ data: { kind, locale, slug, translationId: row.id } })
          entries.push({ locale, type, id, kind, slug, path: `/${locale}/${type === 'page' ? 'p' : 'blog'}/${slug}` })
        }
      }
      return entries
    })
    for (const locale of translatedLocales) {
      const { hits, counts } = await localized(fixture.name, { locale })
      const editions = publications.filter(entry => entry.locale === locale)
      const expected = [...catalog.map(({ type, id }) => [type, id, `/${locale}/catalog/${type}/${id}`]),
        ...editions.map(({ type, id, path }) => [type, id, path])]
      assert.deepEqual(Object.keys(counts).sort(), expected.map(([type]) => type).sort(), locale)
      assert.deepEqual(hits.map(({ type, id, url }) => [type, id, url]).sort(), expected.sort(), locale)
      for (const { kind, slug, path } of editions) {
        assert.equal((await readLocalizedPublication(kind, locale, slug))?.path, path)
      }
    }
    for (const { type, id } of catalog) {
      const opened = await catalogDetail(type, id, 'en')
      assert.equal(opened?.path, `/en/catalog/${type}/${id}`)
      const found = await api({ q: fixture.name, lang: 'en', type })
      assert.deepEqual(found.body.hits.map(hit => hit.url), [opened.path])
    }
    closed.add('music')
    try {
      for (const type of ['album', 'track', 'artist']) {
        assert.equal((await localized(fixture.name, { type, locale: 'en' })).total, 0)
      }
    } finally { closed.delete('music') }
    await db.forumThread.update({ where: { id: thread }, data: { listed: false } })
    assert.equal((await native(fixture.name)).counts.thread, undefined)
    assert.equal((await localized(fixture.name, { type: 'thread', locale: 'en' })).total, 0)
  } finally {
    await setActiveLocales(initialLocales)
    await clearSearchFamilies(db, fixture)
    if (previousVendor) await db.setting.update({ where: vendor, data: { value: previousVendor.value } })
    else await db.setting.deleteMany({ where: vendor })
  }
}

async function main() {
  await setActiveLocales(initialLocales)
  const publicPage = await publish('pages', stamp + ' Jardín', { suffix: 'page', summary: 'Guía con flores' })
  const publicPost = await publish('posts', stamp + ' Guía', { suffix: 'post', summary: 'El Jardín es público' })
  await publish('pages', stamp + ' Jardín privado', { suffix: 'draft', published: false })
  await publish('pages', stamp + ' Jardín sin ruta', { suffix: 'without-path', path: false })
  const locked = await publish('posts', stamp + ' Jardín solo miembros', { suffix: 'private' })
  await db.post.update({ where: { id: locked.owner.id }, data: { access: 'MEMBERS' } })
  const arabic = await publish('pages', 'كِتاب ۱۲۳ ' + stamp, { suffix: 'arabic', locale: 'ar' })

  const correct = await publish('pages', 'Telemetria Espacial', { suffix: 'spelling' })
  await publish('pages', 'Telemetria Espacjal', { suffix: 'spelling-draft', published: false })
  await publish('pages', 'Telemetria Espacsal', { suffix: 'spelling-unregistered', path: false })
  await publish('pages', 'Telemetria Espacqal', { suffix: 'spelling-other', locale: 'ar' })
  const misspelled = 'teleemtria espacial'
  assert.equal((await localized(misspelled, { type: 'page' })).total, 0)
  assert.equal(await suggestEditionCorrection(misspelled, 'es', 'page'), 'telemetria espacial')
  assert.equal(await suggestEditionCorrection(misspelled, 'es', 'post'), null)
  assert.equal(await suggestEditionCorrection(misspelled, 'ar', 'page'), null)
  assert.equal((await localized('telemetria espacial', { type: 'page' })).hits[0].url, correct.path)
  const SearchPage = load('src/app/search/page.tsx').default
  const correctedMarkup = renderToStaticMarkup(await SearchPage({
    searchParams: Promise.resolve({ q: misspelled, lang: 'es', type: 'page' }),
  }))
  assert.match(correctedMarkup, /q=telemetria%20espacial&amp;lang=es&amp;type=page/)
  assert.deepEqual(searchEvents.splice(0), [[misspelled, 0, { query: misspelled, type: 'page', locale: 'es' }]])
  await publish('pages', 'Paralaje Brisa', { suffix: 'spelling-ambiguous-one' })
  await publish('pages', 'Paralaje Prisa', { suffix: 'spelling-ambiguous-two' })
  assert.equal(await suggestEditionCorrection('paralaje crisa', 'es', 'page'), null)
  await publish('posts', 'Termometria Austral', { suffix: 'spelling-maintenance' })
  assert.equal(await suggestEditionCorrection('termoemtria austral', 'es', 'post'), 'termometria austral')
  closed.add('journal')
  assert.equal(await suggestEditionCorrection('termoemtria austral', 'es', 'post'), null)
  closed.delete('journal')

  const longBody = await publish('pages', 'Documento completo', {
    suffix: 'full-text', summary: 'Descripción breve', blocks: [
      prose('filler', 'texto '.repeat(1100)),
      prose('visible', 'agujaedicion y ', { type: 'text', text: 'tele', marks: [{ type: 'bold' }] }, 'metría'),
      { id: 'restricted', type: 'content.restricted', version: 1, props: { audience: 'signed-in', minRank: 0, message: '' },
        children: [prose('hidden', 'tesororeservado')] },
    ],
  })
  await db.contentTranslation.update({
    where: { id: longBody.row.id },
    data: { document: JSON.stringify({ version: 1, blocks: [prose('unsaved', 'palabraborrador')] }) },
  })
  const savedVersion = await db.contentTranslation.findUniqueOrThrow({ where: { id: longBody.row.id } })
  assert.equal((await localized('agujaedicion')).hits[0].url, longBody.path, 'legacy live prose can match beyond 4,000 characters')
  assert.equal((await localized('tesororeservado')).total, 0)
  assert.equal((await localized('palabraborrador')).total, 0)
  await backfillPublicationSearchText()
  const indexed = await db.contentTranslation.findUniqueOrThrow({ where: { id: longBody.row.id } })
  assert.match(indexed.liveSearchText, /agujaedicion y telemetría/)
  assert.doesNotMatch(indexed.liveSearchText, /tesororeservado|palabraborrador/)
  assert.equal(indexed.updatedAt.getTime(), savedVersion.updatedAt.getTime(), 'index repair preserves the editor version')
  const bodyHit = await localized('telemetría')
  assert.equal(bodyHit.hits[0].url, longBody.path)
  assert.match(bodyHit.hits[0].snippet, /telemetría/)
  assert.equal((await api({ suggest: '1', q: 'telemetría', lang: 'es', types: 'page' })).body.results[0].url, longBody.path)
  assert.equal((await localized('telemetría', { locale: 'ar' })).total, 0)
  assert.equal((await localized('tesororeservado')).total, 0)
  assert.equal((await localized('telemetría', { log: true, type: 'product' })).total, 0)
  assert.deepEqual(searchEvents, [['telemetría', 0, { query: 'telemetría', type: 'product', locale: 'es' }]])
  await localized('telemetría', { log: true, suggestion: true, type: 'product' })
  await localized('telemetría', { log: true, type: 'product', facets: { rated: '4' } })
  await localized('telemetría', { log: true, type: 'product', page: 2 })
  off.add('store')
  await localized('telemetría', { log: true, type: 'product' })
  off.delete('store')
  closed.add('store')
  await localized('telemetría', { log: true, type: 'product' })
  closed.delete('store')
  assert.equal(searchEvents.length, 1)

  editor = await db.user.create({ data: { email: stamp + '@example.invalid', passwordHash: 'synthetic', role: 'ADMIN' } })
  const originalSummary = '<p>' + 'شرح فیلم '.repeat(48) + 'بخش آخر</p>'
  movie = await db.cinemaTitle.create({
    data: { slug: stamp + '-film', title: 'نسخهٔ اصلی', summary: originalSummary, status: 'PUBLISHED', publishedAt: now },
  })
  const ref = { type: 'title', id: movie.id }
  const source = await itemCard(ref, true)
  const digest = catalogDigest(source)
  await db.catalogEdition.create({ data: {
    type: ref.type, itemId: ref.id, locale: 'es', editedBy: editor.id, sourceHash: digest, liveHash: digest,
    title: 'Ficha', summary: 'Sinopsis', body: '', liveTitle: stamp + ' Película', liveSummary: 'Historia',
    liveBody: '<p>Una escena del Jardín</p><p>' + 'introducción '.repeat(500)
      + ' aguja<strong>catalogo</strong></p><a href="/internalsolourl">Ficha</a>',
    publishedAt: now, publishedBy: editor.id,
  } })
  const filmPath = `/es/catalog/title/${movie.id}`
  assert.equal(await suggestEditionCorrection(stamp + ' pelíclua', 'es', 'title'), stamp + ' película')
  const film = { type_itemId_locale: { type: ref.type, itemId: movie.id, locale: 'es' } }
  const result = await localized(stamp + ' JARDÍN')
  const window = {
    locale: 'es', tokens: [stamp], catalogTypes: ['title'], includePages: true, includePosts: true, limit: 40,
  }
  const published = await editionCandidates({ ...window, now, since: now })
  assert.ok(published.some(row => row.source === 'publication' && row.id === publicPage.row.id))
  assert.ok(published.some(row => row.source === 'catalog' && row.id === movie.id))
  assert.deepEqual(await editionCandidates({ ...window, now: new Date(+now - 1), since: null }), [])
  assert.equal((await localized('agujacatalogo')).hits[0].url, filmPath)
  assert.equal((await localized('internalsolourl')).total, 0)
  const beforeIndex = await db.catalogEdition.findUniqueOrThrow({ where: film })
  assert.equal(beforeIndex.liveSearchText, null)
  off.add('search')
  assert.equal(await backfillCatalogSearchText(), 0)
  off.delete('search')
  await backfillCatalogSearchText()
  const indexedFilm = await db.catalogEdition.findUniqueOrThrow({ where: film })
  assert.match(indexedFilm.liveSearchText, /agujacatalogo/)
  assert.equal(indexedFilm.version, beforeIndex.version)
  assert.deepEqual(indexedFilm.updatedAt, beforeIndex.updatedAt)
  assert.equal((await localized('agujacatalogo')).hits[0].url, filmPath)
  assert.equal(result.hits[0].url, publicPage.path)
  assert.deepEqual(new Set(result.hits.map(hit => hit.url)), new Set([publicPage.path, filmPath, publicPost.path]))
  assert.deepEqual(result.counts, { page: 1, post: 1, title: 1 })
  assert.equal((await localized(stamp + ' JARDÍN', { type: 'post' })).hits[0].url, publicPost.path)
  assert.equal((await localized('کتاب 123 ' + stamp, { locale: 'ar' })).hits[0].url, arabic.path)
  assert.equal((await localized(stamp + ' Jardín', { locale: 'ar' })).total, 0)
  assert.equal((await localized(stamp + ' Jardín', { facets: { access: 'members' } })).total, 0)
  assert.equal((await localized(stamp + ' Jardín', { facets: { rated: '4' } })).total, 0)

  const suggestions = await api({ suggest: '1', q: stamp + ' jardín', lang: 'es', types: 'page' })
  assert.equal(suggestions.status, 200)
  assert.equal(suggestions.cache, 'private, no-store')
  assert.deepEqual(suggestions.body.results.map(hit => hit.url), [publicPage.path])
  assert.equal((await api({ q: stamp, lang: 'fr' })).status, 404)
  assert.equal((await api({ q: stamp, lang: 'fa' })).status, 200)

  await db.catalogEdition.createMany({ data: staleCatalogIds.map(itemId => ({
    type: 'title', itemId, locale: 'es', editedBy: editor.id, sourceHash: digest, liveHash: digest,
    title: 'Ficha', summary: 'Sinopsis', body: '', liveTitle: stamp + ' Jardín', liveSummary: 'Historia',
    publishedAt: new Date(), publishedBy: editor.id,
  })) })
  const afterStale = await api({ suggest: '1', q: stamp + ' jardín', lang: 'es', types: 'title' })
  assert.deepEqual(afterStale.body.results.map(hit => hit.url), [filmPath], 'stale candidates do not fill the authorized suggestion window')
  if (source.catalogBody) {
    await db.cinemaTitle.update({ where: { id: movie.id }, data: { summary: originalSummary.replace('بخش آخر', 'قسمت بازبینی‌شده') } })
    assert.equal((await localized('agujacatalogo')).total, 0, 'a body-aware catalog snapshot expires on a source body-only edit')
    await db.cinemaTitle.update({ where: { id: movie.id }, data: { summary: originalSummary } })
    assert.equal((await localized('agujacatalogo')).hits[0].url, filmPath)
  }

  closed.add('cinema')
  assert.ok(!(await localized(stamp + ' Jardín')).hits.some(hit => hit.url === filmPath))
  closed.clear()
  off.add('journal')
  assert.ok(!(await localized(stamp + ' Jardín')).hits.some(hit => hit.url === publicPost.path))
  off.clear()
  await db.cinemaTitle.update({ where: { id: movie.id }, data: { title: 'ویرایش نسخهٔ اصلی' } })
  assert.ok(!(await localized(stamp + ' Jardín')).hits.some(hit => hit.url === filmPath))
  await db.contentTranslation.update({ where: { id: publicPost.row.id }, data: { publishedAt: null } })
  assert.ok(!(await localized(stamp + ' Jardín')).hits.some(hit => hit.url === publicPost.path))
  await db.page.update({ where: { id: publicPage.owner.id }, data: { status: 'DRAFT' } })
  assert.equal((await localized(stamp + ' Jardín')).total, 0)
  await setActiveLocales(['ar'])
  assert.equal((await localized(stamp)).locale, null)
  await setActiveLocales(initialLocales)

  await Promise.all(Array.from({ length: 21 }, (_, index) => publish('pages', stamp + ' paginated', { suffix: 'page-' + index })))
  const [first, second] = await Promise.all([localized(stamp + ' paginated'), localized(stamp + ' paginated', { page: '2' })])
  assert.equal(first.total, 21)
  assert.equal(first.hits.length, 20)
  assert.equal(second.page, 2)
  assert.equal(second.hits.length, 1)
  assert.ok(first.hits.every(hit => hit.url !== second.hits[0].url))
  const markup = renderToStaticMarkup(await SearchPage({ searchParams: Promise.resolve({ q: stamp + ' paginated', lang: 'es' }) }))
  assert.match(markup, /lang="es" dir="ltr"/)
  assert.match(markup, /lang=es&amp;page=2/)
  assert.match(markup, /href="\/es\/p\//)
  assert.doesNotMatch(markup, /Jardín privado|Jardín sin ruta|Jardín solo miembros/)
  const fullTextMarkup = renderToStaticMarkup(await SearchPage({
    searchParams: Promise.resolve({ q: 'telemetría', lang: 'es' }),
  }))
  assert.match(fullTextMarkup, /href="\/es\/p\/[^"]+full-text-es"/)
  assert.match(fullTextMarkup, /telemetría/)
  assert.doesNotMatch(fullTextMarkup, /tesororeservado|palabraborrador/)
  if (process.env.MOBOCOM_CAPTURE_SEARCH_FIXTURE === '1') {
    fs.writeFileSync('var/search-keyboard/publication-search-result.html', fullTextMarkup)
  }
  await checkFormEditions()
  await checkFormLocaleMatrix()
  await checkPublicFamilies(editor.id)
  console.log('Search families: all registered default-index types and localized catalog/page/post paths; visible forum excerpt and withdrawal covered')
  console.log('Search forms: 25 locale paths; legacy live, draft, private, scheduled, stale and withdrawn snapshots tested')
  console.log('Search editions: public page, publication and catalog, Arabic normalization, live API and suggestions, stale sources, access, maintenance and pagination passed')
}

const run = async () => {
  const previous = await db.setting.findUnique({ where: languageSetting })
  try { await main() } finally {
    if (previous) await db.setting.update({ where: languageSetting, data: { value: previous.value } })
    else await db.setting.deleteMany({ where: languageSetting })
  }
}

run().finally(async () => {
  try {
    if (forms.length) {
      await db.setting.deleteMany({ where: { key: { in: formSettingKeys } } })
      await db.siteForm.deleteMany({ where: { id: { in: forms } } })
    }
    await db.catalogEdition.deleteMany({ where: { type: 'title', itemId: { in: staleCatalogIds }, locale: 'es' } })
    if (movie) {
      await db.catalogEdition.deleteMany({ where: { type: 'title', itemId: movie.id } })
      await db.cinemaTitle.delete({ where: { id: movie.id } })
    }
    if (editor) await db.user.delete({ where: { id: editor.id } })
    await db.contentTranslation.deleteMany({ where: { OR: [{ pageId: { in: pages } }, { postId: { in: posts } }] } })
    await db.page.deleteMany({ where: { id: { in: pages } } })
    await db.post.deleteMany({ where: { id: { in: posts } } })
  } finally { await db.$disconnect() }
}).catch(error => { console.error(error); process.exitCode = 1 })
