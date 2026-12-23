import { adminNeedsTwoFactor, currentAdminHasPermission, type AuthedUser } from '@/modules/identity/server/access'
import { FOLLOW_UP_QUEUE_PATH } from '@/modules/livechat/domain/crm-follow-up-queue'
import { recentNotificationDeliveryFailureCount } from '@/modules/notifications/server/policy'
import { boundedHealthCheck } from '@/modules/operations/server/bounded-health-check'
import { dashboardOperationsAttention } from '@/modules/operations/server/dashboard-health'
import type { ImmediateAction, ImmediateActions } from '../domain/immediate-actions'
import type { WorkdeskQueue } from './workdesk'

const readNotificationFailures = boundedHealthCheck<number | null>(recentNotificationDeliveryFailureCount, () => null)

async function readAuthorizedNotificationFailures(actor: AuthedUser) {
  if (await adminNeedsTwoFactor(actor)) return undefined
  return readNotificationFailures()
}

export async function readWorkdeskOperations(actor: AuthedUser) {
  if (!currentAdminHasPermission(actor, 'settings.manage')) return undefined
  const [operations, notificationFailures] = await Promise.all([
    dashboardOperationsAttention().catch(() => ({ actions: [], incomplete: true })),
    readAuthorizedNotificationFailures(actor),
  ])
  const actions: ImmediateAction[] = [...operations.actions]
  if (notificationFailures) {
    actions.push({
      id: 'notification-failures',
      href: '/admin/notifications?days=1&state=FAILED#notification-failures',
      tone: 'warning',
      count: notificationFailures,
    })
  }
  return { actions, incomplete: operations.incomplete || notificationFailures === null }
}

export function workdeskImmediateActions(
  queues: readonly WorkdeskQueue[],
  operations: Awaited<ReturnType<typeof readWorkdeskOperations>>,
): ImmediateActions {
  const items: ImmediateAction[] = [...(operations?.actions ?? [])]
  const response = queues.find(queue => queue.key === 'response')
  const delivery = queues.find(queue => queue.key === 'delivery')
  const crm = queues.find(queue => queue.key === 'crm')
  if (response?.available && response.href && response.count) {
    items.push({ id: 'support-response', href: response.href, count: response.count, tone: 'warning' })
  }
  if (delivery?.available && delivery.href && delivery.count) {
    items.push({ id: 'store-delivery', href: delivery.href, count: delivery.count, tone: 'warning' })
  }
  if (crm?.available && crm.due?.overdue) {
    items.push({ id: 'crm-overdue', href: `${FOLLOW_UP_QUEUE_PATH}?bucket=overdue`, count: crm.due.overdue, tone: 'warning' })
  }
  return {
    items: [...items.filter(item => item.tone === 'danger'), ...items.filter(item => item.tone === 'warning')],
    incomplete: Boolean(operations?.incomplete) || [response, delivery, crm].some(queue => queue?.reason === 'unavailable'),
  }
}
