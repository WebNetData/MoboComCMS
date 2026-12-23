const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /^\/mobocom_(?:club_|pay_test_)/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'medals-' + randomUUID()
const maintenanceKey = 'site.maintenance.v1'
const settingsKeys = ['store.loyalty.v1', 'storeEnabled', 'extension.store.state.v1', 'extension.music.state.v1', 'extension.games.state.v1', 'extension.software.state.v1', 'extension.cinema.state.v1', 'extension.reviews.state.v1', 'extension.community.state.v1', 'extension.businesses.state.v1', 'extension.prompt-master.state.v1', 'extension.forms.state.v1', 'extension.hosting.state.v1', 'extension.membership.state.v1', 'extension.mobocom-pay.state.v1', maintenanceKey]
const users = [], orders = [], invoices = []
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/platform/cache/kv': { cached: async (_key, _ttl, work) => work(), invalidate: async () => {} },
  'next-auth/jwt': { getToken: async ({ req }) => {
    const uid = req.headers.get('x-test-account')
    return uid ? { uid, authAt: Date.now() } : null
  } },
})
const { GET_club } = load('src/modules/store/server/http/marketing.ts')
const { loadMaintenance } = load('src/modules/site/server/maintenance.ts')

const setting = (key, value) => db.setting.upsert({
  where: { key },
  create: { key, value: JSON.stringify(value) },
  update: { value: JSON.stringify(value) },
})
const section = (id, enabled) => setting('extension.' + id + '.state.v1', { enabled, settings: {} })
const postData = (label, extra = {}) => ({ slug: stamp + '-' + label, title: label, content: 'Synthetic test prose', ...extra })
const catalogData = (label, extra = {}) => ({ slug: stamp + '-' + label, title: label, ...extra })
const review = (userId, itemType, itemId, extra = {}) => ({
  userId, itemType, itemId, rating: 4, body: 'Synthetic approved review', verified: 'DOWNLOAD', status: 'APPROVED', ...extra,
})
const send = id => GET_club(new NextRequest('http://localhost/api/store/club?view=medals&userId=' + (users[0] ?? 0), {
  headers: id ? { 'x-test-account': String(id) } : {},
}))
const shelf = async id => {
  const response = await send(id)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  return response.json()
}
const earned = result => result.medals.filter(row => row.earned).map(row => row.id)

async function createMember() {
  const { id } = await db.user.create({ data: { email: stamp + users.length + '@example.invalid', passwordHash: 'synthetic' } })
  users.push(id)
  return id
}

