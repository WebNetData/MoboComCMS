export const CODE_RECALL_REASONS = {
  INVALID: 'کدهای نامعتبر',
  COMPROMISED: 'افشای کدها',
  SUPPLIER_RECALL: 'فراخوان تأمین‌کننده',
} as const

export type CodeRecallReason = keyof typeof CODE_RECALL_REASONS
