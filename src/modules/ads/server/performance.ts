import type { NextRequest } from 'next/server'
import { db } from '@/platform/database/prisma'
import { auditAdminStrict } from '@/platform/audit/server'
import { readJsonSetting, updateJsonSetting } from '@/modules/settings/server'
import { normalizeCurrency, toMinor } from '@/shared/money'
import { adCampaignTag } from '@/modules/analytics/domain/store-campaign'
import { storeCampaignReport } from '@/modules/analytics/server/store-campaign-report'
import { AdsError, dayOf } from '../domain/ads'
import type { CampaignPeriod } from '../domain/performance'
import { reportCsv } from '@/shared/text/report-csv'

const spendKey = (id: number) => `ads.performance.v1.${id}`
const DAY = 86_400_000
const CURRENCIES = ['IRT', 'IRR', 'USD', 'EUR']
const dateOf = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && validDay(value) ? value : null
function validDay(value: string) {
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.valueOf()) && dayOf(date) === value
}

export async function campaignPerformance(id: number, now = new Date(), days: CampaignPeriod = 30) {
  if (!await db.adCampaign.findUnique({ where: { id }, select: { id: true } })) throw new AdsError('کمپین پیدا نشد', 404)
  const from = dayOf(new Date(now.getTime() - (days - 1) * DAY)), until = dayOf(now)
  const start = new Date(from + 'T00:00:00Z')
  const [placements, manualLinks, clicks, stored] = await Promise.all([
    storeCampaignReport(days, now, 1, adCampaignTag(id), start),
    storeCampaignReport(days, now, 1, adCampaignTag(id, false), start),
    db.adStatDaily.groupBy({ by: ['day'], where: { campaignId: id, day: { gte: from, lte: until } }, _sum: { clicks: true, impressions: true }, orderBy: { day: 'desc' } }),
    readJsonSetting(spendKey(id), db),
  ])
  const entries = Object.entries(stored ?? {}).flatMap(([key, amountMinor]) => {
    const [day, currency] = key.split(':')
    return dateOf(day) && day >= from && day <= until && CURRENCIES.includes(currency) && typeof amountMinor === 'string' && /^\d{1,15}$/.test(amountMinor) ? [{ day, currency, amountMinor }] : []
  }).sort((a, b) => b.day.localeCompare(a.day) || a.currency.localeCompare(b.currency))
  const knownClicks = clicks.length ? clicks.reduce((count, row) => count + (row._sum.clicks ?? 0), 0) : null
  const daily = clicks.map(row => ({ day: row.day, clicks: row._sum.clicks ?? 0, impressions: row._sum.impressions ?? 0 }))
  const placementOrders = placements.rows.reduce((sum, row) => sum + row.orders, 0)
  const linkOrders = manualLinks.rows.reduce((sum, row) => sum + row.orders, 0)
  const sales = [...placements.rows, ...manualLinks.rows]
  const currencyCodes = new Set([...entries.map(row => row.currency), ...sales.map(row => row.currency)])
  const rows = [...currencyCodes].sort().map(currency => {
    const paid = sales.filter(row => row.currency === currency)
    const byCurrency = entries.filter(row => row.currency === currency)
    const spend = byCurrency.reduce((sum, entry) => sum + BigInt(entry.amountMinor), 0n)
    const net = paid.reduce((sum, row) => sum + BigInt(row.netMinor), 0n)
    const orders = paid.reduce((sum, row) => sum + row.orders, 0)
    return { currency, orders, netMinor: String(net), spendMinor: byCurrency.length ? String(spend) : null, spendDays: byCurrency.length,
      costPerOrderMinor: spend > 0n && orders > 0 ? String((spend + BigInt(orders) / 2n) / BigInt(orders)) : null,
      roas100: spend > 0n ? String(net * 100n / spend) : null }
  })
  return { days, from, until, clicks: knownClicks, placementOrders, linkOrders, rows, entries, daily }
}

export function performanceCsv(report: Awaited<ReturnType<typeof campaignPerformance>>) {
  const rows = report.rows.map(row => [report.from, report.until, row.currency, row.orders, row.netMinor, row.spendMinor,
    row.spendDays, row.costPerOrderMinor, row.roas100])
  return reportCsv(['from_utc', 'until_utc', 'currency', 'orders', 'net_minor', 'spend_minor', 'spend_days', 'cost_per_order_minor', 'roas_x100'], rows)
}

export async function saveCampaignSpend(input: Record<string, unknown>, context: { req: NextRequest; actor: { id: number; email: string } }, now = new Date()) {
  const id = Number(input.id), date = dateOf(input.date), currency = typeof input.currency === 'string' ? input.currency : ''
  const remove = input.amount === null
  if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647 || !date || date < dayOf(new Date(now.getTime() - 399 * DAY)) || date > dayOf(now) || !CURRENCIES.includes(currency) ||
      (!remove && (typeof input.amount !== 'string' || !/^\d{1,12}(?:\.\d{1,2})?$/.test(input.amount)))) throw new AdsError('تاریخ، ارز یا مبلغ هزینه معتبر نیست', 422)
  let amount: string | null = null
  if (typeof input.amount === 'string') {
    try { amount = String(toMinor(input.amount, normalizeCurrency(currency))) } catch { throw new AdsError('دقت مبلغ با ارز انتخابی سازگار نیست', 422) }
  }
  const key = `${date}:${currency}`
  return updateJsonSetting(spendKey(id), async (stored, tx) => {
    if (!await tx.adCampaign.findUnique({ where: { id }, select: { id: true } })) throw new AdsError('کمپین پیدا نشد', 404)
    if ((stored[key] ?? null) !== input.expected) throw new AdsError('مبلغ تغییر کرده است. گزارش را تازه کنید.', 409)
    if (remove && stored[key] === undefined) throw new AdsError('هزینه‌ای برای حذف ثبت نشده است', 409)
    if (amount === null) delete stored[key]
    else stored[key] = amount
    const cutoff = dayOf(new Date(now.getTime() - 399 * DAY))
    for (const prior of Object.keys(stored)) if (prior.slice(0, 10) < cutoff) delete stored[prior]
    await auditAdminStrict({ req: context.req, actor: context.actor, action: 'ads.campaign.spend', targetType: 'ads', targetId: id,
      metadata: { date, currency, previousMinor: input.expected, amountMinor: amount } }, tx)
    return { saved: true }
  })
}
