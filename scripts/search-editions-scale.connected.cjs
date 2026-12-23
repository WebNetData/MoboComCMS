const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { performance } = require('node:perf_hooks')
const { PrismaClient } = require('@prisma/client')

const database = new URL(process.env.DATABASE_URL)
assert.match(database.protocol, /^postgres(?:ql)?:$/)
assert.match(database.pathname, /test|check/i)
const db = new PrismaClient()
const prefix = 'editionscale' + randomUUID().slice(0, 8)
const pageCount = 1200
const catalogCount = 8000
const oldest = new Date(Date.now() - 86_400_000)
const current = new Date(Date.now() - 1000)
const pageNeedle = prefix + 'pagebody'
const catalogNeedle = prefix + 'catalogbody'
const body = 'Texto de la edición y material explicativo. '.repeat(550)
const read = { documents: 0, bytes: 0, queries: 0 }
let beforeBodyRead
const measured = new Proxy(db, {
  get(target, key) {
    if (key === 'contentTranslation') return {
      async findMany(args) {
        if (args.select?.liveDocument === true && beforeBodyRead) {
          const run = beforeBodyRead
          beforeBodyRead = undefined
          await run()
        }
        const rows = await db.contentTranslation.findMany(args)
        for (const row of rows) {
          if (typeof row.liveDocument !== 'string') continue
          read.documents++
          read.bytes += Buffer.byteLength(row.liveDocument)
        }
        return rows
      },
    }
    if (key === '$queryRaw') return (...args) => {
      read.queries++
      return db.$queryRaw(...args)
    }
    return typeof target[key] === 'function' ? target[key].bind(target) : target[key]
  },
})
const editions = { siteEditions: async () => ({ codes: ['es', 'ar'] }) }
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db: measured },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, getModuleStates: async () => ({}) },
  '@/modules/content/server/translations/editions': editions,
  './editions': editions,
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => new Set() },
  '@/modules/analytics/server/collect': { recordSearch: async () => {} },
  react: { ...require('react'), cache: fn => fn },
})
const { searchEditions } = load('src/modules/search/server/editions.ts')
const { catalogDigest, catalogPublicationCards } = load('src/modules/content/server/translations/catalog.ts')
const { catalogBodyText } = load('src/modules/content/server/translations/catalog-search-text.ts')
const { createPublicationBodyReader } = load('src/modules/content/server/translations/search-text.ts')
const { normalizePersian } = load('src/shared/text/persian.ts')
const textOf = createPublicationBodyReader()

const pageIds = [], catalogIds = []
let author, oldestPage, oldestCatalog
const document = text => JSON.stringify({ version: 1, blocks: [{
  id: 'scale-body', type: 'content.richText', version: 2,
  props: { content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } },
}] })

async function seedPages() {
  for (let offset = 0; offset < pageCount; offset += 100) {
    const owners = await db.page.createManyAndReturn({
      data: Array.from({ length: Math.min(100, pageCount - offset) }, (_, index) => ({
        slug: `${prefix}-page-${offset + index}`, title: 'مرجع آزمایشی', status: 'PUBLISHED',
      })),
      select: { id: true, slug: true },
    })
    pageIds.push(...owners.map(owner => owner.id))
    const rows = await db.contentTranslation.createManyAndReturn({
      data: owners.map(owner => {
        const first = owner.slug.endsWith('-0')
        const liveDocument = document(body + (first ? pageNeedle : ''))
        return {
          kind: 'pages', pageId: owner.id, locale: 'es', liveSlug: owner.slug,
          liveTitle: prefix + ' directorio', liveSummary: 'Resumen del catálogo', liveDocument,
          liveSearchText: normalizePersian(textOf(liveDocument)), reviewedSource: 'fixture',
          publishedAt: first ? oldest : current, publicationUpdated: first ? oldest : current,
        }
      }),
      select: { id: true, kind: true, locale: true, liveSlug: true, pageId: true },
    })
    await db.contentTranslationPath.createMany({
      data: rows.map(({ id, kind, locale, liveSlug }) => ({ translationId: id, kind, locale, slug: liveSlug })),
    })
    oldestPage ??= rows.find(row => row.liveSlug.endsWith('-0'))?.pageId
  }
}

