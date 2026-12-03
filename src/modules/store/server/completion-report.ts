import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { lineDeliveryMode, returnedLineQuantity } from '@/modules/store/domain/line-delivery'

type CompletionItem = { name: string; variant: string; quantity: number; completedAt: Date }
type CompletionReport = { orderId: number; items: CompletionItem[] }

/** Build only from sold product identity and fulfillment timestamps. No delivery payload is read. */
export async function serviceCompletionReport(userId: number, orderId: number, reader: Prisma.TransactionClient = db): Promise<CompletionReport | null> {
  const order = await reader.order.findFirst({
    where: {
      id: orderId, userId, status: 'PAID', productId: { not: null }, invoice: { is: { userId, status: 'PAID' } },
      user: { is: { status: 'ACTIVE', erasedAt: null } },
      productDelivery: { is: { status: { notIn: ['CANCELLED', 'RETURNED'] } } },
    },
    select: {
      id: true,
      product: { select: { kind: true, digitalMode: true, name: true } },
      productDelivery: { select: { status: true, deliveredAt: true } },
      lines: {
        orderBy: { line: 'asc' },
        select: {
          line: true, name: true, variantName: true, kind: true, deliveryMode: true, quantity: true, sellerStatus: true,
          delivery: { select: { status: true, deliveredAt: true, erasedAt: true } },
          product: { select: { digitalMode: true } },
        },
      },
      returns: { where: { status: 'REFUNDED' }, select: { lines: true } },
    },
  })
  if (!order) return null
  const legacyCompletedAt = order.productDelivery?.status === 'DELIVERED' ? order.productDelivery.deliveredAt : null
  const items = order.lines.flatMap((line): CompletionItem[] => {
    if (line.kind !== 'VIRTUAL' || line.sellerStatus === 'CANCELLED' || line.delivery?.erasedAt) return []
    const quantity = line.quantity - returnedLineQuantity(line.line, line.quantity, order.returns)
    const completedAt = line.delivery
      ? line.delivery.status === 'DELIVERED' ? line.delivery.deliveredAt : null
      : order.lines.length === 1 && !line.deliveryMode && lineDeliveryMode(line) === 'MANUAL' ? legacyCompletedAt : null
    return quantity > 0 && completedAt ? [{ name: line.name, variant: line.variantName, quantity, completedAt }] : []
  })
  if (!order.lines.length && !order.returns.length && legacyCompletedAt && order.product?.kind === 'VIRTUAL' && order.product.digitalMode === 'MANUAL') {
    items.push({ name: order.product.name, variant: '', quantity: 1, completedAt: legacyCompletedAt })
  }
  return items.length ? { orderId: order.id, items } : null
}

const htmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => htmlEntities[character])
const number = new Intl.NumberFormat('fa-IR')
const date = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Tehran' })

export function renderServiceCompletionReport(report: CompletionReport) {
  const title = `گزارش انجام خدمات سفارش ${number.format(report.orderId)}`
  const rows = report.items.map(item => `<tr>
      <th scope="row"><bdi>${escapeHtml(item.name)}</bdi>${item.variant ? `<small><bdi>${escapeHtml(item.variant)}</bdi></small>` : ''}</th>
      <td>${number.format(item.quantity)}</td><td><time datetime="${item.completedAt.toISOString()}">${date.format(item.completedAt)}</time></td>
    </tr>`).join('')
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    body{margin:0;background:#f6f7fb;color:#171a29;font:16px/1.8 Tahoma,sans-serif}
    main{max-width:48rem;margin:clamp(0rem,6vw,4rem) auto;padding:clamp(1rem,5vw,3rem);background:#fff;border-block-start:4px solid #4b45ee}
    header{margin-block-end:2rem} h1{font-size:clamp(1.25rem,4vw,1.8rem);margin:.35rem 0 0}
    p{margin:0;color:#494d66} table{width:100%;border-collapse:collapse;table-layout:fixed}
    th,td{text-align:start;padding:.75rem .45rem;border-block-end:1px solid #dfe1ea;overflow-wrap:anywhere;vertical-align:top}
    th:first-child{width:42%} th:nth-child(2){width:14%} small{display:block;color:#494d66;font-weight:normal}
    @media print{body{background:#fff} main{margin:0;padding:0;border:0} tr{break-inside:avoid}}
  </style>
</head>
<body><main>
  <header><p>فروشگاه موبوکام</p><h1>${title}</h1></header>
  <table><thead><tr><th scope="col">خدمت</th><th scope="col">تعداد</th><th scope="col">زمان تکمیل</th></tr></thead><tbody>${rows}</tbody></table>
</main></body>
</html>`
}
