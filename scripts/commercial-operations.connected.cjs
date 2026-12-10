const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PrismaClient } = require('@prisma/client')
const { NextRequest } = require('next/server')

assert.match(new URL(process.env.DATABASE_URL).pathname, /test/)
const db = new PrismaClient()
const stamp = 'commerce-' + randomUUID().slice(0, 8)
const now = new Date()
const day = 86_400_000
const actor = { id: -1, role: 'ADMIN', roleId: 7, permissions: ['tickets.handle', 'orders.manage'] }
const load = require('./connected-source-loader.cjs')({
  '@/platform/database/prisma': { db },
  '@/extensions/server/modules': { isModuleEnabled: async () => true, getModuleStates: async () => ({}) },
  '@/modules/support/server/department-access': { allowedDepartmentSlugs: async () => [stamp] },
  '@/modules/identity/server/access': { requirePerm: async () => actor, currentAdminHasPermission: (user, permission) => user.permissions.includes(permission) },
  '@/modules/site/server/seo': { siteBase: async () => 'https://commercial.invalid', pageMeta: async ({ description, path }) => ({ description, alternates: { canonical: 'https://commercial.invalid' + path } }) },
})

async function main() {
  const user = await db.user.create({ data: { email: `${stamp}@example.invalid`, passwordHash: '!' } })
  const staff = await db.user.create({ data: { email: `staff-${stamp}@example.invalid`, role: 'ADMIN', passwordHash: '!' } })
  actor.id = staff.id
  const orderIds = []
  const campaign = `mail:${stamp}`
  const order = async (label, amountMinor, currency, status, tag = campaign) => {
    const paid = status === 'PAID' || status === 'REFUNDED'
    const row = await db.order.create({ data: { userId: user.id, status: paid ? status : 'PENDING', totalAmount: Number(amountMinor), totalMinor: amountMinor, currency, checkoutCampaign: tag,
      invoice: { create: { userId: user.id, number: `${stamp}-${label}`, totalMinor: amountMinor, currency, status, paidAt: paid ? now : null } },
    }, include: { invoice: true } })
    orderIds.push(row.id)
    return row
  }
  try {
    const paid = await order('paid', 1000n, 'IRT', 'PAID')
    const full = await order('full', 800n, 'IRT', 'REFUNDED')
    await order('usd', 375n, 'USD', 'PAID')
    await order('unpaid', 500n, 'IRT', 'UNPAID')
    await order('untagged', 600n, 'IRT', 'PAID', null)
    const creditFor = async (row, slug, amountMinor) => db.payment.create({ data: { userId: user.id, orderId: row.id, invoiceId: row.invoice.id,
      provider: 'WALLET', eventKey: `store-adjustment:ALTERNATIVE_PRICE:${row.id}:${slug}`, status: 'REFUNDED', amountMinor: -amountMinor, currency: 'IRT', createdAt: now,
    } })
    await creditFor(paid, '1', 200n)
    await creditFor(full, '2', 100n)
    const paidBack = await db.walletTx.create({ data: { userId: user.id, orderId: paid.id, invoiceId: paid.invoice.id, type: 'REFUND', currency: 'IRT', amount: 150, amountMinor: 150n } })
    await db.returnRequest.createMany({ data: [
      { orderId: paid.id, userId: user.id, number: `${stamp}-credited`, status: 'REFUNDED', requestedMinor: 150n, refundMinor: 150n, refundedAt: now, walletTxId: paidBack.id, currency: 'IRT' },
      { orderId: paid.id, userId: user.id, number: `${stamp}-unfinished`, status: 'REFUNDED', requestedMinor: 100n, refundMinor: 100n, refundedAt: now, currency: 'IRT' },
    ] })
    const { storeCampaignReport } = load('src/modules/analytics/server/store-campaign-report.ts')
    const report = await storeCampaignReport(7, now)
    assert.deepEqual(report.rows.filter(row => row.campaign === campaign), [
      { campaign, currency: 'IRT', orders: 2, grossMinor: '1800', refundMinor: '1150', netMinor: '650' },
      { campaign, currency: 'USD', orders: 1, grossMinor: '375', refundMinor: '0', netMinor: '375' },
    ])
    const { storeCampaignTag } = load('src/modules/analytics/domain/store-campaign.ts')
    assert.equal(storeCampaignTag(campaign.toUpperCase()), campaign)
    assert.equal(storeCampaignTag(campaign + '\n'), null)

    const opportunity = await db.crmOpportunity.create({ data: { userId: user.id, assigneeId: staff.id, stage: 'PROPOSAL', title: stamp } })
    await db.storeQuotation.create({ data: { userId: user.id, createdById: staff.id, title: stamp, token: stamp, subtotalMinor: 1000n, currency: 'IRT',
      orderId: paid.id, expiresAt: new Date(+now + day), convertedAt: now, status: 'CONVERTED', lines: '[{}]', crmLink: { create: { opportunityId: opportunity.id, sharedAt: now } },
    } })
    const { listOpportunities } = load('src/modules/livechat/server/crm-opportunities/index.ts')
    const filtered = await listOpportunities(actor, { paidDecision: true, owner: 'mine', page: 1 }, now)
    const sale = filtered.rows.find(row => row.id === opportunity.id)
    assert.equal(sale.stage, 'PROPOSAL')
    assert.deepEqual([sale.sale.state, sale.sale.orderId, sale.sale.needsDecision], ['PAID', paid.id, true])
    await assert.rejects(() => listOpportunities({ ...actor, permissions: ['tickets.handle'] }, { paidDecision: true, page: 1 }, now), { status: 403 })

    await db.productDelivery.create({ data: { orderId: paid.id, status: 'PACKED', updatedAt: new Date(+now - 2 * day) } })
    const { listStoreDeliveryAttention } = load('src/modules/fulfillment/server/store-attention.ts')
    const delivery = (await listStoreDeliveryAttention(now)).rows.find(row => row.orderId === paid.id)
    assert.deepEqual([delivery.stage, delivery.shipment, delivery.job, delivery.reason], ['PACKED', null, null, 'NO_CONFIRMED_REASON'])
    await db.ticket.createMany({ data: [
      { userId: user.id, subject: 'due-soon', department: stamp, assignedToId: staff.id, slaDueAt: new Date(+now + 30 * 60_000) },
      { userId: user.id, subject: 'overdue', department: stamp, slaDueAt: new Date(+now - 60_000) },
      { userId: user.id, subject: 'answered', department: stamp, firstResponseAt: now, slaDueAt: now },
      { userId: user.id, subject: 'different-department', department: 'private-' + stamp, slaDueAt: now },
    ] })
    const tickets = load('src/modules/support/server/http/admin/tickets/route.ts')
    const response = await tickets.GET(new NextRequest('https://commercial.invalid/api/admin/tickets?sla=attention'))
    assert.deepEqual((await response.json()).map(row => [row.subject, row.slaAttention]), [['overdue', 'BREACHED'], ['due-soon', 'DUE_SOON']])
    const desk = async params => tickets.GET(new NextRequest('https://commercial.invalid/api/admin/tickets?view=sla-desk&' + params))
    const mine = await (await desk(`window=soon&owner=mine&department=${stamp}`)).json()
    assert.deepEqual([mine.total, mine.soonCount, mine.overdueCount, mine.rows.map(row => row.subject)], [1, 1, 0, ['due-soon']])
    const otherScope = await (await desk(`department=private-${stamp}`)).json()
    assert.deepEqual([otherScope.total, otherScope.rows.length], [0, 0])
    assert.equal((await desk('page=NaN')).status, 422)
    await db.ticket.createMany({ data: Array.from({ length: 42 }, (_, index) => ({
      userId: user.id, subject: `multiple-${index}`, department: stamp, slaDueAt: new Date(+now - 1000),
    })) })
    const first = await (await desk('owner=unassigned&window=overdue')).json()
    const next = await (await desk('owner=unassigned&window=overdue&page=2')).json()
    assert.deepEqual([first.total, first.rows.length, first.hasMore, next.rows.length, next.hasMore], [43, 40, true, 3, false])
    assert.equal(new Set([...first.rows, ...next.rows].map(row => row.id)).size, 43)

    const page = await db.page.create({ data: { title: stamp, slug: stamp, status: 'DRAFT', content: '<a href="/p/nonexistent-commerce-fixture">missing</a><a href="https://example.invalid">external</a><img src="/art.png" alt="">' } })
    const { pagePublicationChecklist } = load('src/modules/site/server/page-publication-checklist.ts')
    const issues = (await pagePublicationChecklist(now)).rows.find(row => row.id === page.id).issues.map(item => item.key)
    for (const key of ['link-missing', 'link-manual', 'image-alt']) assert.ok(issues.includes(key), key)
    assert.deepEqual((await pagePublicationChecklist(now, { query: stamp, page: 1 })).rows.map(row => row.id), [page.id])
    assert.equal((await pagePublicationChecklist(now, { query: '%', page: 1 })).rows.length, 0)
    await db.page.createMany({ data: Array.from({ length: 31 }, (_, index) => ({
      title: 'editorial-fixture-' + stamp, slug: `${stamp}-draft-${index}`, status: 'DRAFT',
    })) })
    const firstDrafts = await pagePublicationChecklist(now, { query: 'editorial-fixture-' + stamp, page: 1 })
    const nextDrafts = await pagePublicationChecklist(now, { query: 'editorial-fixture-' + stamp, page: 2 })
    assert.deepEqual([firstDrafts.rows.length, firstDrafts.hasMore, nextDrafts.rows.length, nextDrafts.hasMore], [30, true, 1, false])
    const { publicationPreviewImage, publicationFindingGroup } = load('src/modules/site/domain/page-publication.ts')
    assert.equal(publicationPreviewImage('/api/media/covers/sample-photo.webp', 'https://commercial.invalid/p/sample'), '/api/media/covers/sample-photo.webp')
    assert.equal(publicationPreviewImage('https://outside.invalid/og.png', 'https://commercial.invalid/p/sample'), null)
    assert.equal(publicationPreviewImage('/api/media/covers/sample.svg', 'https://commercial.invalid/p/sample'), null)
    assert.equal(publicationFindingGroup('image-alt'), 'images')
    const category = await db.postCategory.create({ data: { name: stamp, slug: stamp } })
    const soonAt = new Date(+now + day)
    const near = await db.post.create({ data: { slug: stamp, title: '=1+2', content: 'synthetic editorial body', status: 'PUBLISHED',
      publishedAt: soonAt, authorId: staff.id, categoryId: category.id } })
    const far = await db.post.create({ data: { slug: stamp + '-later', title: stamp, content: '', status: 'PUBLISHED',
      publishedAt: new Date(+now + 18 * day), authorId: staff.id, categoryId: category.id } })
    await db.post.create({ data: { slug: stamp + '-draft', title: 'discard from agenda', content: 'synthetic private draft',
      status: 'DRAFT', publishedAt: soonAt, authorId: staff.id, categoryId: category.id } })
    const { editorialSchedule, editorialScheduleCsv } = load('src/modules/journal/server/editorial-schedule.ts')
    const baseFilters = { days: 7, page: 1, category: category.id, author: staff.id }
    const agenda = await editorialSchedule(now, baseFilters)
    assert.deepEqual(agenda.days.flatMap(day => day.posts.map(row => row.id)), [near.id])
    assert.equal(agenda.scheduledCount, 1)
    assert.deepEqual((await editorialSchedule(now, { ...baseFilters, days: 30 })).days.flatMap(day => day.posts.map(row => row.id)), [near.id, far.id])
    const soonDay = load('src/shared/time/day.ts').tehranDay(soonAt)
    assert.equal((await editorialSchedule(now, { ...baseFilters, day: soonDay })).scheduledCount, 1)
    assert.equal((await editorialSchedule(now, { ...baseFilters, author: user.id })).scheduledCount, 0)
    const agendaCsv = editorialScheduleCsv(agenda)
    assert.match(agendaCsv, /"'=1\+2"/)
    assert.doesNotMatch(agendaCsv, /synthetic editorial body|synthetic private draft/)
    console.log('Commercial operations: exact campaign net and currencies, CRM financial scope and unchanged stage, evidence, scoped SLA and page checklist passed')
  } finally {
    await db.page.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.post.deleteMany({ where: { slug: { startsWith: stamp } } })
    await db.postCategory.deleteMany({ where: { slug: stamp } })
    await db.ticket.deleteMany({ where: { userId: user.id } })
    await db.storeQuotation.deleteMany({ where: { token: stamp } })
    await db.returnRequest.deleteMany({ where: { orderId: { in: orderIds } } })
    await db.walletTx.deleteMany({ where: { userId: user.id } })
    await db.payment.deleteMany({ where: { orderId: { in: orderIds } } })
    await db.invoice.deleteMany({ where: { orderId: { in: orderIds } } })
    await db.order.deleteMany({ where: { id: { in: orderIds } } })
    await db.user.deleteMany({ where: { id: { in: [staff.id, user.id] } } })
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => db.$disconnect())
