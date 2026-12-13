export const smsFormatHints: Record<string, string> = {
  EXTRA_SEPARATOR: 'علامت جداکنندهٔ اضافی در متن ملت دیده شد. شکست خط را حفظ کنید یا به فاصله تبدیل کنید.',
  EXTRA_WRAPPER: 'متن ملت با گیومهٔ اضافه رسیده است. مقدار پیام را دوباره داخل گیومه نگذارید.',
  EXTRA_TEXT: 'متن اضافه کنار پیام ملت دیده شد. نام فرستنده، ساعت گوشی و توضیحات را به متن بانک اضافه نکنید.',
  JOINED_FIELDS: 'مانده و تاریخ به هم چسبیده‌اند. در برنامهٔ گوشی، بین خط‌های پیامک فاصله یا خط جدید بگذارید.',
  UNRESOLVED_PLACEHOLDER: 'به‌جای متن پیامک، خودِ {msg} رسید. در برنامهٔ گوشی، متغیر متن پیامک را برای فیلد sms انتخاب کنید.',
  ENCODED_SMS: 'متن پیامک کدگذاری شده است. در برنامهٔ گوشی، متن اصلی پیامک را در فیلد sms بدنهٔ JSON بفرستید.',
  BALANCE_LABEL_MISSING: 'عبارت «مانده» در متن دریافتی نیست. ارسال متن کامل پیامک را در گوشی بررسی کنید.',
  ACCOUNT_LABEL_MISSING: 'عبارت «حساب» در متن دریافتی نیست. قالب منبع و متن ارسالی گوشی را مقایسه کنید.',
  DEPOSIT_LABEL_MISSING: 'عبارت «واریز» در متن دریافتی نیست. نوع تراکنش و فیلتر گوشی را بررسی کنید.',
}

const rejectionLabels: Record<string, string> = {
  ...smsFormatHints,
  INVALID_CONFIG: 'الگوی نامعتبر', INVALID_MESSAGE: 'متن پیامک نامعتبر',
  NO_UNIQUE_MATCH: 'عدم تطابق با الگوی پیامک', INVALID_AMOUNT: 'مبلغ نامعتبر',
  ACCOUNT_MISMATCH: 'شمارهٔ حساب نامعتبر یا مشترک',
}
export const smsRejectionLabel = (code: string) => rejectionLabels[code.replace(/^SMS_FORWARDER_/, '')] ?? 'خطای ثبت‌شده'
