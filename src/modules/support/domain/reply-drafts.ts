import { containsExpertSecret } from '@/modules/support/domain/expert-order-ticket'

export type OrderReplyContext = { orderNumber: number; products: { name: string; variant: string }[] }
export const ORDER_REPLY_DRAFTS = [
  { id: 'review', label: 'اطلاع از بررسی سفارش', purpose: 'message' },
  { id: 'details', label: 'درخواست توضیح بیشتر', purpose: 'detail' },
  { id: 'received', label: 'دریافت توضیحات مشتری', purpose: 'message' },
  { id: 'provider', label: 'پیگیری سرویس ارائه‌دهنده', purpose: 'message' },
  { id: 'aftercare', label: 'راهنمای پیگیری نتیجه', purpose: 'message' },
] as const

const plain = (value: string) => value.replace(/[\u0000-\u001f\u007f<>]/gu, '').trim().slice(0, 100)
export function orderReplyDraft(id: string, context: OrderReplyContext) {
  const template = ORDER_REPLY_DRAFTS.find(template => template.id === id)
  if (!template || !Number.isSafeInteger(context.orderNumber) || context.orderNumber <= 0) return null
  const products = context.products.slice(0, 5).map(product => `${plain(product.name)}${product.variant ? ` (${plain(product.variant)})` : ''}`).filter(Boolean)
  const subject = `سفارش ${context.orderNumber.toLocaleString('fa-IR')}${products.length ? `، ${products.join('، ')}` : ''}`
  const text = {
    review: `سلام. ${subject} در حال بررسی است. ادامهٔ پیگیری و پرسش‌های مربوط به انجام آن را در همین گفت‌وگو با شما در میان می‌گذاریم.`,
    details: `سلام. برای ادامهٔ ${subject}، لطفاً توضیح غیرمحرمانهٔ بیشتری دربارهٔ نیاز خود بنویسید تا بتوانیم درخواست را دقیق‌تر بررسی کنیم.`,
    received: `سلام. توضیحات شما دربارهٔ ${subject} دریافت شد. ادامهٔ پیگیری را از همین گفت‌وگو به شما اطلاع می‌دهیم.`,
    provider: `سلام. ${subject} را با سرویس ارائه‌دهنده پیگیری می‌کنیم. پس از روشن‌شدن نتیجه، جزئیات را در همین سفارش اطلاع می‌دهیم.`,
    aftercare: `سلام. برای پیگیری نتیجهٔ ${subject}، لطفاً مشکل مشاهده‌شده و مرحله‌ای را که به آن رسیده‌اید در همین گفت‌وگو شرح دهید.`,
  }[template.id]
  // The same ordinary-message rule remains authoritative at the server send
  // boundary. A catalog title cannot turn a template into a credential request.
  if (text.length > 1500 || containsExpertSecret(text)) return null
  return { text, purpose: template.purpose }
}
