import { recoveryActionLabel } from './recovery'
import type { DnsRecordChange, DnsRecordEvidence } from './dns-records'

export type ServiceHistoryEntry = {
  id: string
  source: 'record' | 'provider' | 'notice'
  kind: string
  status: string
  detail?: string
  createdAt: string
  updatedAt: string | null
  verificationStartedAt?: string
  dnsRecordChange?: DnsRecordChange
  dnsRecordNote?: string
  dnsRecordEvidence?: DnsRecordEvidence
}

export type ServiceHistoryPage = { rows: ServiceHistoryEntry[]; next: string | null }

export const walletRenewalFailureDetail = 'تمدید خودکار از کیف پول ناموفق بود.'
export const walletRenewalFailureActionPrefix = (id: number) => `renew:wallet-failed:${id}:`

export const operationStages = {
  'hosting.operation.queued': 'درخواست در صف ثبت شد',
  'hosting.operation.dispatch': 'ارسال درخواست آغاز شد',
  'hosting.operation.inspect': 'بررسی نزد ارائه‌دهنده آغاز شد',
  'hosting.operation.result': 'پاسخ پردازش شد',
  'hosting.operation.reconcile': 'بررسی دوباره درخواست شد',
  'hosting.operation.retry': 'تلاش دوباره ثبت شد',
  'hosting.operation.blocked': 'عملیات برای بررسی متوقف شد',
} as const

export type OperationHistoryPage = {
  rows: { id: number; stage: keyof typeof operationStages; at: string }[]
  next: number | null
}

export const historyActionLabels: Record<string, string> = {
  TRAFFIC: 'ترافیک اضافه', UPGRADE: 'ارتقای پلن', RENEW: 'تمدید',
  PROVISION: 'ساخت روی سامانه', CREATE: 'ساخت سرویس', DELIVER: 'تحویل سرویس',
  NOTE: 'به‌روزرسانی اطلاعات', SUSPEND: 'تعلیق', UNSUSPEND: 'رفع تعلیق', TERMINATE: 'حذف سرویس',
  START: 'روشن کردن سرور', STOP: 'خاموش کردن سرور', SHUTDOWN: 'خاموش کردن امن',
  REBOOT: 'راه‌اندازی مجدد', SNAPSHOT: 'ایجاد نسخهٔ پشتیبان', ENABLE_BACKUP: 'فعال‌سازی پشتیبان خودکار',
  RESTORE_BACKUP: recoveryActionLabel, SYNC_PLAN: 'همگام‌سازی پلن',
  REGISTER: 'ثبت در رجیستری', TRANSFER: 'انتقال', NAMESERVERS: 'تغییر نیم‌سرورها',
  SET_NAMESERVERS: 'تغییر نیم‌سرورها', DNS_RECORD: 'رکورد DNS', AUTHCODE: 'درخواست کد انتقال',
  CANCEL: 'لغو', EXPIRE: 'انقضا',
}

export const historyStatusLabels: Record<string, string> = {
  WAITING: 'در انتظار', QUEUED: 'در صف اجرا', RUNNING: 'در حال اجرا',
  PENDING: 'در انتظار تأیید میزبان', UNKNOWN: 'نتیجه در حال بررسی پشتیبانی',
  BLOCKED: 'نیازمند بررسی پشتیبانی', FAILED: 'انجام نشد', DONE: 'تکمیل شد',
  SUPERSEDED: 'جایگزین شد',
}
