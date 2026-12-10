import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requirePerm } from '@/modules/identity/server/access'
import { adminOrders } from '@/modules/store/server/orders'
import { formWorkdesk } from '@/modules/forms/server/workdesk'
import { allowedDepartmentSlugs, managesTickets } from '@/modules/support/server/department-access'
import { isModuleEnabled } from '@/extensions/server/modules'
import { CRM_PERMISSIONS } from '@/modules/livechat/domain/crm-desk'
import type { FollowUpCounts } from '@/modules/livechat/domain/crm-follow-up-queue'
import { followUpWorkdesk } from '@/modules/livechat/server/crm-follow-up-queue'
import { storeDailySales } from '@/modules/store/server/sales-ledger-report'
import { deliveryAttentionWhere } from '@/modules/fulfillment/server/store-attention'
import { firstResponseAttentionEnd } from '@/modules/support/domain/ticket-operations'
import { currentAdminHasPermission } from '@/modules/identity/server/access'
import { tehranDay } from '@/shared/time/day'
import type { Prisma } from '@prisma/client'

export type WorkdeskItem = { id: string; title: string; href: string; updatedAt: string; assigneeId: number | null; detail?: string; dueDay?: string; dueAt?: string }
export type WorkdeskQueue = {
  key: 'store' | 'forms' | 'support' | 'crm' | 'sales' | 'delivery' | 'response' | 'journal'
  available: boolean; reason?: 'disabled' | 'forbidden' | 'unavailable'; count?: number; items?: WorkdeskItem[]; due?: FollowUpCounts
  href?: string; totals?: { currency: string; orders: number; net: string }[]
}

const unavailable = (key: WorkdeskQueue['key'], reason: WorkdeskQueue['reason']): WorkdeskQueue => ({ key, available: false, reason })