async function main() {
  const originals = await db.setting.findMany({ where: { key: { in: settingsKeys } } })
  try {
    await section('store', true)
    await section('community', true)
    await section('businesses', true)
    await section('prompt-master', true)
    await section('forms', true)
    await section('hosting', true)
    await section('membership', true)
    await section('games', true)
    await section('software', true)
    await section('cinema', true)
    await section('mobocom-pay', true)
    await setting('storeEnabled', true)
    await setting('store.loyalty.v1', { enabled: true })
    const member = await createMember()
    const other = await createMember()
    const anonymous = await send(0)
    assert.equal(anonymous.status, 401)
    assert.equal(anonymous.headers.get('cache-control'), 'private, no-store')
    const empty = await shelf(member)
    assert.deepEqual(empty.medals.map(row => row.id), ['store', 'journal', 'cinema', 'music', 'games', 'software', 'forum', 'community', 'businesses', 'prompt-master', 'forms', 'hosting', 'membership', 'studios', 'celebrities', 'mobocom-pay'])
    assert.deepEqual(earned(empty), [])

    const merchant = await db.payMerchant.create({ data: {
      id: randomUUID(), userId: member, name: 'Synthetic private merchant', website: 'https://fixture.example.invalid',
    } })
    try {
      const merchantMedal = async account => (await shelf(account)).medals.find(row => row.id === 'mobocom-pay')
      assert.deepEqual(await merchantMedal(member), { id: 'mobocom-pay', earned: false })
      await db.payMerchant.update({ where: { id: merchant.id }, data: { status: 'ACTIVE' } })
      assert.deepEqual(await merchantMedal(member), { id: 'mobocom-pay', earned: true })
      assert.deepEqual(await merchantMedal(other), { id: 'mobocom-pay', earned: false })
      assert.doesNotMatch(JSON.stringify(await shelf(member)), /Synthetic private merchant|fixture\.example\.invalid/)
      await section('mobocom-pay', false)
      assert.equal(await merchantMedal(member), undefined)
      await section('mobocom-pay', true)
      const state = await loadMaintenance()
      await setting(maintenanceKey, { ...state, 'mobocom-pay': { ...state['mobocom-pay'], enabled: true } })
      await loadMaintenance(true)
      assert.equal(await merchantMedal(member), undefined)
      await setting(maintenanceKey, state)
      await loadMaintenance(true)
      assert.equal((await merchantMedal(member)).earned, true)
      await db.payMerchant.update({ where: { id: merchant.id }, data: { status: 'SUSPENDED' } })
      assert.equal((await merchantMedal(member)).earned, false)
      assert.equal(await db.payPayment.count({ where: { merchantId: merchant.id } }), 0)
      assert.equal(await db.loyaltyEntry.count({ where: { userId: member } }), 0)
    } finally {
      await db.payMerchant.delete({ where: { id: merchant.id } })
    }

    const now = Date.now()
    const day = offset => new Date(now + offset * 86_400_000)
    const vip = await db.userMembership.create({ data: {
      userId: member, source: 'ADMIN', startsAt: day(1), endsAt: day(2), dedupeKey: stamp + '-vip',
      note: 'Synthetic private VIP grant',
    } })
    try {
      const membershipMedal = async account => (await shelf(account)).medals.find(row => row.id === 'membership')
      assert.deepEqual(await membershipMedal(member), { id: 'membership', earned: false })
      await db.userMembership.update({ where: { id: vip.id }, data: { startsAt: day(-1) } })
      assert.deepEqual(await membershipMedal(member), { id: 'membership', earned: true })
      assert.deepEqual(await membershipMedal(other), { id: 'membership', earned: false })
      assert.doesNotMatch(JSON.stringify(await shelf(member)), /Synthetic private VIP grant/)
      await section('membership', false)
      assert.equal(await membershipMedal(member), undefined)
      await section('membership', true)
      assert.equal((await membershipMedal(member)).earned, true)
      await db.userMembership.update({ where: { id: vip.id }, data: { revokedAt: day(0) } })
      assert.equal((await membershipMedal(member)).earned, false)
      await db.userMembership.update({ where: { id: vip.id }, data: { revokedAt: null, endsAt: day(-0.5) } })
      assert.equal((await membershipMedal(member)).earned, false)
    } finally {
      await db.userMembership.delete({ where: { id: vip.id } })
    }

    const cloud = await db.hostingProduct.create({ data: { slug: stamp + '-cloud', name: 'Synthetic private cloud plan', kind: 'VPS' } })
    try {
      const service = await db.hostingService.create({ data: {
        productId: cloud.id, userId: member, cycle: 'MONTH', priceMinor: 500n, label: 'Synthetic private cloud service',
      } })
      const cloudMedal = async account => (await shelf(account)).medals.find(row => row.id === 'hosting')
      assert.deepEqual(await cloudMedal(member), { id: 'hosting', earned: false })
      const startedAt = new Date()
      const nextDueAt = new Date(startedAt.getTime() + 30 * 86_400_000)
      await db.hostingService.update({ where: { id: service.id }, data: { status: 'ACTIVE', startedAt, nextDueAt } })
      assert.deepEqual(await cloudMedal(member), { id: 'hosting', earned: true })
      assert.deepEqual(await cloudMedal(other), { id: 'hosting', earned: false })
      assert.doesNotMatch(JSON.stringify(await shelf(member)), /Synthetic private cloud/)
      await section('hosting', false)
      assert.equal(await cloudMedal(member), undefined)
      await section('hosting', true)
      assert.equal((await cloudMedal(member)).earned, true)
      await db.hostingService.update({ where: { id: service.id }, data: { status: 'SUSPENDED', suspendedAt: new Date() } })
      assert.equal((await cloudMedal(member)).earned, false)
    } finally {
      await db.hostingService.deleteMany({ where: { productId: cloud.id, userId: member } })
      await db.hostingProduct.delete({ where: { id: cloud.id } })
    }

    const form = await db.siteForm.create({ data: { slug: stamp + '-form', title: 'Synthetic public form', published: true } })
    const draftForm = await db.siteForm.create({ data: { slug: stamp + '-draft-form', title: 'Synthetic draft form' } })
    const answer = { userId: member, formId: form.id, data: '{"note":"Private form fixture"}' }
    await db.formSubmission.createMany({ data: [
      { ...answer, status: 'SPAM' },
      { ...answer, stage: 'REJECTED' },
      { ...answer, source: 'STAFF' },
      { ...answer, payStatus: 'UNPAID', amountMinor: 100n, currency: 'IRT' },
      { ...answer, formId: draftForm.id },
    ] })
    const hasFormMedal = async id => earned(await shelf(id)).includes('forms')
    assert.equal(await hasFormMedal(member), false)
    const submitted = await db.formSubmission.create({ data: answer })
    assert.equal(await hasFormMedal(member), true)
    assert.equal(await hasFormMedal(other), false)
    assert.doesNotMatch(JSON.stringify(await shelf(member)), /Private form fixture|Synthetic public form/)
    await section('forms', false)
    assert.ok(!(await shelf(member)).medals.some(row => row.id === 'forms'))
    await section('forms', true)
    await db.siteForm.update({ where: { id: form.id }, data: { published: false } })
    assert.equal(await hasFormMedal(member), false)
    await db.siteForm.update({ where: { id: form.id }, data: { published: true } })
    assert.equal(await hasFormMedal(member), true)
    await db.formSubmission.update({ where: { id: submitted.id }, data: { status: 'SPAM' } })
    assert.equal(await hasFormMedal(member), false)

    const prompt = await db.promptGeneration.create({ data: {
      userId: member, title: 'Private fixture title', kind: 'TEXT', input: '{}', output: 'Private fixture output',
    } })
    const hasPromptMedal = async id => earned(await shelf(id)).includes('prompt-master')
    assert.equal(await hasPromptMedal(member), false)
    await db.promptGeneration.update({ where: { id: prompt.id }, data: { pinned: true } })
    assert.equal(await hasPromptMedal(member), true)
    assert.equal(await hasPromptMedal(other), false)
    assert.doesNotMatch(JSON.stringify(await shelf(member)), /Private fixture/)
    await section('prompt-master', false)
    assert.ok(!(await shelf(member)).medals.some(row => row.id === 'prompt-master'))
    await section('prompt-master', true)
    await setting(maintenanceKey, { prompts: { enabled: true, message: 'Fixture maintenance' } })
    await loadMaintenance(true)
    assert.ok(!(await shelf(member)).medals.some(row => row.id === 'prompt-master'))
    await setting(maintenanceKey, {})
    await loadMaintenance(true)
    assert.equal(await hasPromptMedal(member), true)
    await db.promptGeneration.update({ where: { id: prompt.id }, data: { pinned: false } })
    assert.equal(await hasPromptMedal(member), false)

    const publicPost = await db.post.create({ data: postData('published') })
    const timedPost = await db.post.create({ data: postData('future', { publishedAt: new Date('2099-01-01T00:00:00Z') }) })
    const restrictedPost = await db.post.create({ data: postData('restricted', { audienceGroups: '["fixture"]' }) })
    const membersPost = await db.post.create({ data: postData('members', { access: 'MEMBERS' }) })
    const journalComment = await db.postComment.create({ data: { userId: member, postId: publicPost.id, body: 'Comment awaiting moderation', status: 'PENDING' } })
    await db.postComment.createMany({ data: [timedPost.id, restrictedPost.id, membersPost.id].map(postId => ({ userId: member, postId, body: 'Approved on a hidden post', status: 'APPROVED' })) })

    const artist = await db.musicArtist.create({ data: { slug: stamp + '-artist', name: 'Synthetic artist' } })
    const hiddenAlbum = await db.musicAlbum.create({ data: catalogData('restricted-album', { artistId: artist.id, audienceGroups: '["fixture"]' }) })
    const hiddenTrack = await db.musicTrack.create({ data: catalogData('restricted-track', { artistId: artist.id, albumId: hiddenAlbum.id }) })
    const track = await db.musicTrack.create({ data: catalogData('track', { artistId: artist.id }) })
    const movie = await db.cinemaTitle.create({ data: catalogData('movie') })
    const membersMovie = await db.cinemaTitle.create({ data: catalogData('members-movie', { access: 'MEMBERS' }) })
    const game = await db.gameTitle.create({ data: catalogData('game') })
    const software = await db.softwareTitle.create({ data: catalogData('software') })
    const studio = await db.studio.create({ data: { name: stamp + '-studio', normalizedName: stamp + '-studio' } })
    const person = await db.cinemaPerson.create({ data: { name: stamp + '-person', normalizedName: stamp + '-person' } })
    await db.gameTitle.update({ where: { id: game.id }, data: { developerStudioId: studio.id } })
    await db.cinemaCredit.create({ data: { titleId: movie.id, personId: person.id, role: 'CAST' } })
    const { setFavorite } = load('src/modules/reviews/server/reviews.ts')
    const studioRef = { type: 'studio', id: studio.id }
    const artistRef = { type: 'artist', id: artist.id }
    const medal = async (id, name) => (await shelf(id)).medals.find(row => row.id === name)
    await setFavorite(member, studioRef, { on: true })
    await setFavorite(member, artistRef, { on: true })
    assert.equal((await medal(member, 'studios')).earned, true)
    assert.equal((await medal(member, 'celebrities')).earned, true)
    assert.equal((await medal(other, 'studios')).earned, false)
    assert.equal((await medal(other, 'celebrities')).earned, false)
    await db.gameTitle.update({ where: { id: game.id }, data: { audienceGroups: '["fixture"]' } })
    assert.equal((await medal(member, 'studios')).earned, false)
    await db.gameTitle.update({ where: { id: game.id }, data: { audienceGroups: '' } })
    await section('games', false)
    assert.equal((await medal(member, 'studios')).earned, false)
    await section('software', false)
    assert.equal(await medal(member, 'studios'), undefined)
    await section('games', true)
    await section('software', true)
    assert.equal((await medal(member, 'studios')).earned, true)
    const state = await loadMaintenance()
    await setting(maintenanceKey, { ...state, games: { ...state.games, enabled: true } })
    await loadMaintenance(true)
    assert.equal((await medal(member, 'studios')).earned, false)
    await setting(maintenanceKey, state)
    await loadMaintenance(true)
    await setFavorite(member, studioRef, { on: false })
    await setFavorite(member, artistRef, { on: false })
    assert.equal((await medal(member, 'studios')).earned, false)
    assert.equal((await medal(member, 'celebrities')).earned, false)
    const personRef = { type: 'person', id: person.id }
    await setFavorite(member, personRef, { on: true })
    assert.equal((await medal(member, 'celebrities')).earned, true)
    await section('cinema', false)
    assert.equal((await medal(member, 'celebrities')).earned, false)
    await section('cinema', true)
    await setFavorite(member, personRef, { on: false })
    await db.itemReview.createMany({ data: [
      review(member, 'track', hiddenTrack.id, { verified: 'LISTEN' }),
      review(member, 'title', movie.id, { status: 'REJECTED', verified: 'WATCH' }),
      review(member, 'title', membersMovie.id, { verified: 'WATCH' }),
      review(other, 'title', movie.id, { verified: 'WATCH' }),
      review(member, 'game', game.id, { verified: '' }),
      review(member, 'software', software.id, { body: '' }),
    ] })
    await db.cinemaTitle.createMany({ data: Array.from({ length: 51 }, (_, i) => catalogData('hidden-' + i, { status: 'DRAFT' })) })
    const hiddenMovies = await db.cinemaTitle.findMany({ where: { slug: { startsWith: stamp + '-hidden-' } }, select: { id: true } })
    await db.itemReview.createMany({ data: hiddenMovies.map(({ id }) => review(member, 'title', id)) })
    const disabledBadge = await db.forumBadge.create({ data: { slug: stamp + '-off', name: 'Disabled fixture', enabled: false } })
    const activeBadge = await db.forumBadge.create({ data: { slug: stamp + '-on', name: 'Active fixture' } })
    await db.forumUserBadge.create({ data: { userId: member, badgeId: disabledBadge.id } })
    await db.userProfile.create({ data: { userId: member, username: stamp, privacy: '{"profile":"PUBLIC"}' } })
    await db.communityPost.createMany({ data: [
      { authorId: member, content: 'Followers-only fixture', visibility: 'FOLLOWERS' },
      { authorId: member, content: 'Hidden fixture', status: 'HIDDEN' },
    ] })
    assert.deepEqual(earned(await shelf(member)), [])
    assert.deepEqual(earned(await shelf(other)), ['cinema'])

    await db.postComment.update({ where: { id: journalComment.id }, data: { status: 'APPROVED' } })
    await db.forumUserBadge.create({ data: { userId: member, badgeId: activeBadge.id } })
    const communityPost = await db.communityPost.create({ data: { authorId: member, content: 'Public community fixture' } })
    assert.ok(earned(await shelf(member)).includes('community'))
    await db.userProfile.update({ where: { userId: member }, data: { privacy: '{"profile":"FOLLOWERS"}' } })
    assert.ok(!earned(await shelf(member)).includes('community'))
    await db.userProfile.update({ where: { userId: member }, data: { privacy: '{"profile":"PUBLIC"}' } })
    await section('community', false)
    assert.ok(!(await shelf(member)).medals.some(row => row.id === 'community'))
    await section('community', true)
    const series = await db.cinemaTitle.create({ data: catalogData('series', { kind: 'SERIES' }) })
    await db.itemReview.createMany({ data: [
      review(member, 'title', series.id, { verified: 'WATCH' }),
      review(member, 'track', track.id, { verified: 'LISTEN' }),
    ] })
    await db.itemReview.updateMany({ where: { userId: member, itemType: 'game' }, data: { verified: 'DOWNLOAD' } })
    await db.itemReview.updateMany({ where: { userId: member, itemType: 'software' }, data: { body: 'Approved review' } })
    const order = await db.order.create({
      data: { userId: member, status: 'PAID', totalAmount: 100, totalMinor: 100n, currency: 'IRT',
        invoice: { create: { number: stamp, userId: member, status: 'PAID', totalMinor: 100n, currency: 'IRT', paidAt: new Date() } } },
      include: { invoice: true },
    })
    orders.push(order.id)
    invoices.push(order.invoice.id)
    const external = await db.businessProfile.create({ data: { slug: stamp + '-business', name: 'External business', status: 'PUBLISHED',
      domain: stamp + '.example.invalid', website: 'https://' + stamp + '.example.invalid' } })
    const authorReview = await db.itemReview.create({ data: review(member, 'business', external.id, { status: 'PENDING', verified: '' }) })
    const businessMedal = async id => earned(await shelf(id)).includes('businesses')
    assert.equal(await businessMedal(member), false)
    await db.itemReview.update({ where: { id: authorReview.id }, data: { status: 'APPROVED' } })
    assert.equal(await businessMedal(member), true)
    assert.equal(await businessMedal(other), false)
    await db.businessProfile.update({ where: { id: external.id }, data: { status: 'DRAFT' } })
    assert.equal(await businessMedal(member), false)
    const seller = await db.seller.create({ data: { userId: other, slug: stamp + '-seller', shopName: 'Fixture seller', status: 'ACTIVE' } })
    await db.businessProfile.create({ data: { slug: stamp + '-seller-profile', name: 'Seller business', kind: 'SELLER', status: 'PUBLISHED', sellerId: seller.id } })
    const sellerReview = await db.sellerReview.create({ data: { sellerId: seller.id, userId: member, orderId: order.id, rating: 4, body: '   ', status: 'APPROVED' } })
    assert.equal(await businessMedal(member), false)
    await db.sellerReview.update({ where: { id: sellerReview.id }, data: { body: 'Approved buying experience' } })
    assert.equal(await businessMedal(member), true)
    await db.seller.update({ where: { id: seller.id }, data: { status: 'SUSPENDED' } })
    assert.equal(await businessMedal(member), false)
    await db.seller.update({ where: { id: seller.id }, data: { status: 'ACTIVE' } })
    await section('businesses', false)
    assert.ok(!(await shelf(member)).medals.some(row => row.id === 'businesses'))
    await section('businesses', true)
    await db.loyaltyEntry.create({ data: { userId: member, orderId: order.id, kind: 'EARN_ORDER', points: 5, idempotencyKey: stamp + '-earn' } })
    const together = await Promise.all([shelf(member), shelf(member), shelf(other)])
    assert.deepEqual(earned(together[0]), empty.medals.map(row => row.id).filter(id => !['prompt-master', 'forms', 'hosting', 'membership', 'studios', 'celebrities', 'mobocom-pay'].includes(id)))
    assert.deepEqual(together[0], together[1])
    assert.deepEqual(earned(together[2]), ['cinema'])
    assert.deepEqual(Object.keys(together[0].medals[0]).sort(), ['earned', 'id'])

    await section('music', false)
    assert.ok(!(await shelf(member)).medals.some(row => row.id === 'music'))
    await section('music', true)
    await setting(maintenanceKey, { games: { enabled: true, message: 'Fixture maintenance' } })
    await loadMaintenance(true)
    assert.ok(!(await shelf(member)).medals.some(row => row.id === 'games'))
    await setting(maintenanceKey, {})
    await loadMaintenance(true)
    await section('reviews', false)
    assert.deepEqual(earned(await shelf(member)), ['store', 'journal', 'forum', 'community'])
    await section('reviews', true)
    await db.loyaltyEntry.create({ data: { userId: member, orderId: order.id, kind: 'REVERSE_ORDER', points: -5, idempotencyKey: stamp + '-reverse' } })
    await db.forumBadge.update({ where: { id: activeBadge.id }, data: { enabled: false } })
    await db.post.update({ where: { id: publicPost.id }, data: { status: 'DRAFT' } })
    await db.communityPost.update({ where: { id: communityPost.id }, data: { status: 'HIDDEN' } })
    await db.sellerReview.update({ where: { id: sellerReview.id }, data: { status: 'HIDDEN' } })
    assert.deepEqual(earned(await shelf(member)), ['cinema', 'music', 'games', 'software'])
    await setting('store.loyalty.v1', { enabled: false })
    assert.deepEqual(await shelf(member), { enabled: false, medals: [] })
    await section('store', false)
    await setting('storeEnabled', false)
    assert.equal((await send(member)).status, 404)
    assert.equal(await db.loyaltyEntry.count({ where: { userId: { in: users } } }), 2)
    assert.equal(await db.loyaltyAccount.count({ where: { userId: { in: users } } }), 0)
    console.log('Sixteen club medals, including public studios and artists, Cloud, current VIP periods and active Pay merchant accounts, member isolation and no rewards writes passed.')
  } finally {
    await db.sellerReview.deleteMany({ where: { userId: { in: users }, orderId: { in: orders } } })
    await db.businessProfile.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.seller.deleteMany({ where: { slug: stamp + '-seller', userId: { in: users } } })
    await db.loyaltyEntry.deleteMany({ where: { userId: { in: users } } })
    await db.order.deleteMany({ where: { id: { in: orders } } })
    await db.invoice.deleteMany({ where: { id: { in: invoices } } })
    await db.siteForm.deleteMany({ where: { slug: { in: [stamp + '-form', stamp + '-draft-form'] } } })
    await db.user.deleteMany({ where: { id: { in: users } } })
    for (const model of ['post', 'forumBadge', 'musicArtist', 'gameTitle', 'softwareTitle', 'cinemaTitle']) {
      await db[model].deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    }
    await db.studio.deleteMany({ where: { normalizedName: stamp + '-studio' } })
    await db.cinemaPerson.deleteMany({ where: { normalizedName: stamp + '-person' } })
    for (const key of settingsKeys) {
      const original = originals.find(row => row.key === key)
      if (original) await db.setting.update({ where: { key }, data: { value: original.value } })
      else await db.setting.deleteMany({ where: { key } })
    }
    await db.$disconnect()
  }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
