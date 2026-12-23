export type SmsConnection = {
  state: 'UNMONITORED' | 'AWAITING' | 'ONLINE' | 'STALE'
  intervalSeconds: number | null
  configVersion: number
  sourceVersion: number
  lastSeenAt: string | null
  canConfigure: boolean
}

type SmsHeartbeatObservation = {
  version: number; heartbeatIntervalSeconds: number | null; heartbeatConfigVersion: number
  heartbeatSourceVersion: number | null; heartbeatAt: Date | null
}

export function smsConnection(source: SmsHeartbeatObservation, now: Date, canConfigure: boolean): SmsConnection {
  const intervalSeconds = source.heartbeatIntervalSeconds
  const last = source.heartbeatSourceVersion === source.version ? source.heartbeatAt : null
  return {
    state: intervalSeconds === null ? 'UNMONITORED' : !last ? 'AWAITING' : +now - +last <= intervalSeconds * 3000 ? 'ONLINE' : 'STALE',
    intervalSeconds, configVersion: source.heartbeatConfigVersion, sourceVersion: source.version,
    lastSeenAt: last?.toISOString() ?? null, canConfigure,
  }
}

/** Use liveness only after the candidate's SMS configuration has been verified. */
export function preferLiveSmsDestinations<T extends { sms: SmsHeartbeatObservation[] }>(pool: T[], now: Date): T[] {
  const observed = pool.map(candidate => ({ candidate, states: candidate.sms.map(source => smsConnection(source, now, false).state) }))
  if (!observed.some(item => item.states.includes('ONLINE'))) return pool
  return observed.filter(item => item.states.some(state => state !== 'STALE')).map(item => item.candidate)
}
