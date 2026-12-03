import type { NotificationCopyStatus } from '@/modules/notifications/domain/copy-status'
export type MessageReceipt = { viewedAt: string | null; sms?: NotificationCopyStatus; smsGrouped?: boolean }

export type ExpertOrderTicket = {
  id: number
  status: string
  version: number | null
  messages: { id: number; staff: boolean; text: string; receipt?: MessageReceipt; createdAt?: string; attachments?: { id: number; name: string; mimeType: string; size: number; url: string }[] }[]
}

export const EXPERT_TICKET_SECURITY = 'رمز عبور، کد ورود و کد تأیید دومرحله‌ای را در تیکت ارسال نکنید.'

/** Ordinary conversation is not a credential channel; requested secrets have a separate encrypted input. */
export const containsExpertSecret = (text: string) => /^[\p{Nd}\s-]{4,16}$/u.test(text.trim()) || /(?:\b(?:password|passcode|otp|2fa|mfa|verification code|login code|recovery code)\b|پسورد|گذرواژه|رمز\s*(?:عبور|ایمیل|حساب|ورود|یک[\s‌-]*بار)|رمز\s*(?:من|[:：=])|کد\s+(?:ورود|ت[اأ]یید|بازیابی|دومرحله))/iu.test(text)

export const EXPERT_AUTHENTICATION_REQUEST = 'لطفاً تأیید دومرحله‌ای را در برنامه یا سایت اصلی سرویس انجام دهید و فقط نتیجه را در این تیکت اعلام کنید.'
