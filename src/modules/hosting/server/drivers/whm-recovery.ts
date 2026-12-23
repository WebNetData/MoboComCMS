import { recoveryBindingSupported, recoveryTargetId, whmBackupSessionId } from '@/modules/hosting/domain/recovery'
import type { CloudOperationInput, CloudOperationResult } from './operations'

type Reply = Record<string, unknown> | undefined
type Call = (command: string, args: Record<string, string>) => Promise<Reply>
const backupRoot = '/var/lib/mobocom/whm-recovery'
const unresolved = (): CloudOperationResult => ({ state: 'UNKNOWN', code: 'WHM_RECOVERY_UNCONFIRMED' })
const pending = (reference: string): CloudOperationResult => ({ state: 'PENDING', code: 'WHM_RECOVERY_PENDING', reference })
const restoreStates = ['PENDING', 'TRANSFER_PENDING', 'TRANSFER_INPROGRESS', 'RESTORE_PENDING', 'RESTORE_INPROGRESS']

function logLines(value: unknown) {
  return typeof value === 'string' && value.length <= 1_000_000
    ? value.trim().split(/\r?\n/)
    : []
}

async function archiveVerified(call: Call, reference: string, path: string, completed?: Reply) {
  const state = completed ?? await call('get_pkgacct_session_state', { session_id: reference })
  if (state?.state !== 'COMPLETED' || (state.exit_code !== undefined && state.exit_code !== 0 && state.exit_code !== '0')) return false
  const result = await call('fetch_pkgacct_master_log', { session_id: reference })
  const lines = []
  for (const raw of logLines(result?.log)) {
    let line = raw.trim()
    if (line.startsWith('{')) {
      try {
        const event = JSON.parse(line)
        if (/^(?:error|failed|fatal|stderr|warning|warn)$/i.test(String(event?.type))) return false
        line = typeof event?.contents === 'string' ? event.contents : ''
      } catch {
        return false
      }
    }
    lines.push(line.replace(/^\[[^\]\r\n]+\]\s*/, '').trim())
  }
  const archive = lines.filter(line => line.startsWith('pkgacctfile is: '))
  return archive.length === 1 && archive[0] === 'pkgacctfile is: ' + path &&
    lines.includes('pkgacct completed') && !lines.some(line => /^(?:ERROR|FATAL|WARN(?:ING)?)\b/i.test(line))
}

function restoreConfirmed(value: unknown, user: string) {
  const events = []
  for (const line of logLines(value)) {
    if (!line.trim()) continue
    try {
      const event = JSON.parse(line)
      if (event?.type === 'control' && event.contents?.queue === 'RESTORE') events.push(event.contents)
    } catch {
      return false
    }
  }
  const items = events.filter(event => event.action === 'process-item')
  const successes = events.filter(event => event.action === 'success-item')
  if (items.length !== 1 || successes.length !== 1 || items[0].item !== user || successes[0].item !== user ||
      typeof items[0].logfile !== 'string' || items[0].logfile !== successes[0].logfile ||
      events.some(event => ['failure-item', 'failed-item', 'error-item', 'skip-item'].includes(event.action))) return false
  const counts = successes[0].msg
  return counts?.warnings === 0 && counts.skipped_items === 0 && counts.altered_items === 0 && counts.dangerous_items === 0
}

export async function whmRecovery(
  call: Call, input: CloudOperationInput, user: string, inspect: boolean, reference: string, accountReady: boolean,
): Promise<CloudOperationResult> {
  if (!recoveryBindingSupported('CPANEL', user, '', '', 'root') || input.username !== user)
    return inspect ? unresolved() : { state: 'FAILED', code: 'WHM_RECOVERY_ACCOUNT' }
  if (input.recoverySnapshotPage) {
    return { state: 'DONE', code: 'WHM_RECOVERY_INVENTORY', recovery: {
      images: [], snapshotPage: input.recoverySnapshotPage, hasOlderSnapshots: false, readiness: 'ready',
    } }
  }
  const backup = input.action === 'SNAPSHOT'
  const id = backup ? input.operationId : input.restoreImageId
  if (!recoveryTargetId('CPANEL', id)) return inspect ? unresolved() : { state: 'FAILED', code: 'WHM_RECOVERY_ARCHIVE' }
  const directory = backupRoot + '/' + id
  const path = directory + '/cpmove-' + user + '.tar.gz'

  if (inspect) {
    if (!whmBackupSessionId(reference)) return unresolved()
    if (backup) {
      const result = await call('get_pkgacct_session_state', { session_id: reference })
      if (['PENDING', 'INPROGRESS', 'RUNNING'].includes(String(result?.state))) return pending(reference)
      if (result?.state !== 'COMPLETED' || !await archiveVerified(call, reference, path, result)) return unresolved()
      return { state: 'DONE', code: 'WHM_BACKUP_CONFIRMED', reference, resourceId: user }
    }
    const args = { transfer_session_id: reference }
    const result = await call('get_transfer_session_state', args)
    if (restoreStates.includes(String(result?.state_name))) return pending(reference)
    if (result?.state_name !== 'COMPLETED' || !accountReady) return unresolved()
    const report = await call('fetch_transfer_session_log', { ...args, logfile: 'master.log' })
    return restoreConfirmed(report?.log, user)
      ? { state: 'DONE', code: 'RESTORE_CONFIRMED', reference, resourceId: user }
      : unresolved()
  }

  if (!backup && (!whmBackupSessionId(input.restoreBackupSession) || !await archiveVerified(call, input.restoreBackupSession, path)))
    return { state: 'FAILED', code: 'WHM_RECOVERY_ARCHIVE' }
  try {
    const response = backup
      ? await call('start_background_pkgacct', {
        user, tarroot: directory, compressionsetting: 'compress', skipresellerconfig: '1', skipshell: '1',
        skipapitokens: '1', skipauthnlinks: '1',
      })
      : await call('start_local_cpmove_restore', {
        cpmovepath: path, username: user, restricted: '1', overwrite: '1', delete_archive: '0',
      })
    const nextReference = backup ? response?.session_id : response?.transfer_session_id
    return whmBackupSessionId(nextReference) ? pending(nextReference) : unresolved()
  } catch {
    return unresolved()
  }
}
