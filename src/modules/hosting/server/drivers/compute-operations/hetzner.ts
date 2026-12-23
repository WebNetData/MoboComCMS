import type { DriverConnection } from '@/modules/hosting/server/drivers/contract'
import type { CloudOperationInput, CloudOperationResult } from '@/modules/hosting/server/drivers/operations'
import { hostingRequest } from '@/modules/hosting/server/drivers/http'
import { hetznerRecoveryInventory, hetznerRestoreOperation } from './hetzner-recovery'
import { includedTraffic, positiveInteger } from '@/modules/hosting/domain/resource-usage'

const uncertain = (): CloudOperationResult => ({ state: 'UNKNOWN', code: 'COMPUTE_RESULT_UNKNOWN' })

/** Hetzner CPU samples use one full vCPU as 100%. Normalize to the server's allocation. */
async function hetznerCpuPercent(serverId: string, cores: unknown, headers: Record<string, string>) {
  if (!positiveInteger(cores)) return undefined
  const end = new Date(), start = new Date(+end - 5 * 60_000)
  const query = new URLSearchParams({ type: 'cpu', start: start.toISOString(), end: end.toISOString(), step: '60' })
  try {
    const response = await hostingRequest('https://api.hetzner.cloud/v1/servers/' + encodeURIComponent(serverId) + '/metrics?' + query, {
      headers, method: 'GET', timeoutMs: 5_000,
    })
    if (response.status < 200 || response.status >= 300) return undefined
    const values: unknown = JSON.parse(response.text).metrics?.time_series?.cpu?.values
    if (!Array.isArray(values) || values.length > 500) return undefined
    let latest = -1, percent: number | undefined
    for (const sample of values) {
      if (!Array.isArray(sample) || sample.length !== 2) continue
      const [timestamp, value] = sample
      if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp * 1000 < +start || timestamp * 1000 > +end || timestamp <= latest) continue
      if (typeof value !== 'string' || !/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value)) continue
      const normalized = Number(value) / cores
      if (!Number.isFinite(normalized) || normalized < 0 || normalized > 100) continue
      latest = timestamp
      percent = normalized
    }
    return percent
  } catch { return undefined }
}

