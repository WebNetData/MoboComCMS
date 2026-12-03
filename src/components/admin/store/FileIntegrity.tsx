const statusLabels: Record<string, string> = {
  OK: 'فایل سالم است',
  MISSING: 'فایل در فضای ذخیره‌سازی پیدا نشد',
  CHANGED: 'محتوای فایل با نسخهٔ بارگذاری‌شده متفاوت است',
  UNREADABLE: 'خواندن فایل امکان‌پذیر نبود',
}

export type IntegrityFields = { integrityStatus?: string; integrityCheckedAt?: string | null }

export default function FileIntegrity({ integrityStatus, integrityCheckedAt }: IntegrityFields) {
  const label = statusLabels[integrityStatus || '']
  if (!label || !integrityCheckedAt) return <small>در انتظار نخستین بررسی سلامت</small>
  const checkedAt = new Date(integrityCheckedAt)
  return <small>{label} · <time dateTime={integrityCheckedAt}>{checkedAt.toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })}</time></small>
}
