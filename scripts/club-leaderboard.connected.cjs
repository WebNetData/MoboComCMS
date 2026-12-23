const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_(?:club_|pay_test_)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'lb_' + randomUUID().slice(0, 8)
const loyaltyKey = 'store.loyalty.v1'
let store = true
let rateAllowed = true
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-test-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
  '@/extensions/server/modules': {
    isModuleEnabled: async () => store,
    moduleGuard: async () => store ? null : Response.json({}, { status: 404 }),
  },
  '@/platform/http/rate-limit': { rateLimitStrict: async () => ({ ok: rateAllowed }), clientIp: () => '127.0.0.1' },
})
const { GET_club, POST_club } = load('src/modules/store/server/http/marketing.ts')
const { getLoyaltySettings, saveLoyaltySettings } = load('src/modules/store/server/marketing/core.ts')

const ids = []
async function member(suffix, { lifetime = 10, privacy = '{}', optedIn, status = 'ACTIVE', erasedAt } = {}) {
  const username = stamp + '_' + suffix
  const { id } = await db.user.create({
    data: { email: username + '@example.invalid', passwordHash: 'synthetic', status },
  })
  ids.push(id)
  if (privacy !== null) await db.userProfile.create({ data: { userId: id, username, privacy } })
  await db.loyaltyAccount.create({ data: { userId: id, lifetime, balance: 3, leaderboardOptIn: optedIn } })
  if (erasedAt) await db.user.update({ where: { id }, data: { erasedAt } })
  return { id, username }
}

