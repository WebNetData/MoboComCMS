/** Only these locally generated reasons may be shown for confidential transactions. */
export const SMS_SKIP_REASONS = {
  EVENT_DISABLED: 'ارسال این رویداد در پنل پیامک خاموش است',
  PANEL_NOT_READY: 'تنظیمات عمومی پیامک آماده نیست',
  MODULE_DISABLED: 'ماژول رویداد غیرفعال است',
  RECIPIENT_INELIGIBLE: 'حساب فعال با شمارهٔ معتبر و تأییدشده برای این رویداد لازم است',
  RECIPIENT_OPTOUT: 'گیرنده دریافت این نوع پیامک را غیرفعال کرده است',
  TRANSACTION_CHANGED: 'اطلاعات گیرنده با تراکنش فعلی مطابقت ندارد',
} as const
export type SmsSkipReason = keyof typeof SMS_SKIP_REASONS

const LOCAL_ERRORS = [...Object.values(SMS_SKIP_REASONS), 'ماژول غیرفعال است', 'شماره موبایل نامعتبر', 'پنل پیامک تنظیم نشده است', 'محدودیت ارسال خودکار پیامک', 'ماژول پیش از ارسال غیرفعال شد', 'اتصال به IPPanel برقرار نشد', 'IPPanel transport error', 'IPPanel acknowledgement missing']
export function safeSmsError(error: string): string {
  if (!error) return ''
  if (LOCAL_ERRORS.includes(error as typeof LOCAL_ERRORS[number]) || /^IPPanel HTTP \d{3}( · code \d{3}-\d{1,6})?$/.test(error)) return error
  return 'جزئیات خطا برای حفظ محرمانگی پنهان است؛ وضعیت و شناسهٔ ارسال را بررسی کنید'
}
