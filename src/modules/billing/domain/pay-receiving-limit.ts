export type PayReceivingUsage = {
  day: string
  limitRial: string | null
  paidRial: string
  reservedRial: string
  remainingRial: string | null
  exceededRial: string
}

export type AdminPayReceivingUsage = PayReceivingUsage & { version: number }
