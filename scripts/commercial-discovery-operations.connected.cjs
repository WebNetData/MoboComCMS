const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'discovery-' + randomUUID().slice(0, 8)
const email = stamp + '@example.invalid'
let authorId = 0
const allowed = new Set(['ads.manage', 'cinema.manage', 'music.manage'])
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  '@/extensions/server/modules': { moduleGuard: async () => null, isModuleEnabled: async () => true },
  '@/modules/identity/server/access': {
    requirePerm: async (req, permission) => {
      const fixture = req.headers.get('x-fixture-role')
      if (fixture === 'full' && allowed.has(permission)) return { id: 1 }
      return fixture === 'author' && permission === 'music.author' ? { id: authorId } : null
    },
  },
})
const ads = load('src/modules/ads/server/http/admin.ts').GET
const people = load('src/modules/cinema/server/http/people.ts').GET
const artists = load('src/modules/media/server/admin.ts').GET
const { filterPlacements } = load('src/modules/ads/domain/placement-list.ts')
const { formatMoney } = load('src/shared/money/index.ts')
const persian = n => String(n).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[+digit])
const request = (query, role = 'full') => new NextRequest('http://localhost/?' + new URLSearchParams(query), {
  headers: { 'x-fixture-role': role },
})
async function get(route, query, role) {
  const res = await route(request(query, role))
  assert.equal(res.status, 200, await res.clone().text())
  return res.json()
}

