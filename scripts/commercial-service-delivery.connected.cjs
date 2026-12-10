const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
assert.notEqual(process.getuid?.(), 0)
const db = new PrismaClient()
const stamp = 'delivery-' + randomUUID().slice(0, 8)
const email = stamp + '@example.invalid'
const allowed = {
  admin: ['cms.pages', 'orders.manage', 'cms.products', 'downloads.manage'],
  handler: ['forms.handle'],
  catalog: ['cms.products'],
}
let operatorId = 0
let networkCalls = 0
let jobCalls = 0
const permissions = req => allowed[req.headers.get('x-fixture-role')] || []
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  react: { ...require('react'), cache: fn => fn },
  '@/extensions/server/modules': { isModuleEnabled: async () => true },
  '@/modules/identity/server/access': { requirePerm: async (req, permission) => permissions(req).includes(permission) ? { id: operatorId } : null },
  '@/modules/identity/server/admin-guard': {
    adminGuard: async (req, module, required) => module === 'download-guard' && required.some(permission => permissions(req).includes(permission))
      ? { admin: { id: operatorId } } : { response: Response.json({}, { status: 403 }) },
  },
  '@/modules/downloads/server/remote': { probePublicFile: async () => { networkCalls++; throw Error('unexpected network') } },
  '@/modules/operations/server/enqueue': { enqueue: async () => { jobCalls++; throw Error('unexpected job') } },
})
const services = load('src/modules/site/server/http/admin/services/route.ts').GET
const reports = load('src/modules/downloads/server/http/routes.ts').GET
const health = load('src/modules/downloads/server/health/http.ts').GET
const { visibleFormServices, visibleStoreServices } = load('src/modules/site/domain/service-list.ts')
const { minorToNumber } = load('src/shared/money/index.ts')
const request = (query, role = 'admin') => new NextRequest('http://localhost/?' + new URLSearchParams(query), {
  headers: { 'x-fixture-role': role },
})
async function get(route, query, role) {
  const result = await route(request(query, role))
  assert.equal(result.status, 200, await result.clone().text())
  return result.json()
}
const fa = n => String(n).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[+digit])
const ids = { order: [], link: [], product: [] }

async function serviceFixtures() {
  const related = await db.siteForm.create({ data: {
    slug: stamp + '-main', title: stamp + ' form', published: true,
    settings: JSON.stringify({ service: true, handlers: [operatorId], payment: { enabled: true } }),
  } })
  const foreign = await db.siteForm.create({ data: { slug: stamp + '-draft', title: stamp + ' draft', settings: '{"service":true}' } })
  await db.formSubmission.createMany({ data: [
    { formId: related.id, data: '{}', stage: 'OPEN', payStatus: 'PAID', amountMinor: 100n },
    { formId: related.id, data: '{}', stage: 'IN_PROGRESS', payStatus: 'PAID', amountMinor: 100n },
    { formId: related.id, data: '{}', stage: 'OPEN', payStatus: 'UNPAID', amountMinor: 100n },
    { formId: related.id, data: '{}', stage: 'OPEN', status: 'SPAM' },
  ] })
  const price = 99999n
  for (const [label, active, openAmount] of [['one', true, true], ['two', false, false]]) {
    const product = await db.product.create({ data: { slug: stamp + '-' + label, name: stamp + ' ' + label, kind: 'VIRTUAL', isService: true, active, openAmount, priceMinor: price, currency: 'IRT' } })
    ids.product.push(product.id)
  }
  for (const [status, delivery] of [['PAID', 'PENDING'], ['PAID', 'DELIVERED'], ['PENDING', 'PENDING']]) {
    const order = await db.order.create({ data: {
      userId: operatorId, status, productId: ids.product[0], totalMinor: price, totalAmount: Number(price), currency: 'IRT',
      productDelivery: { create: { status: delivery } },
    } })
    ids.order.push(order.id)
    await db.orderLine.create({ data: { orderId: order.id, productId: ids.product[0], kind: 'VIRTUAL', name: stamp, totalMinor: price, currency: 'IRT' } })
  }

  const admin = await get(services, {})
  const form = admin.forms.find(row => row.id === related.id)
  assert.deepEqual(form.work, { OPEN: 1, IN_PROGRESS: 1, DONE: 0, REJECTED: 0, UNPAID: 1 })
  const formFilters = { q: '#' + fa(form.id), visibility: 'active', pricing: 'paid', work: 'waiting', sort: 'waiting' }
  assert.equal(visibleFormServices(admin.forms, formFilters)[0], form)
  assert.deepEqual(visibleFormServices(admin.forms, { ...formFilters, q: stamp, pricing: 'free', visibility: 'inactive', work: 'clear' }).map(row => row.id), [foreign.id])
  const handler = await get(services, {}, 'handler')
  assert.deepEqual(handler.forms.map(row => row.id), [related.id])
  assert.deepEqual(handler.products, [])
  assert.deepEqual((await get(services, {}, 'catalog')).forms, [])
  const product = admin.products.find(row => row.id === ids.product[0])
  assert.deepEqual([product.price, product.waiting, product.delivered], [minorToNumber(price, 'IRT'), 1, 1])
  const productFilters = { q: stamp.toUpperCase(), visibility: 'active', pricing: 'open', work: 'waiting', sort: 'waiting' }
  assert.equal(visibleStoreServices(admin.products, productFilters)[0], product)
  assert.deepEqual(visibleStoreServices(admin.products, { ...productFilters, visibility: 'inactive', pricing: 'fixed', work: 'clear' }).map(row => row.id), [ids.product[1]])
  assert.equal(await db.order.count({ where: { id: { in: ids.order }, status: 'PAID', totalMinor: price } }), 2)
  console.log('Forms and store: scopes, combined filters, service queue stages and canonical price unchanged')
}

