export type SmsConnection = {
  state: 'UNMONITORED' | 'AWAITING' | 'ONLINE' | 'STALE'
  intervalSeconds: number | null
  configVersion: number
  sourceVersion: number
  lastSeenAt: string | null
  canConfigure: boolean
}

export function smsConnection(source: {
  version: number; heartbeatIntervalSeconds: number | null; heartbeatConfigVersion: number
  heartbeatSourceVersion: number | null; heartbeatAt: Date | null
}, now: Date, canConfigure: boolean): SmsConnection {
  const intervalSeconds = source.heartbeatIntervalSeconds
  const last = source.heartbeatSourceVersion === source.version ? source.heartbeatAt : null
  return {
    state: intervalSeconds === null ? 'UNMONITORED' : !last ? 'AWAITING' : +now - +last <= intervalSeconds * 3000 ? 'ONLINE' : 'STALE',
    intervalSeconds, configVersion: source.heartbeatConfigVersion, sourceVersion: source.version,
    lastSeenAt: last?.toISOString() ?? null, canConfigure,
  }
}
