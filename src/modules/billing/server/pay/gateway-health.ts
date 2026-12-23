import { payGatewayBucketMinutes, payGatewayOutcome, payGatewayWindowMinutes, type PayGatewayHealth, type PayGatewayHealthPoint } from '@/modules/billing/domain/pay-gateway-health'
import { PayError } from '@/modules/billing/domain/pay'
import { payContext, payTransaction, type PayActor } from './context'

const bucketSize = payGatewayBucketMinutes * 60_000
const bucketCount = payGatewayWindowMinutes / payGatewayBucketMinutes
const observationLimit = 10_000
const gatewayLimit = 100
const gatewaySelect = { id: true, name: true, provider: true, active: true } as const
const seriesKey = (ref: string, provider: string) => `${ref}/${provider}`

function reference(ref: string, provider: string) {
  if (!/^[A-Z_]{1,40}$/.test(provider)) return null
  if (ref === 'env:' + provider) return { ref, provider, id: null }
  if (!/^db:[1-9]\d{0,9}$/.test(ref)) return null
  const id = Number(ref.slice(3))
  return id <= 2_147_483_647 ? { ref, provider, id } : null
}

function emptySeries(start: number): PayGatewayHealthPoint[] {
  return Array.from({ length: bucketCount }, (_, index) => ({
    at: new Date(start + index * bucketSize).toISOString(),
    ready: 0, failed: 0, unknown: 0, starting: 0,
  }))
}

/** Counts the latest recorded start state per payment. This projection neither probes providers nor changes routing. */
export async function payGatewayHealth(actor: PayActor, asOf = new Date()): Promise<PayGatewayHealth> {
  if (actor.machine) throw new PayError('نشست مدیریت لازم است', 403)
  return payTransaction(async tx => {
    await payContext(actor, tx, 'mobocom-pay.manage')
    const start = Math.floor(+asOf / bucketSize) * bucketSize - (bucketCount - 1) * bucketSize
    const startsAt = new Date(start)
    const [observations, configured] = await Promise.all([
      tx.payPayment.findMany({
        where: {
          gatewayAttemptAt: { gte: startsAt, lt: asOf },
          gatewayAttemptRef: { not: '' },
          gatewayAttemptStatus: { in: Object.keys(payGatewayOutcome) },
        },
        orderBy: [{ gatewayAttemptAt: 'desc' }, { id: 'desc' }],
        take: observationLimit + 1,
        select: { gatewayAttemptAt: true, gatewayAttemptRef: true, gatewayAttemptProvider: true, gatewayAttemptStatus: true },
      }),
      tx.gateway.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        take: gatewayLimit + 1,
        select: gatewaySelect,
      }),
    ])
    let truncated = observations.length > observationLimit || configured.length > gatewayLimit
    const series = new Map<string, { ref: string; provider: string; id: number | null; points: PayGatewayHealthPoint[] }>()
    for (const row of observations.slice(0, observationLimit)) {
      if (!row.gatewayAttemptAt) continue
      const owner = reference(row.gatewayAttemptRef, row.gatewayAttemptProvider)
      const outcome = payGatewayOutcome[row.gatewayAttemptStatus as keyof typeof payGatewayOutcome]
      if (!owner || !outcome) continue
      const key = seriesKey(owner.ref, owner.provider)
      let gateway = series.get(key)
      if (!gateway) {
        if (series.size >= gatewayLimit) { truncated = true; continue }
        gateway = { ...owner, points: emptySeries(start) }
        series.set(key, gateway)
      }
      gateway.points[Math.floor((+row.gatewayAttemptAt - start) / bucketSize)][outcome]++
    }

    for (const row of configured) {
      const ref = `db:${row.id}`
      const key = seriesKey(ref, row.provider)
      if (series.has(key)) continue
      if (series.size >= gatewayLimit) { truncated = true; break }
      series.set(key, { ref, provider: row.provider, id: row.id, points: emptySeries(start) })
    }

    const definitions = new Map(configured.map(row => [row.id, row]))
    const otherIds = [...new Set([...series.values()].flatMap(row => row.id !== null && !definitions.has(row.id) ? [row.id] : []))]
    if (otherIds.length) {
      const historical = await tx.gateway.findMany({ where: { id: { in: otherIds } }, select: gatewaySelect })
      for (const row of historical) definitions.set(row.id, row)
    }
    return {
      memberId: actor.id, asOf: asOf.toISOString(), startsAt: startsAt.toISOString(),
      windowMinutes: payGatewayWindowMinutes, bucketMinutes: payGatewayBucketMinutes, truncated,
      gateways: [...series].map(([key, { ref, id, provider, points }]) => {
        const definition = id !== null ? definitions.get(id) : undefined
        const current = definition?.provider === provider ? definition : undefined
        return { key, ref, provider, label: current?.name || provider, active: current?.active ?? null, points }
      }),
    }
  })
}