async function seedCatalog() {
  author = await db.user.create({ data: { role: 'ADMIN', email: prefix + '@example.invalid', passwordHash: 'fixture' } })
  for (let offset = 0; offset < catalogCount; offset += 250) {
    const entries = await db.cinemaTitle.createManyAndReturn({
      data: Array.from({ length: Math.min(250, catalogCount - offset) }, (_, index) => ({
        slug: `${prefix}-catalog-${offset + index}`, title: 'اثر آزمایشی', publishedAt: current, status: 'PUBLISHED',
      })),
      select: { id: true, slug: true },
    })
    catalogIds.push(...entries.map(row => row.id))
    oldestCatalog ??= entries.find(row => row.slug.endsWith('-0'))?.id
    const cards = await catalogPublicationCards(entries.map(row => ({ type: 'title', id: row.id })))
    await db.catalogEdition.createMany({ data: entries.map(row => {
      const first = row.id === oldestCatalog
      const hash = catalogDigest(cards.get('title:' + row.id))
      const liveBody = '<p>' + body.slice(0, 5000) + '</p><p>' + (first ? catalogNeedle : 'Contenido de catálogo') + '</p>'
      return {
        type: 'title', itemId: row.id, locale: 'es', editedBy: author.id, publishedBy: author.id,
        sourceHash: hash, liveHash: hash, title: 'Película', summary: '', body: '',
        liveTitle: 'Película', liveSummary: 'Descripción', publishedAt: first ? oldest : current,
        liveBody, liveSearchText: normalizePersian(catalogBodyText(liveBody)),
      }
    }) })
  }
}

async function measure(name, input, check) {
  const rounds = []
  let reads
  for (let round = 0; round < 6; round++) {
    Object.assign(read, { documents: 0, bytes: 0, queries: 0 })
    const start = performance.now()
    const result = await searchEditions({ locale: 'es', log: false, ...input })
    const elapsed = performance.now() - start
    check(result)
    if (round) rounds.push(elapsed)
    reads = { ...read }
  }
  rounds.sort((a, b) => a - b)
  console.log(JSON.stringify({ test: name, medianMs: Math.round(rounds[2]), slowestMs: Math.round(rounds.at(-1)), ...reads }))
  return reads
}

async function measureConcurrent() {
  const cases = [
    { input: { q: prefix + ' directorio' }, total: 1000 },
    { input: { q: pageNeedle }, total: 1, first: oldestPage },
    { input: { q: catalogNeedle }, total: 1, first: oldestCatalog },
    { input: { q: prefix + ' directorio', suggestion: true }, total: 80 },
  ]
  const requests = [...cases, ...cases]
  const started = performance.now()
  const elapsed = await Promise.all(requests.map(async ({ input, total, first }) => {
    const result = await searchEditions({ locale: 'es', log: false, ...input })
    assert.equal(result.total, total)
    if (first !== undefined) assert.equal(result.hits[0].id, first)
    return Math.round(performance.now() - started)
  }))
  console.log(JSON.stringify({ test: 'concurrent', requests: requests.length, slowestMs: Math.max(...elapsed) }))
}

async function main() {
  await seedPages()
  await seedCatalog()
  console.log(JSON.stringify({ pages: pageIds.length, catalog: catalogIds.length, pageTextBytes: Buffer.byteLength(body) }))
  const metadata = await measure('metadata', { q: prefix + ' directorio' }, result => {
    assert.equal(result.total, 1000)
    assert.equal(result.capped, true)
    assert.ok(result.hits.every(hit => hit.type === 'page'))
  })
  const prose = await measure('page-body', { q: pageNeedle }, result => {
    assert.deepEqual(result.hits.map(hit => hit.id), [oldestPage])
    assert.match(result.hits[0].snippet, new RegExp(pageNeedle))
  })
  await measure('catalog-body', { q: catalogNeedle }, result => {
    assert.deepEqual(result.hits.map(hit => hit.id), [oldestCatalog])
    assert.match(result.hits[0].snippet, new RegExp(catalogNeedle))
  })
  const suggestions = await measure('suggestion', { q: prefix + ' directorio', suggestion: true }, result => {
    assert.equal(result.total, 80)
    assert.equal(result.capped, true)
  })
  if (process.env.MOBOCOM_SCALE_RECORD_BASELINE !== '1') {
    assert.equal(metadata.documents, 0, 'metadata searches should not fetch full publication documents')
    assert.equal(suggestions.documents, 0, 'metadata suggestions should not fetch full publication documents')
    assert.equal(prose.documents, 1, 'a body-only hit must still load its reviewed public source')
    await measureConcurrent()
    beforeBodyRead = () => db.page.update({ where: { id: oldestPage }, data: { status: 'DRAFT' } })
    const result = await searchEditions({ q: pageNeedle, locale: 'es', type: 'page', log: false })
    assert.equal(beforeBodyRead, undefined, 'the source must be withdrawn between metadata and body reads')
    assert.equal(result.total, 0, 'the body read must recheck that the source is still published')
    console.log('Source withdrawn between metadata and body reads stayed hidden')
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.catalogEdition.deleteMany({ where: { type: 'title', locale: 'es', editedBy: author?.id ?? 0, itemId: { in: catalogIds } } })
    await db.cinemaTitle.deleteMany({ where: { id: { in: catalogIds }, slug: { startsWith: prefix + '-catalog-' } } })
    await db.page.deleteMany({ where: { id: { in: pageIds }, slug: { startsWith: prefix + '-page-' } } })
    if (author) await db.user.delete({ where: { id: author.id } })
  } finally { await db.$disconnect() }
})
