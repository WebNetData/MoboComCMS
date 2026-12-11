type JourneyInput = {
  payment: string
  fulfilment: string
  pickup?: string
  shipment?: { status: string; packages: readonly { status: string }[] }
  returns?: { requests: readonly { status: string; kindLabel: string; statusLabel: string }[]; eligibility: { return: boolean; cancel: boolean } }
}

const moving = new Set(['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'])

export function customerOrderJourney(input: JourneyInput) {
  const { payment, fulfilment, pickup, shipment, returns } = input
  const packages = shipment?.packages.filter(parcel => parcel.status !== 'CANCELLED') ?? []
  const paid = payment === 'PAID'
  const closed = (!paid && payment !== 'PENDING') || fulfilment === 'CANCELLED'
  const inMotion = packages.some(parcel => moving.has(parcel.status)) || !!shipment && moving.has(shipment.status) || fulfilment === 'SHIPPED'
  const delivered = pickup === 'COLLECTED' || (packages.length
    ? packages.every(parcel => parcel.status === 'DELIVERED')
    : shipment?.status === 'DELIVERED' || fulfilment === 'DELIVERED')
  const partial = packages.some(parcel => parcel.status === 'DELIVERED') && !delivered
  const returned = shipment?.status === 'RETURNED' || fulfilment === 'RETURNED'
  const prepared = delivered || partial || inMotion || fulfilment === 'PACKED' || pickup === 'READY' || shipment?.status === 'READY'
  const request = returns?.requests.find(item => item.status === 'REQUESTED' || item.status === 'APPROVED') ?? returns?.requests[0]
  const activeRequest = request?.status === 'REQUESTED' || request?.status === 'APPROVED'

  const steps = [
    { label: 'پرداخت', status: payment === 'REFUNDED' ? 'بازپرداخت شد' : paid ? 'پرداخت شد' : closed ? 'لغو شد' : 'در انتظار پرداخت' },
    { label: 'آماده‌سازی', status: closed ? 'سفارش بسته شد' : prepared ? 'آماده شد' : paid ? fulfilment === 'PROCESSING' ? 'در حال آماده‌سازی' : 'در صف آماده‌سازی' : 'پس از پرداخت' },
    { label: pickup ? 'دریافت حضوری' : 'ارسال', status: pickup ? pickup === 'READY' ? 'آمادهٔ مراجعه' : delivered ? 'دریافت شد' : 'در انتظار آماده‌سازی'
      : returned ? 'برگشت به فرستنده' : delivered ? 'ارسال شد' : partial ? 'ارسال چندبسته‌ای' : inMotion ? 'در مسیر' : closed ? 'سفارش بسته شد' : 'در انتظار ارسال' },
    { label: 'تحویل', status: returned ? 'مرسوله برگشت خورد' : delivered ? 'تحویل داده شد' : partial ? 'بخشی تحویل شد' : closed ? 'سفارش بسته شد' : 'در انتظار تحویل' },
    { label: 'لغو و مرجوعی', status: request ? `${request.kindLabel} · ${request.statusLabel}` : returned ? 'مرسوله برگشت خورد' : 'درخواستی ثبت نشده' },
  ]

  if (activeRequest) return { steps, next: 'وضعیت درخواست را در بخش لغو و مرجوعی پیگیری کنید.', action: '#order-returns', actionLabel: 'مشاهدهٔ درخواست' }
  if (closed) return { steps, next: 'سفارش بسته شده است.', action: request ? '#order-returns' : '', actionLabel: 'مشاهدهٔ نتیجه' }
  if (!paid) return { steps, next: 'برای شروع آماده‌سازی، وضعیت پرداخت را بررسی کنید.', action: '#order-payment', actionLabel: 'مشاهدهٔ وضعیت پرداخت' }
  if (returned) return { steps, next: 'مرسوله به فرستنده برگشته است.', action: shipment && shipment.status !== 'CANCELLED' ? '#order-shipment' : '', actionLabel: 'مشاهدهٔ مرسوله' }
  if (delivered) return { steps, next: returns?.eligibility.return ? 'در صورت نیاز می‌توانید درخواست مرجوعی ثبت کنید.' : 'تحویل سفارش ثبت شده است.', action: returns?.eligibility.return ? '#order-returns' : '', actionLabel: 'مشاهدهٔ گزینه‌های مرجوعی' }
  if (pickup === 'READY') return { steps, next: 'برای دریافت کالا با کد تحویل به فروشگاه مراجعه کنید.', action: '#order-pickup', actionLabel: 'مشاهدهٔ کد تحویل' }
  if (shipment && shipment.status !== 'CANCELLED') return { steps, next: 'وضعیت هر بسته و کدهای رهگیری در بخش مرسوله نمایش داده می‌شود.', action: '#order-shipment', actionLabel: 'مشاهدهٔ مرسوله' }
  return { steps, next: 'وضعیت ارسال یا تحویل حضوری پس از آماده‌شدن کالا در همین صفحه نمایش داده می‌شود.', action: '', actionLabel: '' }
}
