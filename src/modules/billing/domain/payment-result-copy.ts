import { dictionaries } from '@/i18n/dictionaries'
import type { PaymentResultLocale } from './payment-result'
import { paymentResultWestCopy } from './payment-result-copy-west'
import { paymentResultEastCopy } from './payment-result-copy-east'
import { paymentResultRtlCopy } from './payment-result-copy-rtl'

export type PaymentResultCopy = {
  metaTitle: string
  signInTitle: string
  signInBody: string
  notFoundTitle: string
  notFoundBody: string
  refundedTitle: string
  refundedBody: string
  failedTitle: string
  failedBody: string
  paidTitle: string
  paidBody: string
  pendingTitle: string
  pendingBody: string
  storePreparing: string
  otherPreparing: string
  invoice: string
  amount: string
  walletCreditApplied: string
  paidFromWallet: string
  expires: string
  login: string
  openPurchase: string
  membership: string
  service: string
  subscription: string
  requests: string
  purchases: string
  account: string
  viewInvoice: string
  trackOrder: string
  checkAgain: string
  tryAgain: string
  resumePayment: string
}

function existingLabels(locale: 'fa' | 'en') {
  const copy = dictionaries[locale]
  return {
    failedTitle: copy.paymentFailedTitle, paidTitle: copy.paymentSuccessTitle, pendingTitle: copy.paymentPendingTitle,
    invoice: copy.invoice, amount: copy.amount, walletCreditApplied: copy.walletCreditApplied, paidFromWallet: copy.paidFromWallet,
    expires: copy.expires, login: copy.login, subscription: copy.viewSubscription, account: copy.goToDash, viewInvoice: copy.viewInvoice,
    tryAgain: copy.tryAgain,
  }
}

const copies: Record<PaymentResultLocale, PaymentResultCopy> = {
  ...paymentResultWestCopy,
  ...paymentResultEastCopy,
  ...paymentResultRtlCopy,
  fa: {
    ...existingLabels('fa'),
    metaTitle: 'نتیجهٔ پرداخت',
    signInTitle: 'برای مشاهده نتیجه وارد شوید',
    signInBody: 'پس از ورود، وضعیت پرداخت و تحویل در فاکتور شما نمایش داده می‌شود.',
    notFoundTitle: 'فاکتور در حساب شما پیدا نشد',
    notFoundBody: 'فاکتورهای حساب خود را بررسی کنید.',
    refundedTitle: 'پرداخت مسترد شده است',
    refundedBody: 'برگشت وجه این پرداخت ثبت شده است. جزئیات را در فاکتور و گردش حساب خود بررسی کنید.',
    failedBody: 'پرداخت موفق ثبت نشده است. پیش از تلاش دوباره، وضعیت فاکتور و حساب بانکی خود را بررسی کنید.',
    paidBody: 'پرداخت تأیید شد. جزئیات را در فاکتور خود ببینید.',
    pendingBody: 'وضعیت پرداخت هنوز تأیید نشده است. کمی بعد فاکتور خود را دوباره بررسی کنید.',
    storePreparing: 'پرداخت تأیید شد. سفارش در صف آماده‌سازی و تحویل فروشگاه است؛ وضعیت را در فاکتور ببینید.',
    otherPreparing: 'پرداخت تأیید شده است. سرویس یا اعتبار کیف پول در حال آماده‌سازی است؛ وضعیت این فاکتور را دوباره بررسی کنید.',
    openPurchase: 'مشاهده و دریافت',
    membership: 'اشتراک من',
    service: 'پیگیری و مدیریت سرویس',
    requests: 'درخواست‌های من',
    purchases: 'خریدهای من',
    trackOrder: 'پیگیری سفارش',
    checkAgain: 'بررسی دوباره وضعیت',
    resumePayment: 'ادامه پرداخت',
  },
  en: {
    ...existingLabels('en'),
    metaTitle: 'Payment result',
    signInTitle: 'Sign in to view the result',
    signInBody: 'After signing in, your invoice will show the payment and delivery status.',
    notFoundTitle: 'Invoice not found in your account',
    notFoundBody: 'Check your account invoices.',
    refundedTitle: 'Payment refunded',
    refundedBody: 'A refund has been recorded for this payment. Check your invoice and account transactions for details.',
    failedBody: 'A successful payment has not been recorded. Check your invoice and bank account before trying again.',
    paidBody: 'Payment is confirmed. Open your invoice for details.',
    pendingBody: 'The payment status has not been confirmed yet. Check your invoice again shortly.',
    storePreparing: 'Payment is confirmed. Your store order is awaiting fulfillment. Follow its status on the invoice.',
    otherPreparing: 'Payment is confirmed. Your service or wallet credit is still being prepared. Check this invoice again.',
    openPurchase: 'Open your purchase',
    membership: 'My membership',
    service: 'Manage your service',
    requests: 'My requests',
    purchases: 'My purchases',
    trackOrder: 'Track order',
    checkAgain: 'Check status again',
    resumePayment: 'Resume payment',
  },
}

export function paymentResultCopy(locale: PaymentResultLocale) {
  return copies[locale]
}
