import type { SmsEventDef, SmsEventSetting } from '@/modules/sms/domain/sms'
import type { OtpGroup, OtpTemplate } from '@/modules/sms/domain/templates'

export type EventSetting = SmsEventSetting
export type EventDef = SmsEventDef & { group: string }
export type Config = {
  revision: string
  problems: string[]
  otpReady: boolean
  enabled: boolean
  apiKey: string
  hasKey: boolean
  ready: boolean
  fromNumber: string
  otpLogin: boolean
  otpPattern: string
  otpParam: string
  otpText: string
  otpTemplates: Record<OtpGroup, OtpTemplate>
  otpTemplateOverrides: Record<OtpGroup, boolean>
  adminPhones: string[]
  events: Record<string, EventSetting>
}
export type Log = { id: number; phone: string; event: string; kind: string; body: string; status: string; error: string; providerId: string | null; createdAt: string }
export type Tab = 'overview' | 'settings' | 'events' | 'send' | 'log'
export type Diagnostics = {
  jobs: { pending: number; failed: number; oldestPendingAt: string | null }
  runtime: { status: 'INTERNAL_CONFIGURED' | 'EXTERNAL_REQUIRED' | 'INACTIVE'; lastHeartbeatAt: string | null; lastQueueClaimAt?: string | null }
}
export type MappingRow = { key: string; name: string; source: string }
export type MappingDrafts = Record<string, MappingRow[] | null>
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number }
export type RunSmsAction = <T>(action: string, body: Record<string, unknown>, busyKey?: string) => Promise<ActionResult<T>>

export const smsStatuses: Record<string, string> = {
  SENT: 'پذیرفته‌شده در پنل', FAILED: 'ناموفق', SKIPPED: 'ارسال نشد', SENDING: 'در حال ارسال', UNKNOWN: 'نتیجه نامشخص',
}
export const fa = (value: number) => value.toLocaleString('fa-IR')
export const smsDate = (value: string | null | undefined) => value ? new Date(value).toLocaleString('fa-IR') : 'ثبت نشده'
export const smsSources = (event: EventDef) => [...new Set([...event.vars, 'brand'])]
export const paramNameValid = (name: string) => /^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(name)
export const maxPatternParams = 20

export function validMapping(event: EventDef, rows: MappingRow[]): boolean {
  const allowed = new Set(smsSources(event))
  const unique = new Set(rows.map(row => row.name.trim()))
  return rows.length <= maxPatternParams && unique.size === rows.length &&
    rows.every(row => paramNameValid(row.name.trim()) && allowed.has(row.source))
}

export function savedEventReadiness(config: Config, event: EventDef, setting: EventSetting | undefined) {
  if (!setting?.enabled) return 'رویداد خاموش است'
  if (!config.enabled) return 'ارسال پیامک خاموش است'
  if (!config.ready) return 'اتصال پیامک کامل نیست'
  if (event.audience === 'admin' && !config.adminPhones.length) return 'شمارهٔ مدیر ثبت نشده'
  return 'پیکربندی ارسال آماده است'
}