export async function hetznerOperation(
  c: DriverConnection,
  i: CloudOperationInput,
  reference: string,
  inspect: boolean,
): Promise<CloudOperationResult> {
  const api = 'https://api.hetzner.cloud/v1',
    headers = { authorization: 'Bearer ' + c.secret, 'content-type': 'application/json' }
  const call = async (path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', data?: unknown) => {
    const r = await hostingRequest(api + path, {
      headers,
      method,
      body: data === undefined ? undefined : JSON.stringify(data),
      timeoutMs: 30000,
    })
    if (
      r.status === 404 &&
      method === 'GET' &&
      inspect &&
      i.action === 'TERMINATE' &&
      path === '/servers/' + encodeURIComponent(i.resourceId || '')
    )
      return {}
    if (r.status < 200 || r.status >= 300) throw Error('REFUSED')
    return r.text ? JSON.parse(r.text) : {}
  }
  try {
    const data = i.resourceId
      ? await call('/servers/' + encodeURIComponent(i.resourceId))
      : await call('/servers?name=' + encodeURIComponent(i.resourceName))
    const server = i.resourceId
      ? data.server
      : data.servers?.find((s: Record<string, unknown>) => s.name === i.resourceName)
    const owns = (candidate: typeof server) =>
      candidate &&
      (!i.resourceId || String(candidate.id) === i.resourceId) &&
      candidate.name === i.resourceName &&
      candidate.labels?.mobocom === i.namespace
    const own = owns(server)
    if (i.action === 'RESTORE_BACKUP') {
      const resourceId = i.resourceId
      if (!own || !resourceId) return inspect ? uncertain() : { state: 'FAILED', code: 'SERVER_OWNERSHIP' }
      const readOwnedServer = async () => {
        const fresh = (await call('/servers/' + encodeURIComponent(resourceId))).server
        return owns(fresh) ? fresh : null
      }
      return await hetznerRestoreOperation(call, server, i, inspect, reference, readOwnedServer)
    }
    if (inspect) {
      if (i.action === 'TERMINATE' && !server) return { state: 'DONE', code: 'SERVER_REMOVED' }
      if (!own) return uncertain()
      if (i.recoverySnapshotPage && i.resourceId)
        return { state: 'DONE', code: 'RECOVERY_INVENTORY', recovery: await hetznerRecoveryInventory(call, server, i.recoverySnapshotPage) }
      if (i.observe) {
        if (String(server.id) !== i.resourceId || typeof server.status !== 'string') return uncertain()
        const plan = server.server_type
        const cpuPercent = server.status === 'running' ? await hetznerCpuPercent(String(server.id), plan?.cores, headers) : undefined
        return {
          state: 'DONE',
          code: 'SERVER_OBSERVED',
          reading: {
            status: server.status,
            plan: plan?.name,
            cpu: plan?.cores,
            metrics: { receivedBytes: server.ingoing_traffic, sentBytes: server.outgoing_traffic, ...(cpuPercent === undefined ? {} : { cpuPercent }) },
            includedTraffic: includedTraffic(server.outgoing_traffic, server.included_traffic),
            memoryMB: plan?.memory ? plan.memory * 1024 : undefined,
            automaticBackup:
              server.backup_window === null ? false : typeof server.backup_window === 'string' ? true : undefined,
            reverseDns: server.public_net?.ipv4?.dns_ptr,
          },
        }
      }
      if (reference) {
        const action = (await call('/servers/' + server.id + '/actions/' + encodeURIComponent(reference))).action
        if (action?.status === 'error') return uncertain()
        if (action?.status !== 'success') return { state: 'PENDING', code: 'SERVER_TASK_PENDING', reference }
      }
      if (i.action === 'SNAPSHOT') return reference ? { state: 'DONE', code: 'SERVER_SNAPSHOT_READY' } : uncertain()
      if (i.action === 'ENABLE_BACKUP')
        return server.backup_window ? { state: 'DONE', code: 'SERVER_BACKUP_ENABLED' } : uncertain()
      if (i.action === 'SYNC_PLAN')
        return i.plan && server.server_type?.name === i.plan
          ? { state: 'DONE', code: 'SERVER_PLAN_SYNCED' }
          : uncertain()
      if (i.action === 'CREATE' && ['running', 'off'].includes(server.status))
        return {
          state: 'DONE',
          code: 'SERVER_CREATED',
          resourceId: String(server.id),
          data: {
            username: 'root',
            password: i.password,
            ipv4: server.public_net?.ipv4?.ip || '',
            ipv6: server.public_net?.ipv6?.ip || '',
            powerState: server.status === 'running' ? 'RUNNING' : 'STOPPED',
          },
        }
      if (['START', 'UNSUSPEND', 'REBOOT'].includes(i.action) && server.status === 'running' && reference)
        return { state: 'DONE', code: 'SERVER_RUNNING', resourceId: String(server.id), data: { powerState: 'RUNNING' } }
      if (['STOP', 'SHUTDOWN', 'SUSPEND'].includes(i.action) && server.status === 'off')
        return { state: 'DONE', code: 'SERVER_STOPPED', data: { powerState: 'STOPPED' } }
      return uncertain()
    }
    if (i.action === 'CREATE') {
      if (server) return { state: 'FAILED', code: 'SERVER_NAME_EXISTS' }
      if (!i.password || !i.plan || !i.config.image || !i.config.location)
        return { state: 'FAILED', code: 'SERVER_CREATE_CONFIG' }
      const body = {
        name: i.resourceName,
        server_type: i.plan,
        image: i.config.image,
        location: i.config.location,
        labels: { mobocom: i.namespace },
        start_after_create: true,
        user_data:
          '#cloud-config\nchpasswd:\n  expire: false\n  users:\n    - name: root\n      password: ' +
          JSON.stringify(i.password) +
          '\n      type: text\nssh_pwauth: true\n',
      }
      try {
        const created = await call('/servers', 'POST', body)
        return created.action?.id && created.server?.id
          ? {
              state: 'PENDING',
              code: 'SERVER_CREATING',
              reference: String(created.action.id),
              resourceId: String(created.server.id),
            }
          : uncertain()
      } catch {
        return uncertain()
      }
    }
    if (!own) return { state: 'FAILED', code: 'SERVER_OWNERSHIP' }
    if (i.action === 'ENABLE_BACKUP' && server.backup_window) return { state: 'DONE', code: 'SERVER_BACKUP_ENABLED' }
    if (i.action === 'SYNC_PLAN') {
      if (i.plan && server.server_type?.name === i.plan) return { state: 'DONE', code: 'SERVER_PLAN_SYNCED' }
      if (!i.plan || server.status !== 'off') return { state: 'FAILED', code: 'SERVER_MUST_BE_OFF' }
      const targets = await call('/server_types?name=' + encodeURIComponent(i.plan))
      const target = targets.server_types?.find((row: { name: string }) => row.name === i.plan)
      const current = server.server_type
      if (
        !target ||
        !current ||
        !target.architecture ||
        target.architecture !== current.architecture ||
        !(target.cores >= current.cores && target.memory >= current.memory && target.disk >= current.disk)
      )
        return { state: 'FAILED', code: 'SERVER_PLAN_INCOMPATIBLE' }
    }
    const command = (
      {
        SNAPSHOT: 'create_image',
        ENABLE_BACKUP: 'enable_backup',
        SYNC_PLAN: 'change_type',
        START: 'poweron',
        UNSUSPEND: 'poweron',
        STOP: 'poweroff',
        SUSPEND: 'poweroff',
        SHUTDOWN: 'shutdown',
        REBOOT: 'reboot',
      } as Record<string, string>
    )[i.action]
    try {
      const result =
        i.action === 'TERMINATE'
          ? await call('/servers/' + server.id, 'DELETE')
          : command
            ? await call(
                '/servers/' + server.id + '/actions/' + command,
                'POST',
                i.action === 'SNAPSHOT'
                  ? { type: 'snapshot', description: 'mobocom-' + i.operationId }
                  : i.action === 'SYNC_PLAN'
                    ? { server_type: i.plan, upgrade_disk: false }
                    : {},
              )
            : null
      return result?.action?.id
        ? {
            state: 'PENDING',
            code: 'SERVER_TASK_PENDING',
            reference: String(result.action.id),
            resourceId: String(server.id),
          }
        : uncertain()
    } catch {
      return uncertain()
    }
  } catch {
    return inspect ? uncertain() : { state: 'FAILED', code: 'COMPUTE_PREFLIGHT_REFUSED' }
  }
}