const rankingUrl = 'http://localhost/api/store/club?view=leaderboard'
const request = (id, body) => new NextRequest(rankingUrl, {
  method: body ? 'POST' : 'GET',
  headers: { origin: 'http://localhost', 'content-type': 'application/json', ...(id ? { 'x-test-account': String(id) } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
})
const consent = (id, optIn, fields) => POST_club(request(id, { optIn, ...fields }))
const read = async id => {
  const response = await GET_club(request(id))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return response.json()
}

async function main() {
  const original = await db.setting.findUnique({ where: { key: loyaltyKey } })
  const enabled = value => db.setting.upsert({
    where: { key: loyaltyKey },
    create: { key: loyaltyKey, value: JSON.stringify({ enabled: value }) },
    update: { value: JSON.stringify({ enabled: value }) },
  })
  try {
    await enabled(true)
    const viewer = await member('viewer')
    const peer = await member('peer', { optedIn: true })
    const high = await member('high', { optedIn: true, lifetime: 100 })
    const closed = await member('closed', { optedIn: true, lifetime: 110, privacy: '{"profile":"PRIVATE"}' })
    const noProfile = await member('no_profile', { optedIn: true, privacy: null })
    const blocksViewer = await member('blocks', { optedIn: true })
    const viewerBlocks = await member('blocked', { optedIn: true })
    await db.userBlock.createMany({ data: [
      { blockerId: blocksViewer.id, blockedId: viewer.id },
      { blockerId: viewer.id, blockedId: viewerBlocks.id },
    ] })
    await member('banned', { optedIn: true, status: 'BANNED' })
    await member('erased', { optedIn: true, erasedAt: new Date() })
    await member('malformed', { optedIn: true, privacy: '{' })
    await member('bad_policy', { optedIn: true, privacy: '{"profile":"WHATEVER"}' })
    await member('members', { optedIn: true, privacy: '{"profile":"MEMBERS"}' })
    await member('followers', { optedIn: true, privacy: '{"profile":"FOLLOWERS"}' })
    const zero = await member('zero', { lifetime: 0 })
    for (let n = 0; n < 51; n++) await member('hidden_' + n, { optedIn: true, lifetime: 1_000, privacy: '{"profile":"PRIVATE"}' })
    const tail = []
    for (let n = 0; n < 21; n++) tail.push(await member('tail_' + n, { optedIn: true, lifetime: 1 }))

    const anonymous = await GET_club(request(0))
    assert.equal(anonymous.status, 401)
    assert.equal(anonymous.headers.get('cache-control'), 'private, no-store')
    assert.equal((await consent(0, true)).status, 401)
    const redeemRequest = new NextRequest('http://localhost/api/store/club', {
      method: 'POST',
      headers: { origin: 'http://localhost', 'content-type': 'application/json', 'x-test-account': String(viewer.id) },
      body: JSON.stringify({ op: 'redeem', memberId: peer.id, points: 10, requestId: randomUUID(), pointValueToman: 100 }),
    })
    const mismatchedMember = await POST_club(redeemRequest)
    assert.equal(mismatchedMember.status, 409)
    assert.equal((await mismatchedMember.json()).code, 'CLUB_MEMBER_CHANGED')
    const stalePrize = await POST_club(new NextRequest('http://localhost/api/store/club', {
      method: 'POST',
      headers: { origin: 'http://localhost', 'content-type': 'application/json', 'x-test-account': String(viewer.id) },
      body: JSON.stringify({ op: 'prize', memberId: peer.id, id: 'old-tab-offer', points: 1, toman: 5000, days: 30 }),
    }))
    assert.equal(stalePrize.status, 409)
    assert.equal(stalePrize.headers.get('cache-control'), 'private, no-store')
    assert.equal((await stalePrize.json()).code, 'CLUB_MEMBER_CHANGED')
    assert.equal(await db.loyaltyEntry.count({ where: { userId: { in: [viewer.id, peer.id] }, kind: 'PRIZE' } }), 0)
    assert.deepEqual((await db.loyaltyAccount.findMany({ where: { userId: { in: [viewer.id, peer.id] } } })).map(row => row.balance), [3, 3])
    assert.equal((await consent(viewer.id, 'false')).status, 400)
    assert.equal((await consent(noProfile.id, true)).status, 409)
    rateAllowed = false
    assert.equal((await consent(viewer.id, true)).status, 429)
    rateAllowed = true
    let snapshot = await read(viewer.id)
    assert.equal(snapshot.optedIn, false)
    assert.equal(snapshot.entries.length, 20)
    assert.deepEqual(snapshot.entries.map(row => row.username), [high.username, peer.username, ...tail.slice(0, 18).map(row => row.username)])
    assert.deepEqual(snapshot.entries.map(row => row.rank), Array.from({ length: 20 }, (_, index) => index + 1))
    assert.deepEqual(Object.keys(snapshot.entries[0]).sort(), ['rank', 'self', 'tier', 'username'])
    const consentResponse = await consent(viewer.id, true, { userId: closed.id })
    assert.equal(consentResponse.status, 200)
    assert.deepEqual(await consentResponse.json(), { optedIn: true })
    assert.equal((await consent(viewer.id, true)).status, 200)
    snapshot = await read(viewer.id)
    assert.equal(snapshot.optedIn, true)
    assert.deepEqual(snapshot.entries.slice(0, 3).map(row => row.username), [high.username, viewer.username, peer.username])
    assert.equal(snapshot.entries.find(row => row.username === viewer.username).self, true)
    await db.loyaltyAccount.delete({ where: { userId: zero.id } })
    const concurrent = await Promise.all([consent(zero.id, true), consent(zero.id, true)])
    assert.deepEqual(concurrent.map(response => response.status), [200, 200])
    assert.equal(await db.loyaltyAccount.count({ where: { userId: zero.id } }), 1)
    assert.equal((await read(zero.id)).entries.some(row => row.self), false)
    const viewingPeer = await read(peer.id)
    assert.ok(viewingPeer.entries.some(row => row.username === viewer.username && !row.self))
    await db.userProfile.update({ where: { userId: viewer.id }, data: { privacy: '{"profile":"PRIVATE"}' } })
    assert.equal((await read(peer.id)).entries.some(row => row.username === viewer.username), false)
    assert.equal((await read(viewer.id)).optedIn, true)
    assert.equal((await consent(viewer.id, false)).status, 200)
    await db.userProfile.update({ where: { userId: viewer.id }, data: { privacy: '{}' } })
    assert.equal((await read(peer.id)).entries.some(row => row.username === viewer.username), false)
    assert.equal((await consent(closed.id, true)).status, 409)
    assert.equal((await consent(viewer.id, true)).status, 200)

    const topLevel = await member('top', { lifetime: 50_000, optedIn: true })
    const fromClub = async id => {
      const response = await GET_club(new NextRequest('http://localhost/api/store/club', { headers: { 'x-test-account': String(id) } }))
      assert.equal(response.status, 200)
      return response.json()
    }
    const initial = await getLoyaltySettings(db)
    assert.deepEqual(initial.tiers.map(tier => tier.minLifetime), [0, 1000, 5000, 15000, 50000])
    const highest = await fromClub(topLevel.id)
    assert.deepEqual([highest.balance, highest.lifetime, highest.tier.id, highest.next], [3, 50_000, 'legendary', null])
    assert.equal((await read(viewer.id)).entries.find(row => row.username === topLevel.username).tier, highest.tier.name)
    const change = max => ({ ...initial, tiers: [{ ...initial.tiers[0] }, { ...initial.tiers[1], name: 'سفارشی', minLifetime: max }] })
    const snapshotTiers = JSON.stringify(initial.tiers)
    const results = await Promise.allSettled([
      saveLoyaltySettings(change(400), undefined, snapshotTiers),
      saveLoyaltySettings(change(600), undefined, snapshotTiers),
    ])
    const winners = results.filter(row => row.status === 'fulfilled')
    assert.equal(winners.length, 1)
    assert.equal(results.find(row => row.status === 'rejected')?.reason.code, 'CLUB_TIERS_CHANGED')
    const { tiers, ...rules } = winners[0].value
    await saveLoyaltySettings({ ...rules, dailyBonus: 2 })
    assert.deepEqual((await getLoyaltySettings(db)).tiers, tiers)
    assert.equal((await fromClub(topLevel.id)).tier.name, 'سفارشی')
    assert.equal((await read(viewer.id)).entries.find(row => row.username === topLevel.username).tier, 'سفارشی')
    await saveLoyaltySettings(initial, undefined, JSON.stringify(tiers))
    assert.deepEqual(await db.loyaltyAccount.findUniqueOrThrow({ where: { userId: topLevel.id }, select: { balance: true, lifetime: true } }), { balance: 3, lifetime: 50_000 })

    await enabled(false)
    assert.deepEqual(await read(viewer.id), { enabled: false, optedIn: true, publicProfile: false, entries: [] })
    assert.equal((await consent(viewer.id, true)).status, 403)
    assert.equal((await consent(viewer.id, false)).status, 200)
    store = false
    assert.equal((await GET_club(request(viewer.id))).status, 404)
    assert.equal((await consent(peer.id, true)).status, 403)
    assert.equal((await consent(peer.id, false)).status, 200)
    const viewerAccount = await db.loyaltyAccount.findUniqueOrThrow({ where: { userId: viewer.id } })
    assert.deepEqual([viewerAccount.balance, viewerAccount.lifetime, viewerAccount.leaderboardOptIn], [3, 10, false])
    assert.equal((await db.loyaltyAccount.findUniqueOrThrow({ where: { userId: closed.id } })).leaderboardOptIn, true)
    assert.equal(await db.loyaltyEntry.count({ where: { userId: { in: ids } } }), 0)
    console.log('Club ranking consent, default privacy, blocking, bounded DTO, keyset fill, ties, withdrawal, module-off and untouched balances passed.')
  } finally {
    await db.loyaltyAccount.deleteMany({ where: { userId: { in: ids } } })
    await db.user.deleteMany({ where: { id: { in: ids } } })
    if (original) await db.setting.update({ where: { key: loyaltyKey }, data: { value: original.value } })
    else await db.setting.deleteMany({ where: { key: loyaltyKey } })
    await db.$disconnect()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
