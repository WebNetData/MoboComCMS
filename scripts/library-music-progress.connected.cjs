const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')
const loadSource = require('./connected-source-loader.cjs')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_(?:library_|pay_test_)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const seed = 'music-progress-' + randomUUID()
const users = []
let artistId
let on = true
let open = true
let maintenance = false

const load = loadSource({
  '@/platform/database/prisma': { db },
  '@/platform/config/env': { authSecret: () => 'fixture-only' },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-test-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
  '@/extensions/server/modules': {
    isModuleEnabled: async id => id === 'music' && on,
    moduleGuard: async () => on ? null : Response.json({}, { status: 404 }),
  },
  '@/modules/account/server/section-access': { userOpensSection: async (_, userId) => open && users.includes(userId) },
  '@/modules/account/server/maintenance-access': { sectionClosedFor: async () => maintenance },
})

async function track(suffix, options) {
  return db.musicTrack.create({ data: {
    artistId, slug: seed + '-' + suffix, title: suffix, audioUrl: '/synthetic.wav', status: 'PUBLISHED', duration: 200, ...options,
  } })
}

async function main() {
  const { libraryMusicProgress } = load('src/modules/music/server/library-progress.ts')
  const { GET, PATCH, POST, DELETE } = load('src/app/api/music/history/route.ts')
  for (const suffix of ['one', 'two']) {
    const user = await db.user.create({ data: { email: seed + suffix + '@example.invalid', passwordHash: 'test-only' } })
    users.push(user.id)
  }
  const [owner, other] = users
  artistId = (await db.musicArtist.create({ data: { slug: seed, name: 'Synthetic artist' } })).id
  const song = await track('Older unfinished')
  const second = await track('Newer unfinished')
  const third = await track('Same update time')
  const firstWithoutStart = await track('First progress without play event')
  const restrictedAlbum = await db.musicAlbum.create({ data: { artistId, slug: seed + '-private-album', title: 'Private album', audienceGroups: '["private"]' } })
  const noAudio = await track('No source', { audioUrl: '' })
  const draft = await track('Draft', { status: 'DRAFT' })
  const privateTrack = await track('Private album track', { albumId: restrictedAlbum.id })
  const finished = await track('Finished')
  const future = await track('Scheduled', { publishedAt: new Date('2099-01-01') })
  const makeRequest = (userId, method, id, body, origin = 'http://localhost') => new NextRequest('http://localhost/api/music/history?trackId=' + id, {
    method,
    headers: { host: 'localhost', origin, 'content-type': 'application/json', ...(userId ? { 'x-test-account': String(userId) } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const get = id => GET(makeRequest(owner, 'GET', id))
  const save = (position, revision, completed = false, id = song.id) => PATCH(makeRequest(owner, 'PATCH', id, { trackId: id, position, duration: 200, revision, completed }))
  const revisionOf = async response => {
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    return (await response.json()).progressUpdatedAt
  }

  assert.equal((await GET(makeRequest(0, 'GET', song.id))).status, 401)
  assert.equal((await PATCH(makeRequest(owner, 'PATCH', song.id, { trackId: song.id, position: 2, duration: 200 }, 'https://elsewhere.invalid'))).status, 403)
  assert.equal((await POST(makeRequest(owner, 'POST', song.id, { trackId: song.id }))).status, 200)
  assert.equal(await revisionOf(await get(song.id)), null)
  const switchedAccount = await PATCH(makeRequest(other, 'PATCH', song.id, {
    memberId: owner, trackId: song.id, position: 40, duration: 200, completed: false, revision: null,
  }))
  assert.equal(switchedAccount.status, 409)
  assert.equal((await switchedAccount.json()).error, 'ACCOUNT_CHANGED')
  assert.equal(await db.musicListenHistory.count({ where: { userId: other } }), 0)
  const base = await revisionOf(await save(40, null))
  const races = await Promise.all([save(130, base), save(170, base)])
  assert.deepEqual(races.map(response => response.status).sort(), [200, 409])
  const newer = await revisionOf(races.find(response => response.ok))
  assert.ok(newer > base)
  const updated = await get(song.id)
  assert.ok([130, 170].includes((await updated.json()).positionSeconds))
  assert.equal((await save(35, base)).status, 409)
  assert.equal((await save(35, 'not-a-revision')).status, 400)
  assert.equal((await save(80, undefined)).status, 200, 'legacy writes remain compatible')
  assert.equal((await GET(makeRequest(other, 'GET', song.id)).then(response => response.json())).positionSeconds, 0)
  const initialRace = await Promise.all([save(200, null, true, firstWithoutStart.id), save(200, null, true, firstWithoutStart.id)])
  assert.deepEqual(initialRace.map(response => response.status).sort(), [200, 409])
  assert.ok((await get(firstWithoutStart.id).then(response => response.json())).completedAt)

  const tied = new Date(Date.now() + 2_000)
  await db.musicListenHistory.createMany({ data: [
    ...[noAudio, draft, privateTrack, future].map(row => ({ userId: owner, trackId: row.id, positionSeconds: 80, durationSeconds: 200, progressUpdatedAt: new Date() })),
    { userId: owner, trackId: finished.id, positionSeconds: 200, durationSeconds: 200, progressUpdatedAt: new Date(), completedAt: new Date() },
    { userId: owner, trackId: second.id, positionSeconds: 55, durationSeconds: 200, progressUpdatedAt: tied },
    { userId: owner, trackId: third.id, positionSeconds: 65, durationSeconds: 200, progressUpdatedAt: tied },
  ] })
  const nearEnd = await Promise.all(Array.from({ length: 26 }, (_, i) => track('near-end-' + i)))
  await db.musicListenHistory.createMany({ data: nearEnd.map(row => ({
    userId: owner, trackId: row.id, positionSeconds: 198, durationSeconds: 200, progressUpdatedAt: new Date(Date.now() + 10_000),
  })) })
  const library = await libraryMusicProgress(owner)
  assert.deepEqual(library.items.map(row => row.track.id), [third.id, second.id, song.id])
  assert.deepEqual((await libraryMusicProgress(other)).items, [])
  open = false
  assert.equal(await libraryMusicProgress(owner), null)
  assert.equal((await save(90, null)).status, 404)
  open = true
  maintenance = true
  assert.equal(await libraryMusicProgress(owner), null)
  assert.equal((await get(song.id)).status, 404)
  maintenance = false
  on = false
  assert.equal(await libraryMusicProgress(owner), null)
  assert.equal((await get(song.id)).status, 404)
  on = true
  const beforeClear = await revisionOf(await get(song.id))
  open = false
  assert.equal((await DELETE(makeRequest(owner, 'DELETE', song.id))).status, 200)
  open = true
  assert.equal((await save(91, beforeClear)).status, 409)
  assert.deepEqual((await libraryMusicProgress(owner)).items, [])
  console.log('Private music library, near-end paging, versioned cross-device progress and closed-section handling passed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => {
  try {
    if (artistId) await db.musicArtist.delete({ where: { id: artistId } })
    await db.user.deleteMany({ where: { id: { in: users } } })
  } finally {
    await db.$disconnect()
  }
})
