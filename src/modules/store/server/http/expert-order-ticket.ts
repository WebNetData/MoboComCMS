import type { NextRequest } from 'next/server'
import { moduleGuard } from '@/extensions/server/modules'
import { requirePerm } from '@/modules/identity/server/access'
import { ORDER_CONVERSATION_SCOPE, isMixedOrder } from '@/modules/store/server/order-conversation/scope'
import { err } from '@/platform/http/response'
import { ExpertOrderTicketError } from '@/modules/support/server/expert-order-ticket'
import { expertOrderTicketResponse } from '@/modules/support/server/expert-order-ticket-http'
import { orderConversationDelivery } from '@/modules/store/server/order-conversation'
import { customerOrderLineDeliveries } from '@/modules/store/server/line-delivery'

type RouteContext = { params: Promise<{ id: string }> }

async function expertOrderTicket(req: NextRequest, { params }: RouteContext) {
  const disabled = await moduleGuard('store')
  if (disabled) return disabled
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) return err('شمارهٔ سفارش معتبر نیست', 400)
  return expertOrderTicketResponse(req, async (tx, write) => {
    const actor = await requirePerm(req, 'orders.manage', tx) || await requirePerm(req, 'store.orders.handle', tx)
    if (!actor) throw new ExpertOrderTicketError('دسترسی مجاز نیست', 403)
    const order = await tx.order.findFirst({
      where: { ...ORDER_CONVERSATION_SCOPE, id, productId: { not: null }, status: 'PAID' },
      select: { userId: true, assigneeId: true, updatedAt: true, lines: { select: { kind: true } }, productDelivery: { select: { status: true } } },
    })
    if (!order || order.userId === null) throw new ExpertOrderTicketError('سفارش پرداخت‌شده پیدا نشد', 404)
    if (order.assigneeId !== actor.id) throw new ExpertOrderTicketError('ابتدا سفارش را بردارید', 403)
    if (write) {
      if (!order.productDelivery) throw new ExpertOrderTicketError('رسیدگی این سفارش پایان یافته است', 409)
      const activeDelivery = isMixedOrder(order.lines)
        ? !['CANCELLED', 'RETURNED'].includes(order.productDelivery.status)
        : ['PENDING', 'PROCESSING', 'DELIVERED'].includes(order.productDelivery.status)
      if (!activeDelivery) throw new ExpertOrderTicketError('رسیدگی این سفارش پایان یافته است', 409)
      const claim = await tx.order.updateMany({
        where: {
          id, assigneeId: actor.id, userId: order.userId, status: 'PAID', updatedAt: order.updatedAt,
          productDelivery: { is: { status: order.productDelivery.status } },
        },
        data: { updatedAt: new Date(Math.max(Date.now(), order.updatedAt.getTime() + 1)) },
      })
      if (!claim.count) throw new ExpertOrderTicketError('وضعیت سفارش تغییر کرد. صفحه را تازه کنید.', 409)
    }
    return { actor, context: { key: `store:${id}`, orderId: id, userId: order.userId } }
  }, async (tx, context) => {
    const lines = await customerOrderLineDeliveries(context.userId, context.orderId, false, tx)
    const products = await tx.orderLine.findMany({ where: { orderId: context.orderId, kind: 'VIRTUAL' }, orderBy: { line: 'asc' }, take: 5, select: { name: true, variantName: true } })
    const replyContext = { orderNumber: context.orderId, products: products.map(product => ({ name: product.name.slice(0, 100), variant: product.variantName.slice(0, 100) })) }
    return { replyContext, delivery: await orderConversationDelivery(context.orderId, context.userId, tx), secureInputActive: !lines.length || lines.some(line => (line.mode === 'MANUAL' || line.staffFallback) && ['PENDING', 'PROCESSING', 'PARTIAL'].includes(line.status)) }
  })
}

export { expertOrderTicket as GET, expertOrderTicket as POST }