async function main() {
  const advertiserIds = []
  const now = new Date()
  try {
    const user = await db.user.create({ data: { email, passwordHash: 'synthetic', role: 'ADMIN' } })
    authorId = user.id
    const place = (suffix, data = {}) => db.adPlacement.create({ data: { key: stamp + '-' + suffix, name: stamp + ' ' + suffix, ...data } })
    const filled = await place('filled', { device: 'MOBILE' })
    const noRequests = await place('none', { device: 'MOBILE' })
    await place('hidden', { device: 'MOBILE', active: false })
    await place('overlay', { device: 'MOBILE', kind: 'OVERLAY' })
    await db.adStatDaily.create({ data: {
      day: now.toISOString().slice(0, 10), campaignId: 0, creativeId: 0, placementKey: filled.key, impressions: 2, requests: 8, empty: 6,
    } })
    const placements = await get(ads, { view: 'placements' })
    const marked = filterPlacements(placements.placements, { q: stamp, state: 'active', device: 'MOBILE', kind: 'BANNER', sort: 'fill' })
    assert.deepEqual(marked.map(row => [row.id, row.fillRate]), [[filled.id, 25], [noRequests.id, null]])
    assert.equal(filterPlacements(placements.placements, { q: filled.key.toUpperCase(), state: '', device: '', kind: '', sort: '' })[0].impressions, 2)
    console.log('Placements: literal labels, device/type/status and actual fill rate with no measurements last passed')

    const advertiser = async data => {
      const row = await db.advertiser.create({ data: { name: stamp, updatedAt: now, ...data } })
      advertiserIds.push(row.id)
      return row
    }
    const linked = await advertiser({ userId: user.id, company: stamp + ' %_' })
    const blocked = await advertiser({ status: 'BLOCKED', company: stamp + ' AB' })
    const draft = await advertiser({ company: stamp + ' drafts' })
    const similar = await advertiser({ company: stamp + ' extra ' + draft.id })
    const largePayment = 9_007_199_254_740_993n
    await db.adCampaign.create({ data: { name: stamp, advertiserId: linked.id, status: 'ACTIVE', paidMinor: largePayment, impressions: 2, clicks: 1 } })
    await db.adCampaign.create({ data: { name: stamp, advertiserId: linked.id, status: 'ENDED', paidMinor: 75n } })
    await db.adCampaign.create({ data: { name: stamp, advertiserId: draft.id, status: 'DRAFT' } })
    await db.adCampaign.create({ data: { name: stamp, advertiserId: similar.id, status: 'DRAFT' } })
    const legacy = await get(ads, { view: 'advertisers', q: stamp })
    const query = { view: 'advertisers', desk: 1, q: stamp.toUpperCase(), account: 'linked', status: 'ACTIVE', campaign: 'active', page: 900 }
    const result = await get(ads, query)
    assert.deepEqual(result.advertisers, legacy.advertisers.filter(row => row.id === linked.id))
    assert.deepEqual([result.total, result.page, result.advertisers[0].campaigns], [1, 1, 2])
    assert.equal(result.advertisers[0].spent, formatMoney(largePayment + 75n, 'IRT', 'fa-IR'))
    assert.deepEqual((await get(ads, { view: 'advertisers', desk: 1, q: draft.id, campaign: 'any' })).advertisers.map(row => row.id), [draft.id])
    assert.equal((await get(ads, { view: 'advertisers', desk: 1, q: draft.id, campaign: 'active' })).total, 0)
    assert.deepEqual((await get(ads, { view: 'advertisers', desk: 1, q: '%_' })).advertisers.map(row => row.id), [linked.id])
    assert.equal((await get(ads, { ...query, q: '#' + persian(blocked.id) })).total, 0)
    assert.equal((await get(ads, { view: 'advertisers', desk: 1, q: '#' + persian(blocked.id), campaign: 'none' })).advertisers[0].id, blocked.id)
    const stored = await db.adCampaign.findMany({ where: { advertiserId: linked.id }, orderBy: { id: 'asc' }, select: { paidMinor: true, status: true } })
    assert.deepEqual(stored, [{ paidMinor: largePayment, status: 'ACTIVE' }, { paidMinor: 75n, status: 'ENDED' }])
    const pagingIds = []
    for (let i = 0; i < 26; i++) pagingIds.unshift((await advertiser({ company: stamp + ' paging' })).id)
    const paging = { view: 'advertisers', desk: 1, q: stamp + ' paging' }
    const first = await get(ads, { ...paging, page: 1 })
    const last = await get(ads, { ...paging, page: 999 })
    assert.deepEqual([first.total, first.pages, first.page, last.total, last.pages, last.page], [26, 2, 1, 26, 2, 2])
    assert.deepEqual([...first.advertisers, ...last.advertisers].map(row => row.id), pagingIds)
    console.log('Advertisers: account, exact/literal search, recorded status, bounded pages and exact legacy money projection passed')

    const canonical = await db.cinemaPerson.create({ data: { name: stamp, normalizedName: stamp, imageLocked: true } })
    const alias = await db.cinemaPerson.create({ data: { name: stamp + ' alias', normalizedName: stamp + ' alias', imdbId: 'nm' + user.id.toString().padStart(10, '0'), mergedIntoId: canonical.id } })
    const person = await db.cinemaPerson.create({ data: { name: stamp + ' draft credits', normalizedName: stamp + ' draft credits', bio: 'Synthetic' } })
    const movie = await db.cinemaTitle.create({ data: { slug: stamp + '-public', title: stamp, status: 'PUBLISHED', publishedAt: now } })
    const restricted = await db.cinemaTitle.create({ data: { slug: stamp + '-restricted', title: stamp, status: 'PUBLISHED', publishedAt: now, audienceGroups: '["fixture"]' } })
    await db.cinemaCredit.createMany({ data: [
      { titleId: movie.id, personId: canonical.id, role: 'CAST' }, { titleId: restricted.id, personId: canonical.id, role: 'DIRECTOR' },
      { titleId: restricted.id, personId: person.id, role: 'CAST' },
    ] })
    const roster = await get(people, { q: alias.imdbId, info: 'bio', photo: 'locked', credits: 'public', role: 'CAST', sort: 'credits' })
    assert.deepEqual(roster.people.map(row => [row.id, row.creditCount, row.publicCredits]), [[canonical.id, 2, 1]])
    assert.deepEqual((await get(people, { q: '#' + persian(alias.id) })).people.map(row => row.id), [canonical.id])
    assert.equal((await get(people, { q: alias.imdbId, credits: 'none-public' })).total, 0)
    assert.deepEqual((await get(people, { q: stamp, credits: 'none-public', photo: 'open' })).people.map(row => row.id), [person.id])
    assert.equal((await get(people, { id: person.id })).person.publicCredits, 0)
    console.log('Cinema: canonical alias/IMDb lookup, profile gaps, photo protection, role and unrestricted credits passed')

    const artist = (suffix, data = {}) => db.musicArtist.create({ data: { slug: stamp + '-' + suffix, name: stamp + ' ' + suffix, updatedAt: now, ...data } })
    const direct = await artist('direct', { bio: 'Synthetic', updatedAt: new Date(+now + 5), createdById: user.id })
    const contributor = await artist('credit')
    const hidden = await artist('hidden-credit')
    const track = await db.musicTrack.create({ data: { slug: stamp + '-open', title: stamp, artistId: direct.id, status: 'PUBLISHED', publishedAt: now } })
    const album = await db.musicAlbum.create({ data: { slug: stamp + '-private', title: stamp, artistId: direct.id, status: 'PUBLISHED', publishedAt: now, audienceGroups: '["fixture"]' } })
    const hiddenTrack = await db.musicTrack.create({ data: { slug: stamp + '-hidden', title: stamp, albumId: album.id, artistId: direct.id, status: 'PUBLISHED', publishedAt: now } })
    await db.musicCredit.createMany({ data: [
      { trackId: track.id, artistId: contributor.id, role: 'COMPOSER' },
      { trackId: hiddenTrack.id, artistId: hidden.id, role: 'COMPOSER' },
    ] })
    const library = { type: 'music-artists', paged: 1, q: stamp }
    const found = await get(artists, { ...library, works: 'contributor', profileFilter: 'missing-bio', sort: 'updated' }, 'author')
    assert.deepEqual(found.rows.map(row => [row.id, row.profileCanEdit]), [[contributor.id, false]])
    assert.deepEqual((await get(artists, { ...library, works: 'direct' })).rows.map(row => row.id), [direct.id])
    assert.deepEqual((await get(artists, { ...library, q: '#' + persian(direct.id), profileFilter: 'missing-cover' })).rows.map(row => row.id), [direct.id])
    assert.equal((await get(artists, { ...library, sort: 'updated' })).rows[0].id, direct.id)
    console.log('Music: exact lookup, profile gaps, direct versus public contributor works, restricted album and author scope passed')

    for (const [route, query] of [[ads, { view: 'advertisers', desk: 1 }], [people, { q: stamp }], [artists, library]]) {
      assert.equal((await route(request(query, 'none'))).status, 403)
    }
  } finally {
    await db.musicTrack.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.musicAlbum.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.musicArtist.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.cinemaTitle.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.cinemaPerson.deleteMany({ where: { normalizedName: stamp + ' alias' } })
    await db.cinemaPerson.deleteMany({ where: { normalizedName: { startsWith: stamp } } })
    await db.adStatDaily.deleteMany({ where: { placementKey: { startsWith: stamp + '-' } } })
    await db.adPlacement.deleteMany({ where: { key: { startsWith: stamp + '-' } } })
    await db.adCampaign.deleteMany({ where: { name: stamp, advertiserId: { in: advertiserIds } } })
    await db.advertiser.deleteMany({ where: { id: { in: advertiserIds } } })
    await db.user.deleteMany({ where: { email } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
