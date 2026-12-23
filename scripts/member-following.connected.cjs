const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { NextRequest } = require('next/server')
const { PrismaClient } = require('@prisma/client')
const source = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /(?:test|check)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'member-following-' + randomUUID()
const ids = { users: [], posts: [], artists: [], businesses: [] }
const disabled = new Set(), closed = new Set()
let allowed = true
const load = source({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  '@/platform/http/rate-limit': {
    rateLimitStrict: async () => ({ ok: allowed }),
    rateLimitHit: () => ({ ok: true }),
  },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-fixture-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
  '@/extensions/server/modules': {
    isModuleEnabled: async module => !disabled.has(module),
    getModuleStates: async () => Object.fromEntries([...disabled].map(module => [module, false])),
    moduleGuard: async module => disabled.has(module) ? new Response(null, { status: 404 }) : null,
  },
  '@/modules/site/server/maintenance': { closedSectionPlugins: async () => new Set(closed) },
})
const { PUT } = load('src/app/api/my/following/route.ts')
const { authorFollowState, businessFollowState, memberFollowing } = load('src/modules/account/server/following.ts')
const { setFavorite } = load('src/modules/reviews/server/reviews.ts')
const { POST_favorite } = load('src/modules/reviews/server/http/routes.ts')
const { profileShelves } = load('src/modules/community/server/community.ts')
const { normalizePrivacy } = load('src/modules/identity/domain/profile.ts')

const base = 'http://localhost'
const send = (memberId, input, origin = base) => PUT(new NextRequest(base + '/api/my/following', {
  method: 'PUT',
  headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(memberId ? { 'x-fixture-account': String(memberId) } : {}) },
  body: JSON.stringify({ memberId, ...input }),
}))
const oldBusinessEntry = (memberId, input, origin) => POST_favorite(new NextRequest(base + '/api/engage/favorite', {
  method: 'POST', headers: {
    'content-type': 'application/json', ...(origin ? { origin } : {}), 'x-fixture-account': String(memberId),
  }, body: JSON.stringify(input),
}))

async function person(suffix) {
  const user = await db.user.create({ data: { email: `${stamp}-${suffix}@example.invalid`, name: suffix, passwordHash: 'fixture-only' } })
  ids.users.push(user.id)
  return user
}

