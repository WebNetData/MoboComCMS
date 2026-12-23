import type { DriverConnection } from '@/modules/hosting/server/drivers/contract'
import type { CloudOperationInput, CloudOperationResult } from '@/modules/hosting/server/drivers/operations'
import { hostingRequest } from '@/modules/hosting/server/drivers/http'
import { positiveInteger, type AccountTraffic } from '@/modules/hosting/domain/resource-usage'
import { whmRecovery } from './whm-recovery'

const unknown = (): CloudOperationResult => ({ state: 'UNKNOWN', code: 'WHM_RESULT_UNKNOWN' })
function accountMegabytes(value: unknown, used: boolean): number | undefined {
  if (!used && positiveInteger(value)) return value
  const amount = typeof value === 'string' && (used ? /^[0-9]{1,16}M$/ : /^[0-9]{1,16}M?$/).test(value)
    ? Number.parseInt(value, 10)
    : undefined
  return amount !== undefined && Number.isSafeInteger(amount) ? amount : undefined
}

export async function whmOperation(
  connection: DriverConnection,
  input: CloudOperationInput,
  inspect = false,
  reference = '',
): Promise<CloudOperationResult> {
  const base = new URL(connection.url),
    headers = {
      authorization:
        connection.config.authMode === 'PASSWORD'
          ? 'Basic ' + Buffer.from(connection.username + ':' + connection.secret).toString('base64')
          : 'whm ' + connection.username + ':' + connection.secret,
      'content-type': 'application/x-www-form-urlencoded',
    }
  if (
    base.protocol !== 'https:' ||
    base.pathname !== '/' ||
    base.search ||
    base.hash ||
    base.username ||
    base.password ||
    !['', '2087'].includes(base.port)
  )
    return { state: 'FAILED', code: 'WHM_CONFIG' }
  const user = input.action === 'CREATE' ? input.username : input.resourceId
  if (!user || !/^[a-z][a-z0-9]{1,15}$/.test(user)) return { state: 'FAILED', code: 'WHM_ACCOUNT' }
  async function call(command: string, args: Record<string, string>, write = false) {
    const url = new URL('/json-api/' + command, base)
    url.searchParams.set('api.version', '1')
    if (!write) for (const [k, v] of Object.entries(args)) url.searchParams.set(k, v)
    const r = await hostingRequest(url.href, {
      method: write ? 'POST' : 'GET',
      headers,
      body: write ? new URLSearchParams(args).toString() : undefined,
      timeoutMs: command === 'showbw' ? 5_000 : 30_000,
    })
    let d: Record<string, any>
    try {
      d = JSON.parse(r.text)
    } catch {
      throw Error('INVALID')
    }
 if (r.status !== 200 || ![1, '1'].includes(d?.metadata?.result)) throw Error('REFUSED')
    return d.data
  }
  try {
    // listaccts with exact matching avoids treating denied accountsummary as absence.
    const listed = await call('listaccts', { search: user, searchtype: 'user', searchmethod: 'exact' })
    if (!Array.isArray(listed?.acct)) return unknown()
 const matchingAccounts = listed.acct.filter((a: Record<string, unknown> | null) => a?.user === user)
 const account = matchingAccounts.length === 1 ? matchingAccounts[0] : undefined
    const matches =
      account &&
      account.domain === input.name &&
      (connection.username === 'root' || account.owner === connection.username)
 if (input.recoverySnapshotPage || input.action === 'SNAPSHOT' || input.action === 'RESTORE_BACKUP') {
   const accountReady = Boolean(matches && account.owner === 'root' && [0, '0'].includes(account.suspended))
   const restorePolling = inspect && input.action === 'RESTORE_BACKUP'
   if (input.resourceId !== user || connection.username !== 'root' || (!restorePolling && !accountReady))
     return inspect ? unknown() : { state: 'FAILED', code: 'WHM_OWNERSHIP' }
   return await whmRecovery(call, input, user, inspect, reference, accountReady)
 }
 if (matchingAccounts.length > 1) return unknown()
 if (inspect) {
      if (input.action === 'TERMINATE' && !account) return { state: 'DONE', code: 'WHM_REMOVED' }
      if (!matches) return unknown()
      const suspended = account.suspended === 1 || account.suspended === '1'
      if (input.observe) {
        if (user !== input.resourceId || ![0, 1, '0', '1'].includes(account.suspended)) return unknown()
        const used = accountMegabytes(account.diskused, true)
        const quota = accountMegabytes(account.disklimit, false)
        const period = new Date().toISOString().slice(0, 7)
        const [year, month] = period.split('-')
        const owner = account.owner
        const bandwidth = typeof owner === 'string' && /^[A-Za-z0-9_]{1,32}$/.test(owner)
          ? await call('showbw', {
            search: '^' + user + '$', searchtype: 'user', month: String(Number(month)), year, showres: owner,
          }).catch(() => null)
          : null
        let accountTraffic: AccountTraffic | undefined
        if (bandwidth?.year === Number(year) && bandwidth.month === Number(month) && Array.isArray(bandwidth.acct)) {
          const accounts: Array<Record<string, unknown> | null> = bandwidth.acct
          const rows = accounts.filter(row =>
            row?.user === user && row.maindomain === input.name && row.owner === owner && row.deleted === 0,
          )
          const row = rows.length === 1 ? rows[0] : undefined
          if (typeof row?.totalbytes === 'number' && Number.isSafeInteger(row.totalbytes) && row.totalbytes >= 0)
            accountTraffic = { usedBytes: row.totalbytes, limitBytes: positiveInteger(row.limit) ? row.limit : undefined, period }
        }
        return {
          state: 'DONE',
          code: 'WHM_OBSERVED',
          reading: {
            status: suspended ? 'suspended' : 'active',
            plan: account.plan,
            diskUsed: account.diskused,
            diskLimit: typeof account.disklimit === 'number' && quota !== undefined ? quota + 'M' : account.disklimit,
            metrics: { diskMegabytes: used },
            capacityPercent: used !== undefined && positiveInteger(quota) ? { disk: Math.min(100, used / quota * 100) } : undefined,
            accountTraffic,
          },
        }
      }
      if (input.action === 'SYNC_PLAN')
        return input.plan && account.plan === input.plan ? { state: 'DONE', code: 'WHM_PLAN_SYNCED' } : unknown()
      if (input.action === 'CREATE')
        return suspended
          ? unknown()
          : {
              state: 'DONE',
              code: 'WHM_CREATED',
              resourceId: user,
              data: {
                username: user,
                password: input.password,
                panelUrl: base.origin.replace(':2087', ':2083'),
                ipv4: typeof account.ip === 'string' ? account.ip : '',
              },
            }
      if ((input.action === 'SUSPEND' && suspended) || (input.action === 'UNSUSPEND' && !suspended))
        return { state: 'DONE', code: 'WHM_STATE_CONFIRMED', resourceId: user }
      return unknown()
    }
    if (input.action === 'CREATE') {
      if (account) return { state: 'FAILED', code: 'WHM_ACCOUNT_EXISTS' }
      if (!input.password || !input.plan || !['SHARED', 'CLOUD_HOSTING'].includes(String(input.config.kind)))
        return { state: 'FAILED', code: 'WHM_CREATE_CONFIG' }
      try {
        await call(
          'createacct',
          {
            username: user,
            domain: input.name,
            password: input.password,
            plan: input.plan,
            contactemail: input.email || '',
            hasshell: '0',
          },
          true,
        )
      } catch {
        return unknown()
      }
    } else {
      if (!matches) return { state: 'FAILED', code: 'WHM_OWNERSHIP' }
      if (input.action === 'SYNC_PLAN') {
        if (!input.plan || !/^[A-Za-z0-9_.-]{1,128}$/.test(input.plan))
          return { state: 'FAILED', code: 'WHM_PLAN_INVALID' }
        if (account.plan === input.plan) return { state: 'DONE', code: 'WHM_PLAN_SYNCED' }
        if (![0, '0'].includes(account.suspended)) return { state: 'FAILED', code: 'WHM_NOT_ACTIVE' }
      }
      const command = (
        {
          SYNC_PLAN: 'changepackage',
          SUSPEND: 'suspendacct',
          UNSUSPEND: 'unsuspendacct',
          TERMINATE: 'removeacct',
        } as Record<string, string>
      )[input.action]
      if (!command) return { state: 'FAILED', code: 'WHM_UNSUPPORTED' }
      try {
        await call(
          command,
          {
            user,
            ...(input.action === 'SYNC_PLAN' ? { pkg: input.plan! } : {}),
            ...(input.action === 'SUSPEND' ? { reason: 'MoboCom service suspension' } : {}),
          },
          true,
        )
      } catch {
        return unknown()
      }
    }
    return { state: 'PENDING', code: 'WHM_CONFIRMING', resourceId: user, reference: user }
  } catch {
    return inspect ? unknown() : { state: 'FAILED', code: 'WHM_PREFLIGHT_REFUSED' }
  }
}
