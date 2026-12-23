export const payGatewayBucketMinutes = 5
export const payGatewayWindowMinutes = 60

export type PayGatewayHealthPoint = {
  at: string
  ready: number
  failed: number
  unknown: number
  starting: number
}

export type PayGatewayHealth = {
  memberId: number
  asOf: string
  startsAt: string
  bucketMinutes: number
  windowMinutes: number
  truncated: boolean
  gateways: {
    key: string
    ref: string
    label: string
    provider: string
    active: boolean | null
    points: PayGatewayHealthPoint[]
  }[]
}

export const payGatewayOutcome = {
  READY: 'ready',
  FAILED: 'failed',
  UNKNOWN: 'unknown',
  STARTING: 'starting',
} as const