async function main() {
  const [member, stranger, author, draftsOnly] = await Promise.all(
    ['follower', 'stranger', 'journal author', 'draft author'].map(person),
  )
  const first = await db.post.create({ data: {
    slug: stamp + '-live', title: 'Real public story', content: '<p>Test story</p>', authorId: author.id,
    status: 'PUBLISHED', publishedAt: new Date(Date.now() - 60_000),
  } })
  const draft = await db.post.create({ data: {
    slug: stamp + '-draft', title: 'Draft story', content: '<p>Test draft</p>', authorId: draftsOnly.id, status: 'DRAFT',
  } })
  ids.posts.push(first.id, draft.id)
  const authorInput = { kind: 'author', id: author.id, postId: first.id, on: true }
  assert.equal((await send(null, authorInput)).status, 401)
  assert.equal((await send(member.id, authorInput, '')).status, 403)
  assert.equal((await send(member.id, authorInput, 'https://outside.invalid')).status, 403)
  assert.equal((await send(stranger.id, { ...authorInput, memberId: member.id })).status, 409)
  assert.equal((await send(member.id, { ...authorInput, id: draftsOnly.id, postId: draft.id })).status, 404)
  assert.equal((await send(member.id, { ...authorInput, id: draftsOnly.id })).status, 404)
  assert.equal((await send(author.id, authorInput)).status, 403)
  assert.equal((await send(member.id, { ...authorInput, on: 'true' })).status, 400)
  assert.equal((await send(member.id, { ...authorInput, id: 2_147_483_648 })).status, 400)
  allowed = false
  assert.equal((await send(member.id, authorInput)).status, 429)
  allowed = true
  await db.userBlock.create({ data: { blockerId: author.id, blockedId: member.id } })
  assert.equal(await authorFollowState(member.id, author.id, first.id), null)
  assert.equal((await send(member.id, authorInput)).status, 403)
  await db.userBlock.deleteMany({ where: { blockerId: author.id, blockedId: member.id } })
  closed.add('journal')
  assert.equal((await send(member.id, authorInput)).status, 404)
  closed.delete('journal')
  const added = await send(member.id, authorInput)
  assert.equal(added.status, 200)
  assert.equal(added.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await added.json(), { following: true })
  assert.equal((await send(member.id, authorInput)).status, 200)
  assert.equal(await db.userFollow.count({ where: { followerId: member.id, followingId: author.id } }), 1)
  assert.deepEqual(await authorFollowState(member.id, author.id, first.id), { following: true })
  await db.userFollow.create({ data: { followerId: member.id, followingId: draftsOnly.id } })
  assert.deepEqual((await memberFollowing(member.id, 'author')).items, [
    { id: author.id, title: author.name, url: '/blog/' + first.slug },
  ])
  assert.deepEqual((await memberFollowing(stranger.id, 'author')).items, [])
  closed.add('journal')
  assert.deepEqual((await memberFollowing(member.id, 'author')).items, [])
  assert.equal((await send(member.id, { ...authorInput, on: false })).status, 200)
  assert.equal(await db.userFollow.count({ where: { followerId: member.id, followingId: author.id } }), 0)
  closed.clear()

  const published = await db.businessProfile.create({ data: {
    slug: stamp + '-business', name: 'Local business', domain: stamp + '.example.invalid',
    website: `https://${stamp}.example.invalid`, status: 'PUBLISHED',
  } })
  const unpublished = await db.businessProfile.create({ data: {
    slug: stamp + '-unlisted', name: 'Private business', domain: 'draft.' + stamp + '.example.invalid',
    website: `https://draft.${stamp}.example.invalid`,
  } })
  ids.businesses.push(published.id, unpublished.id)
  await db.itemStat.create({ data: { itemType: 'business', itemId: published.id, ratingCount: 2, ratingSum: 7 } })
  const oldInput = { item: 'business:' + published.id, on: true }
  assert.equal((await oldBusinessEntry(member.id, oldInput)).status, 403)
  assert.equal((await oldBusinessEntry(member.id, oldInput, 'https://outside.invalid')).status, 403)
  assert.equal((await oldBusinessEntry(member.id, { item: oldInput.item }, base)).status, 400)
  allowed = false
  assert.equal((await oldBusinessEntry(member.id, oldInput, base)).status, 429)
  allowed = true
  assert.equal((await send(member.id, { kind: 'business', id: unpublished.id, on: true })).status, 404)
  const favorite = { userId: member.id, itemType: 'business', itemId: published.id }
  const attached = await Promise.all(Array.from({ length: 3 }, () => send(member.id, {
    kind: 'business', id: published.id, on: true,
  })))
  assert.deepEqual(attached.map(response => response.status), [200, 200, 200])
  assert.equal(await db.itemFavorite.count({ where: favorite }), 1)
  assert.deepEqual(await businessFollowState(member.id, published.id), { following: true })
  assert.equal((await db.itemFavorite.findFirstOrThrow({ where: favorite })).notify, false)
  assert.equal((await db.itemStat.findFirstOrThrow({ where: { itemType: 'business', itemId: published.id } })).ratingSum, 7)
  assert.equal((await memberFollowing(member.id, 'business')).items[0].title, published.name)
  assert.deepEqual((await memberFollowing(stranger.id, 'business')).items, [])
  const shared = normalizePrivacy(JSON.stringify({ showFavorites: true }))
  assert.equal((await profileShelves(member.id, shared, member.id)).favorites[0].type, 'business')
  assert.deepEqual((await profileShelves(member.id, shared, stranger.id)).favorites, [])
  await db.businessProfile.update({ where: { id: published.id }, data: { status: 'DRAFT' } })
  assert.deepEqual((await memberFollowing(member.id, 'business')).items, [{ id: published.id, title: '', titleEn: undefined, url: null }])
  disabled.add('reviews')
  assert.equal((await send(member.id, { kind: 'business', id: published.id, on: false })).status, 200)
  assert.equal(await db.itemFavorite.count({ where: favorite }), 0)
  disabled.clear()

  const artist = await db.musicArtist.create({ data: { slug: stamp + '-artist', name: 'Artist' } })
  ids.artists.push(artist.id)
  await setFavorite(member.id, { type: 'artist', id: artist.id }, { on: true, notify: true })
  assert.equal((await memberFollowing(member.id, 'artist')).items[0].title, artist.name)
  assert.equal((await send(member.id, { kind: 'artist', id: artist.id, on: true })).status, 400)
  assert.equal((await send(member.id, { kind: 'artist', id: artist.id, on: false })).status, 200)
  assert.deepEqual((await memberFollowing(member.id, 'artist')).items, [])
  const artists = await Promise.all(Array.from({ length: 20 }, (_, index) => db.musicArtist.create({
    data: { slug: `${stamp}-artist-${index}`, name: `Artist ${index}` },
  })))
  ids.artists.push(...artists.map(row => row.id))
  await db.itemFavorite.createMany({ data: artists.map(row => ({ userId: member.id, itemType: 'artist', itemId: row.id })) })
  const firstPage = await memberFollowing(member.id, 'artist')
  assert.equal(firstPage.items.length, 18)
  const secondPage = await memberFollowing(member.id, 'artist', firstPage.next)
  assert.equal(secondPage.items.length, 2)
  assert.equal(secondPage.next, null)
  assert.equal(new Set([...firstPage.items, ...secondPage.items].map(row => row.id)).size, 20)
  console.log('Member following: public authors, account binding, blocks, disablement, retained private business rows, preserved business ratings and existing artist marks passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    await db.itemFavorite.deleteMany({ where: { userId: { in: ids.users } } })
    await db.itemStat.deleteMany({ where: { OR: [
      { itemType: 'business', itemId: { in: ids.businesses } },
      { itemType: 'artist', itemId: { in: ids.artists } },
    ] } })
    await db.businessProfile.deleteMany({ where: { id: { in: ids.businesses } } })
    await db.musicArtist.deleteMany({ where: { id: { in: ids.artists } } })
    await db.post.deleteMany({ where: { id: { in: ids.posts } } })
    await db.user.deleteMany({ where: { id: { in: ids.users } } })
  } finally {
    await db.$disconnect()
  }
})
