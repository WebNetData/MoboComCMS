export const FILE_RECALL_REASONS = {
  CORRUPT: 'فایل آسیب‌دیده',
  WRONG_FILE: 'فایل اشتباه',
  WITHDRAWN: 'پس‌گرفتن فایل',
} as const

export type FileRecallReason = keyof typeof FILE_RECALL_REASONS
