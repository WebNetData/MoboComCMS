import { Prisma } from '@prisma/client'
import { PayError } from '@/modules/billing/domain/pay'
import { latinDigits } from '@/shared/text/digits'
import { parseIsoDay } from '@/shared/time/jalali'

export async function adminPaymentFilters(tx: Prisma.TransactionClient, params: URLSearchParams) {
  const value = (key: string) => (params.get(key) ?? '').trim()
  const where: Prisma.PayPaymentWhereInput[] = []
  const from = value('from')
  const to = value('to')
  const dateField = value('dateField') || 'createdAt'
  if (dateField !== 'createdAt' && dateField !== 'paidAt') throw new PayError('نوع تاریخ معتبر نیست', 422)
  const validDay = (day: string) => day >= '2000-01-01' && Boolean(parseIsoDay(day))
  if ((from && !validDay(from)) || (to && !validDay(to)) || (from && to && from > to))
    throw new PayError('بازهٔ تاریخ معتبر نیست', 422)
  if (from || to) {
    const [range] = await tx.$queryRaw<{ start: Date | null; end: Date | null }[]>`
      SELECT (NULLIF(${from}, '')::date::timestamp AT TIME ZONE 'Asia/Tehran') AS start,
             ((NULLIF(${to}, '')::date + 1)::timestamp AT TIME ZONE 'Asia/Tehran') AS "end"
    `
    where.push({ [dateField]: { gte: range.start ?? undefined, lt: range.end ?? undefined } })
  }

  function amount(key: string) {
    const input = latinDigits(value(key))
    if (!input) return undefined
    if (!/^\d{1,16}$/.test(input) || BigInt(input) > BigInt(Number.MAX_SAFE_INTEGER))
      throw new PayError('مبلغ سفارش را به ریال و با عدد صحیح وارد کنید', 422)
    return BigInt(input)
  }
  const gte = amount('minAmount'), lte = amount('maxAmount')
  if (gte !== undefined && lte !== undefined && gte > lte) throw new PayError('حداقل مبلغ از حداکثر بیشتر است', 422)
  if (gte !== undefined || lte !== undefined) where.push({ amountMinor: { gte, lte } })

  const merchant = value('merchant'), terminal = value('terminal')
  if (merchant.length > 100 || terminal.length > 100) throw new PayError('نام پذیرنده یا پایانه بیش از حد طولانی است', 422)
  if (merchant) where.push({ OR: [{ merchantId: merchant }, { merchant: { name: { contains: merchant, mode: 'insensitive' } } }] })
  if (terminal) where.push({ OR: [{ terminalId: terminal }, { terminal: { name: { contains: terminal, mode: 'insensitive' } } }] })

  const phoneLast4 = latinDigits(value('phoneLast4'))
  if (phoneLast4) {
    if (!/^\d{4}$/.test(phoneLast4)) throw new PayError('چهار رقم آخر موبایل را وارد کنید', 422)
    where.push({ payerPhoneLast4: phoneLast4, payerVerifiedAt: { not: null } })
  }
  const provider = value('provider')
  if (provider) {
    if (!/^[A-Z_]{2,40}$/.test(provider)) throw new PayError('روش پرداخت معتبر نیست', 422)
    where.push(provider === 'UNSELECTED'
      ? { gatewayAttemptProvider: '', NOT: { invoice: { gatewayId: { not: null } } } }
      : { OR: [{ gatewayAttemptProvider: provider }, { gatewayAttemptProvider: '', invoice: { gateway: { provider } } }] })
  }
  const receipt = value('receipt')
  if (receipt === 'NONE') where.push({ NOT: { invoice: { receipts: { some: {} } } } })
  else if (['PENDING', 'APPROVED', 'REJECTED'].includes(receipt)) where.push({ invoice: { receipts: { some: { status: receipt } } } })
  else if (receipt) throw new PayError('وضعیت رسید معتبر نیست', 422)

  const sort = value('sort') || 'newest'
  let orderBy: Prisma.PayPaymentOrderByWithRelationInput[]
  switch (sort) {
    case 'newest': orderBy = [{ createdAt: 'desc' }, { id: 'desc' }]; break
    case 'oldest': orderBy = [{ createdAt: 'asc' }, { id: 'asc' }]; break
    case 'paidNewest': orderBy = [{ paidAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }]; break
    case 'amountHigh': orderBy = [{ amountMinor: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]; break
    case 'amountLow': orderBy = [{ amountMinor: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }]; break
    default: throw new PayError('ترتیب نتایج معتبر نیست', 422)
  }
  return { where, orderBy }
}
