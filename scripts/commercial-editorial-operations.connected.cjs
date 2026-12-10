const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'editorial-ops-' + randomUUID().slice(0, 8)
const disabled = new Set()
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/extensions/server/modules': {
    isModuleEnabled: async id => !disabled.has(id),
    moduleGuard: async id => disabled.has(id) ? new Response(null, { status: 404 }) : null,
  },
  '@/modules/identity/server/access': {
    requirePerm: async (req, permission) => {
      const fixture = req.headers.get('x-fixture-role')
      return fixture === 'full' || fixture === 'games' && permission === 'games.manage' ? { id: 1 } : null
    },
  },
  '@/modules/account/server/item-audience': { audienceClause: async () => ({}) },
  '@/modules/membership/server/membership': { getViewer: async () => ({ userId: null, member: false }) },
  '@/modules/paywall/server/paywall': { paywallView: async () => null },
})
const collections = load('src/modules/content/server/http/editorial-collections.ts').GET_collections
const studios = load('src/app/api/admin/studios/route.ts').GET
const vocabulary = load('src/modules/vocabulary/server/http/vocabulary.ts').GET
const { templateDirectory } = load('src/modules/prompts/server/queries.ts')
const { filterVocabularyList } = load('src/modules/vocabulary/domain/admin-list.ts')
const request = (query, role = 'full') => new NextRequest('http://localhost/?' + new URLSearchParams(query), {
  headers: { 'x-fixture-role': role },
})
const persian = n => String(n).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[+digit])
async function get(route, query) {
  const response = await route(request(query))
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}

