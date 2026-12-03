export type FulfillmentQualityEvaluation = { rating: number; recordedAt: string }

export type FulfillmentQualityLine = {
  lineId: number
  name: string
  variantName: string
  accountLabel: string
  rating: number | null
  recordedAt: string | null
}
