const rejectionLabels: Record<string, string> = {
  INVALID_CONFIG: 'الگوی نامعتبر', INVALID_MESSAGE: 'متن پیامک نامعتبر',
  NO_UNIQUE_MATCH: 'عدم تطابق با الگوی پیامک', INVALID_AMOUNT: 'مبلغ نامعتبر',
  ACCOUNT_MISMATCH: 'شمارهٔ حساب نامعتبر یا مشترک',
}
export const smsRejectionLabel = (code: string) => rejectionLabels[code.replace(/^SMS_FORWARDER_/, '')] ?? 'خطای ثبت‌شده'