async function main() {
  const actorIds = []
  const now = new Date()
  const code = stamp.toUpperCase().replaceAll('-', '_')
  try {
    for (const role of ['author', 'member']) {
      const row = await db.user.create({ data: { email: stamp + '-' + role + '@example.invalid', passwordHash: 'synthetic', name: role } })
      actorIds.push(row.id)
    }
    const [author, member] = actorIds
    const collection = data => db.userCollection.create({ data: { ownerId: member, title: stamp, updatedAt: now, ...data } })
    const privateList = await collection({ title: stamp + ' hidden', description: 'private fixture' })
    await collection({ title: stamp + ' unlisted', visibility: 'UNLISTED' })
    const draft = await collection({ staffAuthored: true, ownerId: author, title: stamp + ' draft' })
    const scheduled = await collection({ staffAuthored: true, ownerId: author, title: stamp + ' scheduled', publishAt: new Date(+now + 86_400_000), scheduledById: author, scheduleAuthorizedAt: now })
    const liked = await collection({ visibility: 'PUBLIC', description: stamp + ' %_' })
    const featured = await collection({ visibility: 'EDITORIAL', description: stamp + ' AB' })
    await db.userCollectionReaction.create({ data: { collectionId: liked.id, userId: author } })
    const memberLists = await get(collections, { q: stamp, source: 'member', sort: 'liked', desk: 1, page: 900 })
    assert.deepEqual([memberLists.items.map(row => row.id), memberLists.total, memberLists.page], [[liked.id, featured.id], 2, 1])
    assert.deepEqual((await get(collections, { q: '%_', state: 'public', desk: 1 })).items.map(row => row.id), [liked.id])
    assert.equal((await get(collections, { q: '#' + persian(privateList.id), desk: 1 })).total, 0)
    assert.deepEqual((await get(collections, { q: stamp, state: 'draft', desk: 1 })).items.map(row => row.id), [draft.id])
    assert.deepEqual((await get(collections, { q: stamp, state: 'scheduled', desk: 1 })).items.map(row => row.id), [scheduled.id])
    assert.deepEqual((await get(collections, { q: stamp, state: 'featured', desk: 1 })).items.map(row => row.id), [featured.id])
    console.log('Collections: private/unlisted exclusion, exact ID, literal text, source, publication states and engagement paging passed')

    const prompt = (suffix, data) => db.promptTemplate.create({ data: {
      slug: stamp + '-' + suffix, title: stamp + ' ' + suffix, content: 'Write a synthetic example about {{idea}}.', category: stamp,
      createdById: author, featured: true, showcase: '{"caption":"Synthetic sample"}', updatedAt: now, ...data,
    } })
    const waiting = await prompt('waiting', { status: 'PENDING' })
    const published = await prompt('published', { status: 'PUBLISHED', publishedAt: now })
    const foreign = await prompt('foreign', { createdById: member, status: 'PUBLISHED', publishedAt: now })
    await prompt('no-sample', { showcase: '{}' })
    await prompt('ordinary', { featured: false })
    await prompt('other-category', { category: stamp + '-other' })
    const query = { q: stamp, category: stamp, samples: 'true', featured: 'yes', sort: 'updated', desk: '1' }
    const owned = await templateDirectory(query, true, author)
    assert.deepEqual([owned.templates.map(row => row.id), owned.total, owned.counts], [[published.id, waiting.id], 2, { PENDING: 1, PUBLISHED: 1 }])
    const manager = await templateDirectory({ ...query, status: 'PUBLISHED' }, true)
    assert.deepEqual([manager.templates.map(row => row.id), manager.counts], [[foreign.id, published.id], { PENDING: 1, PUBLISHED: 2 }])
    assert.deepEqual((await templateDirectory({ ...query, samples: 'false' }, true, author)).counts, { DRAFT: 1 })
    const publicRows = await templateDirectory({ ...query, featured: 'no' }, false)
    assert.deepEqual(publicRows.templates.map(row => row.id).sort(), [published.id, foreign.id].sort())
    console.log('Prompts: author isolation, category, sample, editorial flag, update ordering, scoped statuses and public compatibility passed')

    const studio = (suffix, data = {}) => db.studio.create({ data: { name: stamp + ' ' + suffix, normalizedName: stamp + ' ' + suffix, updatedAt: now, ...data } })
    const full = await studio('%_', { logo: '/images/fixture.webp', website: 'https://example.invalid/', summary: 'Synthetic' })
    const partial = await studio('AB')
    const title = (suffix, data = {}) => db.gameTitle.create({ data: {
      slug: stamp + '-' + suffix, title: stamp, status: 'PUBLISHED', publishedAt: now, developerStudioId: full.id, ...data,
    } })
    await title('public', { publisherStudioId: full.id })
    await title('draft', { status: 'DRAFT' })
    await title('restricted', { audienceGroups: '["fixture"]' })
    await title('future', { developerStudioId: partial.id, publishedAt: new Date(+now + 86_400_000) })
    const catalogue = await get(studios, { desk: 1, q: stamp.toUpperCase(), info: 'complete', catalog: 'games', sort: 'recent' })
    assert.deepEqual(catalogue.studios.map(row => [row.id, row._count.gamesDeveloped, row._count.gamesPublished]), [[full.id, 1, 1]])
    assert.deepEqual((await get(studios, { desk: 1, q: '%_' })).studios.map(row => row.id), [full.id])
    assert.deepEqual((await get(studios, { desk: 1, q: '#' + persian(partial.id), catalog: 'unlinked', info: 'website' })).studios.map(row => row.id), [partial.id])
    disabled.add('games')
    assert.equal((await get(studios, { desk: 1, q: stamp, catalog: 'games' })).total, 0)
    assert.equal((await get(studios, { desk: 1, q: '#' + persian(full.id) })).studios[0]._count.gamesDeveloped, 0)
    disabled.clear()
    assert.equal((await studios(request({ desk: 1, q: stamp }, 'games'))).status, 403)
    console.log('Studios: exact/literal search, profile completeness, public-only role counts, time and module exclusion passed')

    const vocab = (suffix, data = {}) => db.vocabulary.create({ data: {
      section: 'media', list: 'AUDIO', code: 'DUBBED_' + code + '_' + suffix, name: 'كيفيت ۲ ' + stamp, nameEn: stamp + ' label', ...data,
    } })
    const used = await vocab('USED')
    const idle = await vocab('IDLE', { active: false })
    await db.mediaLink.create({ data: { ownerType: 'title', ownerId: 1, url: 'https://fixture.invalid/' + stamp, audio: used.code } })
    const { lists } = await get(vocabulary, { section: 'media' })
    const view = { q: 'کیفیت 2 ' + stamp, used: 'yes', active: 'yes', sort: 'uses' }
    assert.deepEqual(filterVocabularyList(lists.AUDIO, view).map(row => [row.id, row.uses]), [[used.id, 1]])
    assert.deepEqual(filterVocabularyList(lists.AUDIO, { ...view, q: stamp + ' label', used: 'no', active: 'no', sort: 'name' }).map(row => row.id), [idle.id])
    assert.equal((await vocabulary(request({ section: 'media' }, 'none'))).status, 403)
    assert.equal((await collections(request({ desk: 1, q: stamp }, 'none'))).status, 403)
    console.log('Vocabulary: canonical usages, Persian name and English label matching, saved state and API permission passed')
  } finally {
    await db.mediaLink.deleteMany({ where: { url: 'https://fixture.invalid/' + stamp } })
    await db.vocabulary.deleteMany({ where: { section: 'media', code: { startsWith: 'DUBBED_' + code } } })
    await db.gameTitle.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.studio.deleteMany({ where: { normalizedName: { startsWith: stamp + ' ' } } })
    await db.promptTemplate.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.user.deleteMany({ where: { id: { in: actorIds } } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
