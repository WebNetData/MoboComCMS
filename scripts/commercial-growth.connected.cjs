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
const searchTitle = 'search-' + randomUUID().slice(0, 8).replace(/\d/g, 'x')
const now = new Date()
const day = 86_400_000
const noticeLeaseKeys = ['lease.jobs.store-operations-notices', 'lease.jobs.support-response-notices']

async function checkNoticeCron(origin) {
  const loadRoute = require('./connected-source-loader.cjs')({
    '@/platform/database/prisma': { db },
    '@/modules/fulfillment/server/worker': { runFulfillmentWorker: async limit => ({ payments: limit }) },
    '@/modules/content/server/jobs': { runEngagementJobs: async options => ({ indexed: options.full }) },
  })
  const savedSecret = process.env.INTERNAL_JOBS_SECRET
  const secret = randomUUID()
  process.env.INTERNAL_JOBS_SECRET = secret
  try {
    const fulfill = loadRoute('src/app/api/internal/fulfillment/run/route.ts').POST
    const engage = loadRoute('src/app/api/internal/engage/run/route.ts').POST
    const fulfillUrl = origin + '/api/internal/fulfillment/run?limit=7'
    const engageUrl = origin + '/api/internal/engage/run'
    const request = (url, token) => new NextRequest(url, { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {} })
    assert.equal((await fulfill(request(fulfillUrl))).status, 401)
    assert.equal((await engage(request(engageUrl, 'incorrect'))).status, 401)
    assert.equal(await db.setting.count({ where: { key: { in: noticeLeaseKeys } } }), 0)

    const responses = await Promise.all([fulfill(request(fulfillUrl, secret)), fulfill(request(fulfillUrl, secret))])
    assert.ok(responses.every(response => response.status === 200))
    const receipts = await Promise.all(responses.map(response => response.json()))
    assert.ok(receipts.every(result => result.payments === 7))
    assert.deepEqual(receipts.map(result => result.storeNotices.status).sort(), ['completed', 'leased'])
    assert.deepEqual(receipts.find(result => result.storeNotices.status === 'completed').storeNotices.result, { staff: 1, feedback: 1 })

    // The scheduler already owning this exact lease keeps cron out of its slot.
    const { acquireLease } = loadRoute('src/modules/settings/server.ts')
    assert.equal(await acquireLease('jobs.support-response-notices', 295_000), true)
    const skipped = await (await engage(request(engageUrl, secret))).json()
    assert.deepEqual(skipped, { indexed: true, supportNotices: { status: 'leased' } })
    await db.setting.update({ where: { key: noticeLeaseKeys[1] }, data: { value: new Date(0).toISOString() } })
    const next = await (await engage(request(engageUrl, secret))).json()
    assert.deepEqual(next, { indexed: true, supportNotices: { status: 'completed', result: 1 } })
  } finally {
    if (savedSecret === undefined) delete process.env.INTERNAL_JOBS_SECRET
    else process.env.INTERNAL_JOBS_SECRET = savedSecret
    await db.setting.deleteMany({ where: { key: { in: noticeLeaseKeys } } })
  }
}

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
    await db.adStatDaily.create({ data: { campaignId: campaign.id, creativeId: campaign.id, placementKey: stamp, day: utc, impressions: 12, clicks: 4 } })
    const weekly = await ads.campaignPerformance(campaign.id, now, 7)
    assert.deepEqual(weekly.daily, [{ day: utc, impressions: 12, clicks: 4 }])
    assert.equal(weekly.days, 7)
    assert.match(ads.performanceCsv(weekly), /"IRT",2,1800,300,1/)
    await ads.saveCampaignSpend({ id: campaign.id, date: utc, currency: 'IRT', amount: null, expected: '300' }, { req, actor }, now)
    assert.equal((await ads.campaignPerformance(campaign.id, now)).rows[0].spendMinor, null)
    await assert.rejects(() => ads.saveCampaignSpend({ id: campaign.id, date: utc, currency: 'IRT', amount: null, expected: '300' }, { req, actor }, now), { status: 409 })
    const { productMargins, storeDailySales } = load('src/modules/store/server/sales-ledger-report.ts')
    const from = new Date(+now - day)
    const margin = (await productMargins(from, now)).rows.find(row => row.productId === product.id)
    assert.deepEqual([margin.orders, margin.net, margin.knownGoodsCost, margin.knownShippingCost, margin.unknownShipping, margin.contribution], [3, '1900', '900', '60', 2, null])
    assert.deepEqual((await storeDailySales(from, now)).find(row => row.currency === 'IRT'), { currency: 'IRT', orders: 3, net: '1900' })
    await db.orderLine.create({ data: { orderId: held.id, name: secondProduct.name, productId: secondProduct.id, line: 1, totalMinor: 50n, unitCostMinor: null, currency: 'IRT', sellerStatus: 'CANCELLED' } })
    const mixed = (await productMargins(from, now)).rows.find(row => row.productId === null)
    assert.deepEqual([mixed.orders, mixed.net, mixed.contribution], [1, '100', null])
    const bySku={query:'',currency:'IRT',sort:'net',page:1,bySku:true}
    const missingSku=await productMargins(from,now,bySku)
    assert.equal(missingSku.rows.find(row=>row.productId===null).net,'100')
    await db.orderLine.create({data:{orderId:delivered.id,productId:secondProduct.id,name:'other',sku:stamp+'-sku',line:2,totalMinor:75n,unitCostMinor:15n,currency:'IRT'}})
    const allocated=await productMargins(from,now,bySku)
    assert.equal(allocated.rows.reduce((sum,r)=>sum+BigInt(r.net),0n),1900n)
    const sku=allocated.rows.find(r=>r.sku===stamp+'-sku')
    assert(BigInt(sku.net)>0n)
    assert.equal(sku.knownGoodsCost,'15')
    assert.deepEqual((await productMargins(from,now,{...bySku,query:stamp+'-sku'})).rows,[sku])
    await db.orderLine.deleteMany({where:{orderId:delivered.id,sku:stamp+'-sku'}})
    const filteredMargins = await productMargins(from, now, { query: String(product.id), currency: 'IRT', sort: 'net', page: 1 })
    assert.deepEqual(filteredMargins.rows.map(row => row.productId), [product.id])
    assert.equal((await productMargins(from, now, { query: stamp, currency: 'USD', sort: 'unknown', page: 2 })).rows.length, 0)
    const { productMarginCsv } = load('src/modules/store/server/sales-ledger-report.ts')
    assert.match(productMarginCsv({ ...filteredMargins, rows: [{ ...filteredMargins.rows[0], name: '=3+4' }] }), /"'=3\+4"/)
    const { reviewStoreDeliveryAttention, listStoreDeliveryAttention } = load('src/modules/fulfillment/server/store-attention.ts')
    const reviewed = await reviewStoreDeliveryAttention(req, actor, stalled.id, new Date(+now - 2 * day), 'Synthetic internal finding')
    assert.equal((await db.orderEvent.findUniqueOrThrow({ where: { id: reviewed.eventId } })).visible, false)
    await assert.rejects(() => reviewStoreDeliveryAttention(req, actor, stalled.id, now, 'Stale synthetic finding'), { status: 409 })
    await db.orderEvent.create({ data: { orderId: stalled.id, status: 'NOTE', note: 'نتیجهٔ پیگیری تحویل — Ordinary private note', visible: false } })
    const exact = { orderId: stalled.id, stage: 'PACKED', owner: 'mine', page: 1 }
    const queue = await listStoreDeliveryAttention(now, exact, staff.id)
    assert.deepEqual(queue.rows.map(row => [row.orderId, row.assignee.id, row.review.text]), [[stalled.id, staff.id, 'Synthetic internal finding']])
    assert.equal((await listStoreDeliveryAttention(now, { ...exact, owner: 'unassigned' }, staff.id)).rows.length, 0)
    assert.equal((await listStoreDeliveryAttention(now, { ...exact, stage: 'SHIPPED' }, staff.id)).rows.length, 0)
    assert.equal((await listStoreDeliveryAttention(now, { ...exact, page: 2 }, staff.id)).rows.length, 0)

    const { runSupportResponseNotices } = load('src/modules/support/server/response-notices.ts')
    const { runStoreNotices } = load('src/modules/fulfillment/server/store-notices.ts')
    const alreadyRated = await order('rated', 100n, null, 'DELIVERED', now, new Date(+now - 2 * day))
    const line = await db.orderLine.findFirstOrThrow({ where: { orderId: alreadyRated.id } })
    await db.orderLineQualityEvaluation.create({ data: { lineId: line.id, userId: buyer.id, rating: 5 } })
    await checkNoticeCron(origin)
    assert.deepEqual(await runStoreNotices(now), { staff: 0, feedback: 0 })
    assert.equal(await runSupportResponseNotices(now), 0)
    assert.equal(await runSupportResponseNotices(new Date(+now + 60 * 60_000)), 1)
    assert.equal(await runSupportResponseNotices(new Date(+now + 60 * 60_000)), 0)
    assert.equal(await db.userNotification.count({ where: { userId: buyer.id, kind: 'STORE_DELIVERY_FEEDBACK', href: `/dashboard/orders/${delivered.id}`, deliveryChannels: '-' } }), 1)
    assert.equal(await db.userNotification.count({ where: { userId: buyer.id, kind: 'STORE_DELIVERY_FEEDBACK', href: `/dashboard/orders/${alreadyRated.id}` } }), 0)
    const responseNotices = { kind: 'SUPPORT_RESPONSE_ATTENTION', href: `/admin/tickets/${ticket.id}`, deliveryChannels: '-' }
    const noticeKey = `support-first-response:${ticket.id}:${ticket.slaDueAt.getTime()}`
    assert.equal(await db.userNotification.count({ where: { ...responseNotices, userId: staff.id, dedupeKey: `${noticeKey}:due` } }), 1)
    assert.equal(await db.userNotification.count({ where: { ...responseNotices, dedupeKey: `${noticeKey}:breached` } }), 1)
    const inbox = load('src/modules/notifications/server/http/inbox/route.ts').GET
    const inboxRequest = new NextRequest(origin + '/api/inbox?unread=1', { headers: { 'x-fixture-user': String(buyer.id) } })
    const unreadCount = () => inbox(inboxRequest).then(response => response.json()).then(data => data.unread)
    assert.equal(await unreadCount(), 1)
    await db.userNotification.updateMany({ where: { userId: buyer.id }, data: { expiresAt: new Date(+now - 1) } })
    assert.equal(await unreadCount(), 0)
    await db.userNotification.updateMany({ where: { userId: buyer.id }, data: { expiresAt: new Date(+now + day) } })
    await db.ticket.update({ where: { id: ticket.id }, data: { status: 'CLOSED' } })
    await db.user.update({ where: { id: buyer.id }, data: { marketingOptIn: false } })
    assert.equal(await unreadCount(), 0)
    assert.deepEqual(await runStoreNotices(now), { staff: 0, feedback: 0 })

    const opportunity = await db.crmOpportunity.create({ data: { userId: buyer.id, assigneeId: staff.id, stage: 'PROPOSAL', title: stamp } })
    await db.storeQuotation.create({ data: { userId: buyer.id, createdById: staff.id, title: stamp, token: stamp, subtotalMinor: 1000n, currency: 'IRT',
      orderId: stalled.id, expiresAt: new Date(+now + day), convertedAt: now, status: 'CONVERTED', lines: '[{}]', crmLink: { create: { opportunityId: opportunity.id, sharedAt: now } } } })
    const expired = await db.storeQuotation.create({ data: { userId: buyer.id, createdById: staff.id, title: stamp + '-elapsed', token: stamp + '-elapsed',
      subtotalMinor: 1000n, currency: 'IRT', expiresAt: now, lines: JSON.stringify([{ productId: product.id, quantity: 1 }]) } })
    await db.storeQuotation.create({ data: { userId: buyer.id, createdById: staff.id, title: stamp + '-48h', token: stamp + '-48h',
      subtotalMinor: 1000n, currency: 'IRT', expiresAt: new Date(+now + 2 * day), lines: JSON.stringify([{ productId: product.id, quantity: 1 }]) } })
    const { listQuotations } = load('src/modules/store/server/quotations/commands.ts')
    const { readQuotationDeskFilter } = load('src/modules/store/domain/quotation-desk.ts')
    const quotationDesk = query => listQuotations(readQuotationDeskFilter(new URLSearchParams(query)), now)
    const elapsed = await quotationDesk(`status=EXPIRED&q=%23${expired.id}`)
    assert.deepEqual(elapsed.quotations.map(row => [row.id, row.status, row.effectiveStatus, row.href]), [[expired.id, 'OPEN', 'EXPIRED', '']])
    assert.deepEqual((await quotationDesk(`q=${stamp}&status=CONVERTED`)).quotations.map(row => [row.orderId, row.invoiceStatus]), [[stalled.id, 'PAID']])
    assert.deepEqual((await quotationDesk(`q=${stamp}&expiry=soon`)).quotations.map(row => row.title), [stamp + '-48h'])
    assert.equal((await quotationDesk(`q=${stamp}&page=2`)).quotations.length, 0)
    assert.equal((await db.storeQuotation.findUniqueOrThrow({ where: { id: expired.id } })).status, 'OPEN')
    const { updateOpportunity } = load('src/modules/livechat/server/crm-opportunities/write.ts')
    const followUpDay = load('src/shared/time/day.ts').tehranDay(now)
    const { listOpportunities } = load('src/modules/livechat/server/crm-opportunities/read.ts')
    const { opportunityFilters } = load('src/modules/livechat/domain/crm-opportunities.ts')
    await db.crmOpportunity.update({ where: { id: opportunity.id }, data: { targetDay: followUpDay, currency: 'IRT' } })
    const tomorrow = load('src/shared/time/day.ts').tehranDay(new Date(+now + day))
    const later = await db.crmOpportunity.create({ data: { userId: buyer.id, assigneeId: staff.id, title: stamp + ' later', targetDay: tomorrow, currency: 'IRT' } })
    const readBoard = search => listOpportunities(actor, opportunityFilters(new URLSearchParams(search)), now)
    assert.deepEqual((await readBoard(`q=${stamp}&currency=IRT&deadline=today`)).rows.map(row => row.id), [opportunity.id])
    assert.deepEqual((await readBoard(`q=${stamp}&deadline=week`)).rows.map(row => row.id), [later.id])
    assert.deepEqual((await readBoard(`q=${stamp}&sort=target`)).rows.map(row => row.id), [opportunity.id, later.id])
    assert.deepEqual((await readBoard(`q=%23${opportunity.id}`)).rows.map(row => row.id), [opportunity.id])
    assert.equal((await readBoard(`q=${stamp}&currency=USD`)).rows.length, 0)
    assert.equal((await readBoard('q=%25')).rows.length, 0)
    const request = { id: opportunity.id, version: opportunity.version, paidResolution: true, reason: 'Confirmed with synthetic invoice', followUpDay }
    await updateOpportunity(req, actor, request)
    await assert.rejects(() => updateOpportunity(req, actor, request), { status: 409 })
    assert.equal((await db.crmOpportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).stage, 'WON')
    assert.equal(await db.crmFollowUp.count({ where: { userId: buyer.id, sourceKind: 'order', sourceId: stalled.id, dueDay: followUpDay } }), 1)
    const task = await db.crmFollowUp.findFirstOrThrow({ where: { userId: buyer.id, sourceKind: 'order' } })
    const closed = await db.crmFollowUp.create({ data: { userId: buyer.id, assigneeId: staff.id, title: stamp + '-hidden-search-title', dueDay: tomorrow, status: 'DONE' } })
    const { listFollowUpQueue } = load('src/modules/livechat/server/crm-follow-up-queue.ts')
    const { followUpQueueQuery } = load('src/modules/livechat/domain/crm-follow-up-queue.ts')
    const queueRequest = query => listFollowUpQueue(actor, followUpQueueQuery(new URLSearchParams(query)))
    assert.deepEqual((await queueRequest(`q=%23${task.id}&from=${followUpDay}&to=${followUpDay}`)).items.map(row => row.id), [task.id])
    assert.deepEqual((await queueRequest(`q=%23${closed.id}&status=DONE&sort=recent`)).items.map(row => [row.id, row.status]), [[closed.id, 'DONE']])
    assert.equal((await queueRequest(`q=${closed.title}&status=DONE`)).items.length, 0)
    assert.equal((await queueRequest(`q=%23${task.id}&from=${tomorrow}`)).items.length, 0)

    const { builderPublicationHtml } = load('src/modules/site/server/builder-publication.ts')
    const markup = builderPublicationHtml({ mode: 'builder', sections: [{ columns: [{ widgets: [
      { type: 'image', props: { src: '/sample.png', alt: '" ><script>' } }, { type: 'button', props: { href: '/p/missing' } },
    ] }] }] }, {}, new Map())
    assert.ok(markup.includes('href="/p/missing"') && markup.includes('src="/sample.png"') && !markup.includes('<script>'))

    const demand = await db.contentDemand.create({ data: { section: 'store', title: stamp, normalizedTitle: stamp,
      supporters: { create: { userId: buyer.id, note: 'private fixture' } } } })
    await db.analyticsDimension.createMany({ data: [{ day: followUpDay, dim: 'search-empty', value: searchTitle, count: 4 },
      { day: followUpDay, dim: 'search-empty', value: 'private@example.invalid', count: 4 }] })
    const { demandPriority } = load('src/modules/analytics/server/demand-priority.ts')
    const priority = await demandPriority(req, 7, now)
    assert.deepEqual(priority.requests.find(row => row.id === demand.id), { id: demand.id, section: 'store', title: stamp, count: 1 })
    assert.ok(priority.searches.some(row => row.value === searchTitle) && !JSON.stringify(priority).includes('private'))
    const buyerRequest = new NextRequest(origin + '/api/admin/analytics', { headers: { 'x-fixture-user': String(buyer.id) } })
    assert.equal((await demandPriority(buyerRequest, 7, now)).canViewRequests, false)
    const demands = load('src/modules/support/server/demand/http.ts').GET
    const demandRequest = (query, user) => new NextRequest(origin + '/api/support/requests?admin=1&' + query, {
      headers: { 'x-fixture-user': String(user.id) },
    })
    assert.ok((await (await demands(demandRequest('sections=1', staff))).json()).sections.includes('store'))
    assert.deepEqual((await (await demands(demandRequest('sections=1', buyer))).json()).sections, [])
    const found = await (await demands(demandRequest(`section=store&status=OPEN&q=${stamp}&sort=supporters&id=${demand.id}`, staff))).json()
    assert.deepEqual(found.requests.map(row => row.id), [demand.id])
    assert.deepEqual((await (await demands(demandRequest('section=store&status=DECLINED', staff))).json()).requests, [])
    assert.equal((await demands(demandRequest('section=store&status=unrecognized', staff))).status, 422)
    const { adminWorkdesk } = load('src/modules/reporting/server/workdesk.ts')
    const workdesk = await adminWorkdesk(req)
    assert.ok(['sales', 'delivery', 'response', 'journal'].every(key => workdesk.some(queue => queue.key === key && queue.available)))
    console.log('Commercial growth: campaign cohorts and spend CAS, net and unknown costs, staff and buyer notices, timeline, verified CRM sale, builder inspection, scoped demand and workdesk passed')
  } finally {
    await db.userNotification.deleteMany({ where: { kind: 'SUPPORT_RESPONSE_ATTENTION', href: `/admin/tickets/${ticket.id}` } })
    await db.userNotification.deleteMany({ where: { userId: { in: [staff.id, buyer.id] } } })
    await db.contentDemandSupporter.deleteMany({ where: { userId: buyer.id } })
    await db.contentDemand.deleteMany({ where: { normalizedTitle: stamp } })
    await db.analyticsDimension.deleteMany({ where: { value: { in: [searchTitle, 'private@example.invalid'] } } })
    await db.setting.deleteMany({ where: { key: 'ads.performance.v1.' + campaign.id } })
    await db.adStatDaily.deleteMany({ where: { campaignId: campaign.id } })
    await db.adCampaign.deleteMany({ where: { id: campaign.id } })
    await db.ticket.deleteMany({ where: { userId: buyer.id } })
    await db.crmFollowUp.deleteMany({ where: { userId: buyer.id } })
    await db.crmOpportunityQuotation.deleteMany({ where: { quotation: { userId: buyer.id } } })
    await db.crmOpportunityTransition.deleteMany({ where: { opportunity: { userId: buyer.id } } })
    await db.crmOpportunity.deleteMany({ where: { userId: buyer.id } })
    await db.storeQuotation.deleteMany({ where: { userId: buyer.id } })
    await db.shipment.deleteMany({ where: { orderId: { in: orders } } })
    await db.invoice.deleteMany({ where: { orderId: { in: orders } } })
    await db.orderLineQualityEvaluation.deleteMany({ where: { line: { orderId: { in: orders } } } })
    await db.order.deleteMany({ where: { id: { in: orders } } })
    await db.product.deleteMany({ where: { id: { in: [product.id, secondProduct.id] } } })
    await db.user.deleteMany({ where: { id: { in: [staff.id, buyer.id] } } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
