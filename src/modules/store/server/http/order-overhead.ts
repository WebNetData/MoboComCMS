import type { NextRequest } from 'next/server'
import { adminGuard } from '@/modules/identity/server/admin-guard'
import { requirePerm } from '@/modules/identity/server/access'
import { StoreError } from '@/modules/store/domain/store'
import { auditAdminStrict } from '@/platform/audit/server'
import { db } from '@/platform/database/prisma'
import { originIsThisSite } from '@/platform/http/origin-policy'
import { rateLimitStrict } from '@/platform/http/rate-limit'
import { JsonBodyError, readJsonObject } from '@/platform/http/read-json'
import { currencyExponent, toMinor } from '@/shared/money'
import { latinDigits } from '@/shared/text/digits'

const permission = 'orders.manage'
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } })

function amount(value: unknown, currency: string) {
  const decimal = typeof value === 'string' && value.length <= 20 ? latinDigits(value.trim()).replaceAll('٫', '.') : ''
  if (!/^\d+(?:\.\d+)?$/.test(decimal) || (decimal.split('.')[1]?.length ?? 0) > currencyExponent(currency)) {
    throw new StoreError('هر هزینه را با دقت واحد پول سفارش وارد کنید', 422)
  }
  const minor = toMinor(decimal, currency)
  if (minor > 999999999999999n) throw new StoreError('مبلغ هزینه از سقف مجاز بیشتر است', 422)
  return minor
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await adminGuard(request, 'store', [permission])
  if ('response' in guard) return guard.response
  const origin = request.headers.get('origin')
  if (!origin || !originIsThisSite(origin, request.headers.get('host') || request.nextUrl.host)) return reply({ error: 'مبدأ درخواست معتبر نیست' }, 403)
  if (!(await rateLimitStrict(`store:order-overhead:${guard.admin.id}`, 30, 60_000)).ok) return reply({ error: 'کمی بعد دوباره تلاش کنید' }, 429)
  try {
    const id = Number((await context.params).id)
    const input = await readJsonObject(request, 2048)
    const { expectedVersion, currency, actorId } = input
    const note = typeof input.note === 'string' ? input.note.trim() : ''
    if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647 ||
        typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2_147_483_647 ||
        typeof currency !== 'string' || !/^[A-Z0-9]{3,12}$/.test(currency) || !note || note.length > 240) {
      throw new StoreError('اطلاعات ثبت هزینه معتبر نیست', 422)
    }
    if (actorId !== guard.admin.id) return reply({ error: 'حساب تغییر کرده است؛ صفحه را دوباره باز کنید' }, 409)
    const costs = { packagingMinor: amount(input.packaging, currency), handlingMinor: amount(input.handling, currency), otherMinor: amount(input.other, currency) }
    const saved = await db.$transaction(async tx => {
      // Serialize revisions and check sale eligibility against a locked invoice.
      const [sale] = await tx.$queryRaw<{ currency: string }[]>`
        SELECT invoice.currency FROM "Order" sale JOIN "Invoice" invoice ON invoice."orderId" = sale.id
        WHERE sale.id = ${id} AND invoice."paidAt" IS NOT NULL AND invoice.status IN ('PAID', 'REFUNDED')
          AND (sale."productId" IS NOT NULL OR EXISTS (SELECT 1 FROM "OrderLine" line WHERE line."orderId" = sale.id))
        FOR UPDATE OF sale, invoice
      `
      if ((await requirePerm(request, permission, tx))?.id !== guard.admin.id) throw new StoreError('دسترسی ثبت هزینه برقرار نیست', 403)
      if (!sale) throw new StoreError('سفارش فروشگاهی تسویه‌شده پیدا نشد', 404)
      if (sale.currency !== currency) throw new StoreError('واحد پول سفارش تغییر کرده است', 409)
      const current = await tx.storeOrderOverhead.findFirst({ where: { orderId: id }, orderBy: { version: 'desc' } })
      const priorVersion = current?.version ?? 0
      if (current && current.currency === currency && current.note === note &&
          current.packagingMinor === costs.packagingMinor && current.handlingMinor === costs.handlingMinor && current.otherMinor === costs.otherMinor &&
          (expectedVersion === priorVersion || expectedVersion === priorVersion - 1)) return current
      if (priorVersion !== expectedVersion) throw new StoreError('هزینه‌ها تغییر کرده‌اند؛ گزارش را دوباره بخوانید', 409)
      const row = await tx.storeOrderOverhead.create({ data: { orderId: id, version: priorVersion + 1, currency, note, ...costs, recordedAt: new Date() } })
      await auditAdminStrict({
        req: request, actor: guard.admin, action: 'store.order.overhead.record', targetType: 'order', targetId: id,
        metadata: { currency, version: row.version, previousVersion: priorVersion, ...costs },
      }, tx)
      return row
    })
    return reply({ version: saved.version })
  } catch (error) {
    if (error instanceof StoreError || error instanceof JsonBodyError) return reply({ error: error.message }, error.status)
    throw error
  }
}