async function downloadFixtures() {
  const now = new Date()
  await db.gameTitle.create({ data: { slug: stamp, title: stamp, status: 'PUBLISHED', publishedAt: now } })
  const game = await db.gameTitle.findUniqueOrThrow({ where: { slug: stamp } })
  for (let i = 0; i < 21; i++) {
    const link = await db.mediaLink.create({ data: {
      label: stamp + (i === 0 ? ' %_' : ' ' + i), ownerType: 'game', ownerId: game.id, disabled: i === 1,
      url: 'https://files.example.invalid/sample.bin',
    } })
    ids.link.push(link.id)
  }
  const row = (index, reason, status = 'OPEN', at = now) => ({ linkId: ids.link[index], reason, status, createdAt: at, visitor: stamp })
  await db.linkReport.createMany({ data: [
    ...ids.link.map((_, i) => row(i, 'BROKEN')),
    ...Array.from({ length: 6 }, () => row(0, 'BROKEN')),
    row(0, 'PASSWORD'), row(0, 'BROKEN', 'FIXED'), row(1, 'BROKEN', 'OPEN', new Date(+now + 5)),
  ] })
  const query = { view: 'reports', q: stamp, reason: 'BROKEN', section: 'games' }
  const first = await get(reports, { ...query, limit: 'all' })
  const last = await get(reports, { ...query, page: 900 })
  assert.deepEqual([first.total, first.pages, first.queue.length, last.page, last.queue.length], [21, 2, 20, 2, 1])
  assert.equal(new Set([...first.queue, ...last.queue].map(entry => entry.link.id)).size, 21)
  assert.deepEqual([first.queue[0].link.id, first.queue[0].count, first.queue[0].reports.length], [ids.link[0], 7, 6])
  assert.equal('url' in first.queue[0].link, false)
  assert.equal('userId' in first.queue[0].reports[0], false)
  assert.equal(first.queue[0].owner.title, game.title)
  const exact = await get(reports, { ...query, q: '#' + fa(ids.link[0]), reason: 'PASSWORD', state: 'active' })
  assert.deepEqual(exact.queue.map(entry => [entry.link.id, entry.count]), [[ids.link[0], 1]])
  assert.equal((await get(reports, { ...query, q: '%_' })).queue[0].link.id, ids.link[0])
  assert.equal((await get(reports, { ...query, state: 'disabled', sort: 'recent' })).queue[0].link.id, ids.link[1])
  assert.equal((await get(reports, { ...query, sort: 'recent' })).queue[0].link.id, ids.link[1])
  assert.equal((await get(reports, { ...query, section: 'cinema' })).total, 0)
  const old = await get(reports, {})
  assert.equal(old.queue.find(entry => entry.link.id === ids.link[0]).reports.length, 8)
  console.log('Reports: all open groups, exact literal filters, stable bounded pages and separate legacy projection passed')

  await db.downloadLinkHealth.createMany({ data: ids.link.map((linkId, i) => ({
    sourceKey: 'link:' + linkId, linkId, sourceHash: stamp, status: i < 2 ? 'FAILED' : 'PENDING',
    failureCount: i === 0 ? 2 : i === 1 ? 1 : 0, checkedAt: i < 2 ? now : null,
    nextCheckAt: new Date(+now + (i === 2 ? 300_000 : -300_000)),
  })) })
  const artist = await db.musicArtist.create({ data: { slug: stamp, name: stamp } })
  const track = await db.musicTrack.create({ data: { slug: stamp, title: stamp, status: 'PUBLISHED', publishedAt: now, artistId: artist.id, audioUrl: 'https://files.example.invalid/music.mp3' } })
  await db.downloadLinkHealth.create({ data: { sourceKey: 'track:' + track.id + ':normal', trackId: track.id, quality: 'normal', sourceHash: stamp, status: 'FAILED', failureCount: 3, checkedAt: now, nextCheckAt: now } })
  const observation = { view: 'observations', status: 'FAILED', source: 'link', timing: 'due', failures: 'repeat', sort: 'due' }
  const failed = await get(health, observation)
  assert.deepEqual(failed.links.map(item => /link:(\d+)/.exec(item.sourceKey)[1]), [String(ids.link[0])])
  assert.equal(failed.links[0].title, game.title)
  assert.equal('sourceHash' in failed.links[0], false)
  assert.deepEqual((await get(health, { ...observation, source: 'track' })).links.map(item => item.failureCount), [3])
  assert.equal((await get(health, { view: 'observations', source: 'link', timing: 'never' })).total, 19)
  assert.equal((await get(health, { view: 'observations', source: 'link', timing: 'upcoming' })).total, 1)
  const page = await get(health, { view: 'observations', source: 'link', sort: 'due', page: 99 })
  assert.deepEqual([page.total, page.page, page.pages, page.links[0].sourceKey], [21, 2, 2, 'link:' + ids.link[2]])
  assert.equal('links' in await get(health, { view: 'settings' }), false)
  assert.equal((await get(health, {})).links.length, 22)
  assert.deepEqual([networkCalls, jobCalls], [0, 0])
  assert.equal(await db.linkReport.count({ where: { linkId: ids.link[0], status: 'OPEN' } }), 8)
  console.log('Health: due and never checked, consecutive failures, source, paging and zero probes/jobs passed')
}

async function main() {
  try {
    operatorId = (await db.user.create({ data: { email, role: 'ADMIN', passwordHash: 'synthetic' } })).id
    await serviceFixtures()
    await downloadFixtures()
    for (const [route, query] of [[services, {}], [reports, { view: 'reports' }], [health, { view: 'observations' }]]) {
      assert.equal((await route(request(query, 'unassigned'))).status, 403)
    }
    assert.equal((await reports(request({ view: 'reports', page: 'invalid' }))).status, 400)
    assert.equal((await health(request({ view: 'observations', page: 'invalid' }))).status, 400)
  } finally {
    await db.order.deleteMany({ where: { id: { in: ids.order } } })
    await db.product.deleteMany({ where: { id: { in: ids.product } } })
    await db.siteForm.deleteMany({ where: { slug: { startsWith: stamp + '-' } } })
    await db.mediaLink.deleteMany({ where: { id: { in: ids.link } } })
    await db.gameTitle.deleteMany({ where: { slug: stamp } })
    await db.musicTrack.deleteMany({ where: { slug: stamp } })
    await db.musicArtist.deleteMany({ where: { slug: stamp } })
    await db.user.deleteMany({ where: { email } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
