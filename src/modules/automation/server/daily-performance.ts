import { db } from '@/platform/database/prisma'
import { globalAuthenticationDenied } from '@/modules/identity/server/authentication-restrictions'
import { notifyTelegram } from '@/modules/notifications/server/telegram'
import { BASE_CURRENCY } from '@/shared/money/base'
import { AutomationError, type Facts } from '../domain/automation'
import { assertAutomationAvailable } from './availability'

const day = 86_400_000

function decline(current: bigint, previous: bigint) {
  return previous <= 0n ? null : current >= previous ? 0 : Number(((previous - current) * 10000n) / previous) / 100
}

// Compare complete local days. Do not treat missing analytics or an absent baseline as a drop.
export async function dailyPerformance(today: string): Promise<Facts> {
  const end = Date.parse(today + 'T00:00:00+03:30')
  const dateKey = (offset: number) => new Date(end - offset * day + 12 * 3600000).toISOString().slice(0, 10)
  const windowFor = (offset: number) => ({
    gte: new Date(end - offset * day),
    lt: new Date(end - (offset - 1) * day),
  })
  const sales = (offset: number) =>
    db.order.aggregate({
      where: { currency: BASE_CURRENCY, status: 'PAID', createdAt: windowFor(offset) },
      _sum: { totalMinor: true },
      _count: { id: true },
    })
  const [current, previous, views, failed] = await Promise.all([
    sales(1),
    sales(2),
    db.analyticsDaily.findMany({
      where: { path: '*', day: { in: [dateKey(1), dateKey(2)] } },
      select: { day: true, views: true },
    }),
    db.payment.count({ where: { status: 'FAILED', createdAt: windowFor(1) } }),
  ])
  const gross = current._sum.totalMinor ?? 0n
  const latest = views.find((row) => row.day === dateKey(1))?.views
  const prior = views.find((row) => row.day === dateKey(2))?.views
  return {
    day: dateKey(1),
    revenue: gross.toString(),
    orders: current._count.id,
    failed_payments: failed,
    revenue_drop: decline(gross, previous._sum.totalMinor ?? 0n),
    views: latest ?? null,
    views_drop: latest == null || prior == null ? null : decline(BigInt(latest), BigInt(prior)),
  }
}

// Only a fixed aggregate report goes to the current private link of the full administrator
// who opted in. Neither templates nor request payloads supply chat IDs or message text.
export async function telegramPerformance(owner: string, facts: Facts) {
  const id = Number(owner)
  if (!Number.isSafeInteger(id) || id <= 0) throw new AutomationError('مالک گزارش مشخص نیست')
  const user = await db.user.findFirst({
    where: { id, role: 'ADMIN', status: 'ACTIVE', roleId: null },
    select: { telegramId: true },
  })
  if (
    !user?.telegramId ||
    !/^[1-9]\d{0,18}$/.test(user.telegramId) ||
    (await globalAuthenticationDenied(id, new Date()))
  )
    throw new AutomationError('حساب مدیر یا اتصال خصوصی تلگرام در دسترس نیست')
  const number = (v: Facts[string]) => (v == null ? 'داده کافی نیست' : String(v).replace(/[^0-9.]/g, ''))
  const message = [
    'گزارش روزانهٔ موبوکام · ' + String(facts.day).replace(/[^0-9-]/g, ''),
    'سفارش‌های تومانی ایجادشده و پرداخت‌شده · ' + number(facts.orders),
    'فروش این سفارش‌ها (تومان) · ' + number(facts.revenue),
    'افت فروش نسبت به روز قبل (درصد) · ' + number(facts.revenue_drop),
    'بازدید · ' + number(facts.views),
    'افت بازدید (درصد) · ' + number(facts.views_drop),
    'تلاش‌های پرداخت ناموفق · ' + number(facts.failed_payments),
  ].join('\n')
  await assertAutomationAvailable()
  if (!(await notifyTelegram(user.telegramId, message)))
    throw new AutomationError('ارسال گزارش در تلگرام تأیید نشد')
  return 'گزارش روزانه به تلگرام مدیر متصل ارسال شد'
}
