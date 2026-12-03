export const PAUSE_REQUEST_REASONS = {
  CUSTOMER_UNAVAILABLE: 'فعلاً برای ادامهٔ رسیدگی در دسترس نیستم',
  ACCOUNT_CHECK: 'باید وضعیت حساب یا مشخصات سرویس را بررسی کنم',
  NEED_TIME: 'برای ادامهٔ این خدمت به زمان بیشتری نیاز دارم',
} as const
export const PAUSE_DECLINE_REASONS = {
  CANNOT_INTERRUPT: 'این مرحله را نمی‌توان در میانهٔ کار متوقف کرد',
  ALREADY_FINISHED: 'این مرحلهٔ رسیدگی پایان یافته است',
  PLEASE_CONTACT: 'برای تعیین زمان مناسب، در گفت‌وگوی سفارش هماهنگ کنید',
} as const
export type PauseRequestStatus = 'REQUESTED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | 'OBSOLETE'
export type PauseRequestView = {
  id: number; version: number; reason: keyof typeof PAUSE_REQUEST_REASONS; until: string;
  status: PauseRequestStatus; createdAt: string; expiresAt: string; decidedAt: string | null;
  decisionReason: keyof typeof PAUSE_DECLINE_REASONS | ''; appliedWorkVersion: number | null;
}
export type OrderPauseRequestsView = {
  version: 1; asOf: string; canRequest: boolean; canDecide: boolean; canAccept: boolean;
  work: { version: number; status: string; holdUntil: string | null } | null;
  requests: PauseRequestView[];
}
