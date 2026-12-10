const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
const db = new PrismaClient()
const load = require('./connected-source-loader.cjs')({
  'next-auth/jwt': { getToken: async ({ req }) => ({ uid: req.headers.get('x-fixture-user'), authAt: Date.now() }) },
  '@/platform/database/prisma': { db },
})
const stamp = 'growth-' + randomUUID().slice(0, 8)
const now = new Date()
const day = 86_400_000

async function main() {
  const { taggedAdLink, adCampaignTag } = load('src/modules/analytics/domain/store-campaign.ts')
  const origin = 'http://localhost:3000'
  assert.equal(new URL(taggedAdLink('/products?category=sample', origin, 100)).searchParams.get('utm_source'), 'mobocom-ads-link')
  assert.equal(new URL(taggedAdLink('/products', origin, 100, true)).searchParams.get('utm_source'), 'mobocom-ads')
  assert.equal(taggedAdLink('/%61dmin/orders', origin, 100), null)
  assert.equal(taggedAdLink('//example.invalid', origin, 100), null)

  const buyer = await db.user.create({ data: { email: stamp + '@example.invalid', passwordHash: '!', marketingOptIn: true } })
  const staff = await db.user.create({ data: { email: 'staff-' + stamp + '@example.invalid', passwordHash: '!', role: 'ADMIN' } })
  const actor = await load('src/modules/identity/server/access.ts').resolveCurrentUser(staff.id, Date.now())
  const req = new NextRequest(origin + '/api/admin/operations', { headers: { origin, 'x-fixture-user': String(staff.id) } })
  const product = await db.product.create({ data: { slug: stamp, name: stamp, kind: 'PHYSICAL', price: 1000, priceMinor: 1000n, currency: 'IRT' } })
  const secondProduct = await db.product.create({ data: { slug: stamp + '-other', name: stamp + '-other', price: 100, priceMinor: 100n, currency: 'IRT' } })
  const campaign = await db.adCampaign.create({ data: { name: stamp } })
  const orders = []
  async function order(label, net, tag, status, updatedAt, deliveredAt) {
    const row = await db.order.create({ data: { productId: product.id, userId: buyer.id, assigneeId: staff.id, status: 'PAID',
      totalAmount: Number(net), totalMinor: net, currency: 'IRT', checkoutCampaign: tag,
      invoice: { create: { userId: buyer.id, number: stamp + label, totalMinor: net, currency: 'IRT', status: 'PAID', paidAt: now } },
      productDelivery: { create: { status, updatedAt, deliveredAt } },
      lines: { create: { productId: product.id, name: stamp, kind: 'PHYSICAL', totalMinor: net, unitCostMinor: 300n, currency: 'IRT' } },
    } })
    orders.push(row.id)
    return row
  }
  const stalled = await order('stalled', 1000n, adCampaignTag(campaign.id), 'PACKED', new Date(+now - 2 * day))
  const delivered = await order('delivered', 800n, adCampaignTag(campaign.id, false), 'DELIVERED', now, new Date(+now - 2 * day))
  const held = await order('held', 100n, null, 'DELIVERED', now, new Date(+now - 2 * day))
  const ticket = await db.ticket.create({ data: { userId: buyer.id, orderId: held.id, assignedToId: staff.id, subject: stamp, slaDueAt: new Date(+now + 30 * 60_000) } })
  await db.shipment.create({ data: { orderId: delivered.id, waybill: stamp, carrier: 'fixture', costMinor: 60n, currency: 'IRT' } })
  try {
    const ads = load('src/modules/ads/server/performance.ts')
    const utc = now.toISOString().slice(0, 10)
    await ads.saveCampaignSpend({ id: campaign.id, date: utc, currency: 'IRT', amount: '300', expected: null }, { req, actor }, now)
    await assert.rejects(() => ads.saveCampaignSpend({ id: campaign.id, date: utc, currency: 'IRT', amount: '700', expected: null }, { req, actor }, now), { status: 409 })
    const campaignReport = await ads.campaignPerformance(campaign.id, now)
    assert.deepEqual([campaignReport.placementOrders, campaignReport.linkOrders, campaignReport.rows[0].netMinor, campaignReport.rows[0].spendMinor], [1, 1, '1800', '300'])
    const { productMargins, storeDailySales } = load('src/modules/store/server/sales-ledger-report.ts')
    const from = new Date(+now - day)
    const margin = (await productMargins(from, now)).rows.find(row => row.productId === product.id)
    assert.deepEqual([margin.orders, margin.net, margin.knownGoodsCost, margin.knownShippingCost, margin.unknownShipping, margin.contribution], [3, '1900', '900', '60', 2, null])
    assert.deepEqual((await storeDailySales(from, now)).find(row => row.currency === 'IRT'), { currency: 'IRT', orders: 3, net: '1900' })
    await db.orderLine.create({ data: { orderId: held.id, name: secondProduct.name, productId: secondProduct.id, line: 1, totalMinor: 50n, unitCostMinor: null, currency: 'IRT', sellerStatus: 'CANCELLED' } })
    const mixed = (await productMargins(from, now)).rows.find(row => row.productId === null)
    assert.deepEqual([mixed.orders, mixed.net, mixed.contribution], [1, '100', null])
    const { reviewStoreDeliveryAttention } = load('src/modules/fulfillment/server/store-attention.ts')
    const reviewed = await reviewStoreDeliveryAttention(req, actor, stalled.id, new Date(+now - 2 * day), 'Synthetic internal finding')
    assert.equal((await db.orderEvent.findUniqueOrThrow({ where: { id: reviewed.eventId } })).visible, false)
    await assert.rejects(() => reviewStoreDeliveryAttention(req, actor, stalled.id, now, 'Stale synthetic finding'), { status: 409 })

    const { runSupportResponseNotices } = load('src/modules/support/server/response-notices.ts')
    const { runStoreNotices } = load('src/modules/fulfillment/server/store-notices.ts')
    assert.deepEqual(await runStoreNotices(now), { staff: 1, feedback: 1 })
    assert.deepEqual(await runStoreNotices(now), { staff: 0, feedback: 0 })
    assert.equal(await runSupportResponseNotices(now), 1)
    assert.equal(await runSupportResponseNotices(new Date(+now + 60 * 60_000)), 1)
    assert.equal(await runSupportResponseNotices(new Date(+now + 60 * 60_000)), 0)
    assert.equal(await db.userNotification.count({ where: { userId: buyer.id, kind: 'STORE_DELIVERY_FEEDBACK', href: `/dashboard/orders/${delivered.id}`, deliveryChannels: '-' } }), 1)
    assert.equal(await db.userNotification.count({ where: { userId: staff.id, href: `/admin/tickets/${ticket.id}`, deliveryChannels: '-' } }), 2)
    await db.ticket.update({ where: { id: ticket.id }, data: { status: 'CLOSED' } })
    await db.user.update({ where: { id: buyer.id }, data: { marketingOptIn: false } })
    assert.deepEqual(await runStoreNotices(now), { staff: 0, feedback: 0 })

    const opportunity = await db.crmOpportunity.create({ data: { userId: buyer.id, assigneeId: staff.id, stage: 'PROPOSAL', title: stamp } })
    await db.storeQuotation.create({ data: { userId: buyer.id, createdById: staff.id, title: stamp, token: stamp, subtotalMinor: 1000n, currency: 'IRT',
      orderId: stalled.id, expiresAt: new Date(+now + day), convertedAt: now, status: 'CONVERTED', lines: '[{}]', crmLink: { create: { opportunityId: opportunity.id, sharedAt: now } } } })
    const { updateOpportunity } = load('src/modules/livechat/server/crm-opportunities/write.ts')
    const followUpDay = load('src/shared/time/day.ts').tehranDay(now)
    const request = { id: opportunity.id, version: opportunity.version, paidResolution: true, reason: 'Confirmed with synthetic invoice', followUpDay }
    await updateOpportunity(req, actor, request)
    await assert.rejects(() => updateOpportunity(req, actor, request), { status: 409 })
    assert.equal((await db.crmOpportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).stage, 'WON')
    assert.equal(await db.crmFollowUp.count({ where: { userId: buyer.id, sourceKind: 'order', sourceId: stalled.id, dueDay: followUpDay } }), 1)

    const { builderPublicationHtml } = load('src/modules/site/server/builder-publication.ts')
    const markup = builderPublicationHtml({ mode: 'builder', sections: [{ columns: [{ widgets: [
      { type: 'image', props: { src: '/sample.png', alt: '" ><script>' } }, { type: 'button', props: { href: '/p/missing' } },
    ] }] }] }, {}, new Map())
    assert.ok(markup.includes('href="/p/missing"') && markup.includes('src="/sample.png"') && !markup.includes('<script>'))

    const demand = await db.contentDemand.create({ data: { section: 'store', title: stamp, normalizedTitle: stamp,
      supporters: { create: { userId: buyer.id, note: 'private fixture' } } } })
    await db.analyticsDimension.createMany({ data: [{ day: followUpDay, dim: 'search-empty', value: stamp, count: 4 },
      { day: followUpDay, dim: 'search-empty', value: 'private@example.invalid', count: 4 }] })
    const { demandPriority } = load('src/modules/analytics/server/demand-priority.ts')
    const priority = await demandPriority(req, 7, now)
    assert.deepEqual(priority.requests.find(row => row.id === demand.id), { id: demand.id, section: 'store', title: stamp, count: 1 })
    assert.ok(priority.searches.some(row => row.value === stamp) && !JSON.stringify(priority).includes('private'))
    const buyerRequest = new NextRequest(origin + '/api/admin/analytics', { headers: { 'x-fixture-user': String(buyer.id) } })
    assert.equal((await demandPriority(buyerRequest, 7, now)).canViewRequests, false)
    const { adminWorkdesk } = load('src/modules/reporting/server/workdesk.ts')
    const workdesk = await adminWorkdesk(req)
    assert.ok(['sales', 'delivery', 'response', 'journal'].every(key => workdesk.some(queue => queue.key === key && queue.available)))
    console.log('Commercial growth: campaign cohorts and spend CAS, net and unknown costs, staff and buyer notices, timeline, verified CRM sale, builder inspection, scoped demand and workdesk passed')
  } finally {
    await db.userNotification.deleteMany({ where: { userId: { in: [staff.id, buyer.id] } } })
    await db.contentDemandSupporter.deleteMany({ where: { userId: buyer.id } })
    await db.contentDemand.deleteMany({ where: { normalizedTitle: stamp } })
    await db.analyticsDimension.deleteMany({ where: { value: { in: [stamp, 'private@example.invalid'] } } })
    await db.setting.deleteMany({ where: { key: 'ads.performance.v1.' + campaign.id } })
    await db.adCampaign.deleteMany({ where: { id: campaign.id } })
    await db.ticket.deleteMany({ where: { userId: buyer.id } })
    await db.crmFollowUp.deleteMany({ where: { userId: buyer.id } })
    await db.crmOpportunityQuotation.deleteMany({ where: { quotation: { userId: buyer.id } } })
    await db.crmOpportunityTransition.deleteMany({ where: { opportunity: { userId: buyer.id } } })
    await db.crmOpportunity.deleteMany({ where: { userId: buyer.id } })
    await db.storeQuotation.deleteMany({ where: { userId: buyer.id } })
    await db.shipment.deleteMany({ where: { orderId: { in: orders } } })
    await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
    await db.order.deleteMany({ where: { id: { in: orders } } })
    await db.product.deleteMany({ where: { id: { in: [product.id, secondProduct.id] } } })
    await db.user.deleteMany({ where: { id: { in: [staff.id, buyer.id] } } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
