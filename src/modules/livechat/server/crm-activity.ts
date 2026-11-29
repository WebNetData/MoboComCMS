import type { AuthedUser } from '@/modules/identity/server/access'
import { customerPaymentHistory } from '@/modules/billing/server/customer-payment-history'
import { customerHostingHistory } from '@/modules/hosting/server/customer-service-history'
import type { CrmEvent } from '@/modules/livechat/domain/livechat'
import { SERVICE_STATUS, type ServiceStatus } from '@/modules/hosting/domain/services'

const payments = { CONFIRMED: 'تأییدشده', PENDING: 'در انتظار', PROCESSED: 'در حال پردازش', FAILED: 'ناموفق', REFUNDED: 'بازپرداخت‌شده' } as Record<string, string>
const amountUnit: Record<string, string> = { IRT: 'تومان', IRR: 'ریال' }

export async function crmActivity(userId: number, actor?: AuthedUser) {
  const [billing, hosting] = await Promise.all([
    customerPaymentHistory(userId, actor).catch(() => ({ status: 'unavailable' as const, rows: [], hasMore: false })),
    customerHostingHistory(userId, actor).catch(() => ({ status: 'unavailable' as const, rows: [], hasMore: false })),
  ])
  const payment: CrmEvent[] = billing.rows.map(row => ({
    at: new Date(row.at), kind: 'payment', followUpSource: row.href ? { kind: 'payment', id: row.id } : undefined, title: 'پرداخت #' + row.id,
    detail: [payments[row.state] ?? row.state, row.amount + ' ' + (amountUnit[row.currency] ?? row.currency), row.invoice && 'فاکتور ' + row.invoice].filter(Boolean).join(' · '),
    href: row.href, tone: row.state === 'CONFIRMED' ? 'ok' : row.state === 'FAILED' ? 'bad' : 'warn',
  }))
  const cloud: CrmEvent[] = hosting.rows.map(row => ({
    at: new Date(row.at), kind: 'hosting', followUpSource: { kind: 'hosting', id: row.id }, title: row.label || 'سرویس ابری #' + row.id,
    detail: [SERVICE_STATUS[row.state as ServiceStatus]?.label ?? row.state, row.hostname].filter(Boolean).join(' · '),
    href: row.href, tone: row.state === 'ACTIVE' ? 'ok' : row.state === 'FAILED' ? 'bad' : 'warn',
  }))
  return {
    events: [...payment, ...cloud],
    sources: { payment: { status: billing.status, hasMore: billing.hasMore }, hosting: { status: hosting.status, hasMore: hosting.hasMore } },
  }
}
