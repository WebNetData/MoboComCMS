import Link from '@/components/AppLink'

export type TicketPayContextView = { paymentUrl: string; receiptId: number | null }

export default function TicketPayContext({ value }: { value?: TicketPayContextView | null }) {
  if (!value) return null
  return <section className="ticket-ops-context" aria-label="پرداخت مرتبط">
    <strong>{value.receiptId ? 'اعتراض به نتیجهٔ بررسی رسید' : 'پرداخت مرتبط'}</strong>
    {value.receiptId && <span>رسید اولیه {value.receiptId.toLocaleString('fa-IR')}</span>}
    <Link href={value.paymentUrl} className="btn btn-secondary">مشاهدهٔ پروندهٔ پرداخت</Link>
  </section>
}