/** Build a small, permission and assignment scoped day view from the existing queue owners. */
export async function adminWorkdesk(req: NextRequest): Promise<WorkdeskQueue[]> {
  const [store, formsBuilder, formsHandler, support, crm] = await Promise.all([
    adminGuard(req, 'store', ['orders.manage', 'store.orders.handle']),
    requirePerm(req, 'cms.pages'),
    requirePerm(req, 'forms.handle'),
    requirePerm(req, 'tickets.handle'),
    adminGuard(req, 'livechat', CRM_PERMISSIONS),
  ])
  const tasks: Promise<WorkdeskQueue>[] = []
  const now = new Date()
  const start = new Date(`${tehranDay(now)}T00:00:00+03:30`)
  const end = new Date(start.getTime() + 86_400_000)

  if (!('response' in crm)) {
    tasks.push(followUpWorkdesk(crm.admin).then(result => ({
      key: 'crm' as const, available: true, due: result.counts,
      count: result.counts.today + result.counts.overdue + result.counts.upcoming,
      items: result.items.map(item => ({
        id: String(item.id), title: item.title, detail: item.customerName, href: `/admin/crm/${item.customerId}#follow-ups-heading`,
        updatedAt: item.updatedAt, assigneeId: item.assigneeId, dueDay: item.dueDay,
      })),
    })).catch(() => unavailable('crm', 'unavailable')))
  }

  if ('response' in store) {
    tasks.push(Promise.resolve(unavailable('store', store.response.status === 404 ? 'disabled' : 'forbidden')))
  } else {
    const manager = currentAdminHasPermission(store.admin, 'orders.manage')
    if (manager) {
      if (currentAdminHasPermission(store.admin, 'dashboard.view')) tasks.push(storeDailySales(start, now).then(totals => ({
        key: 'sales' as const, available: true, totals, count: totals.reduce((sum, total) => sum + total.orders, 0), href: '/admin/store/reports',
      })).catch(() => unavailable('sales', 'unavailable')))
      const where = deliveryAttentionWhere(now)
      tasks.push(Promise.all([db.productDelivery.count({ where }), db.productDelivery.findMany({
        where, take: 5, orderBy: [{ updatedAt: 'asc' }, { orderId: 'asc' }],
        select: { orderId: true, updatedAt: true, order: { select: { assigneeId: true, product: { select: { name: true } } } } },
      })]).then(([count, rows]) => ({ key: 'delivery' as const, available: true, count, href: '/admin/operations#store-delivery-attention',
        items: rows.map(row => ({ id: String(row.orderId), title: row.order.product?.name || `#${row.orderId}`,
          href: `/admin/store/orders/${row.orderId}`, updatedAt: row.updatedAt.toISOString(), assigneeId: row.order.assigneeId })),
      })).catch(() => unavailable('delivery', 'unavailable')))
    }
    tasks.push(adminOrders({ tab: 'new', page: 1 }, { actorId: store.admin.id, manager }).then((result) => ({
      key: 'store' as const, available: true, count: result.total,
      items: result.orders.slice(0, 5).map((order) => ({ id: String(order.id), title: `#${order.id} · ${order.customer.name}`, href: `/admin/store/orders/${order.id}`, updatedAt: new Date(order.createdAt).toISOString(), assigneeId: order.assigneeId, detail: order.preview.map((line) => line.name).join('، ') })),
    })).catch(() => unavailable('store', 'unavailable')))
  }

  const formActor = formsBuilder || formsHandler
  if (!await isModuleEnabled('forms')) {
    // An inactive capability contributes no queue or setup prompt to this shared desk.
  } else if (!formActor) {
    tasks.push(Promise.resolve(unavailable('forms', 'forbidden')))
  } else {
    tasks.push(formWorkdesk(formActor).then(result => ({ key: 'forms' as const, available: true, ...result })).catch(() => unavailable('forms', 'unavailable')))
  }

  if (support && await isModuleEnabled('support')) tasks.push((async () => {
    const departments = await allowedDepartmentSlugs(support)
    const where: Prisma.TicketWhereInput = {
      status: { in: ['OPEN', 'PENDING'] }, slaDueAt: { lte: firstResponseAttentionEnd(now) }, firstResponseAt: null,
      ...(departments ? { department: { in: departments } } : {}),
      ...(!managesTickets(support) ? { OR: [{ assignedToId: null }, { assignedToId: support.id }] } : {}),
    }
    const [count, rows] = await Promise.all([db.ticket.count({ where }), db.ticket.findMany({
      where, take: 5, orderBy: [{ slaDueAt: 'asc' }, { id: 'asc' }],
      select: { id: true, subject: true, slaDueAt: true, updatedAt: true, assignedToId: true },
    })])
    return { key: 'response' as const, available: true, count, href: '/admin/tickets?sla=attention',
      items: rows.map(row => ({ id: String(row.id), title: row.subject, href: `/admin/tickets/${row.id}`,
        updatedAt: row.updatedAt.toISOString(), assigneeId: row.assignedToId, dueAt: row.slaDueAt?.toISOString() })) }
  })().catch(() => unavailable('response', 'unavailable')))

  if (!('response' in await adminGuard(req, 'journal', ['cms.posts']))) {
    const where = { status: 'PUBLISHED', publishedAt: { gt: now, lt: end } }
    tasks.push(Promise.all([db.post.count({ where }), db.post.findMany({
      where, take: 5, orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }], select: { id: true, title: true, updatedAt: true, publishedAt: true },
    })]).then(([count, rows]) => ({ key: 'journal' as const, available: true, count, href: '/admin/posts?state=scheduled',
      items: rows.map(row => ({ id: String(row.id), title: row.title, href: `/admin/posts?edit=${row.id}`,
        assigneeId: null, updatedAt: row.updatedAt.toISOString(), dueAt: row.publishedAt.toISOString() })) }))
      .catch(() => unavailable('journal', 'unavailable')))
  }

  if (!support) {
    tasks.push(Promise.resolve(unavailable('support', 'forbidden')))
  } else {
    tasks.push((async () => {
      const departments = await allowedDepartmentSlugs(support)
      const canSeeAll = managesTickets(support)
      const rows = await db.ticket.findMany({
        where: {
          status: { in: ['OPEN', 'PENDING'] },
          ...(departments ? { department: { in: departments } } : {}),
          ...(!canSeeAll ? { OR: [{ assignedToId: null }, { assignedToId: support.id }] } : {}),
        },
        orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }], take: 6,
        select: { id: true, subject: true, status: true, assignedToId: true, updatedAt: true, department: true },
      })
      const count = await db.ticket.count({
        where: {
        status: { in: ['OPEN', 'PENDING'] },
          ...(departments ? { department: { in: departments } } : {}),
          ...(!canSeeAll ? { OR: [{ assignedToId: null }, { assignedToId: support.id }] } : {}),
        },
      })
      return { key: 'support' as const, available: true, count, items: rows.slice(0, 5).map((row) => ({ id: String(row.id), title: row.subject, href: `/admin/tickets/${row.id}`, updatedAt: row.updatedAt.toISOString(), assigneeId: row.assignedToId, detail: row.department })) }
    })().catch(() => unavailable('support', 'unavailable')))
  }

  return Promise.all(tasks)
}
