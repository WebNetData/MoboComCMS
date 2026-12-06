import { runQueue } from '../../src/modules/operations/server/queue'
import { engineeringApproval, reconcileEngineeringRuns } from '../../src/modules/ai/server/engineering'
import { db } from '../../src/platform/database/prisma'
import { packageActivationAuthority, recordPackageActivationOutcome } from '../../src/modules/packages/server/code-apply/activation'

async function main() {
  if (process.argv[2] === '--check') { await db.aiEngineeringRun.count(); process.stdout.write(JSON.stringify({ ready: true, queue: 'BackgroundJob', productionActions: false })); return }
  if (process.argv[2] === '--approval') {
    const operation = process.argv[3]
    if (!['promote', 'rollback', 'publish', 'repair'].includes(operation)) throw new Error('Unknown approval operation')
    const receipt = await engineeringApproval(process.argv[4], operation as 'promote' | 'rollback' | 'publish' | 'repair')
    process.stdout.write(JSON.stringify(receipt)); return
  }
  if (process.argv[2] === '--package-approval' || process.argv[2] === '--package-observed') {
    if (process.getuid?.() !== 0) throw new Error('Package host commands require the installed root worker')
    const [, , command, operation, packageId, id, headSha, artifact, ...extra] = process.argv
    if (operation !== 'promote' && operation !== 'rollback') throw new Error('Unknown package host operation')
    const result = command === '--package-approval' && headSha === undefined
      ? await packageActivationAuthority(packageId, id, operation)
      : command === '--package-observed' && headSha && artifact && !extra.length
        ? await recordPackageActivationOutcome(packageId, id, operation, { headSha, artifact }) : null
    if (!result) throw new Error('Invalid package host arguments')
    process.stdout.write(JSON.stringify(result)); return
  }
  if (process.argv[2] === '--package-schema' && process.argv.length === 3) {
    if (process.getuid?.() !== 0) throw new Error('Package host commands require the installed root worker')
    const bytes = []
    let length = 0
    for await (const chunk of process.stdin) {
      length += chunk.length
      if (length > 128 * 1024) throw new Error('Invalid Package migration inventory')
      bytes.push(chunk)
    }
    const names: unknown = JSON.parse(Buffer.concat(bytes).toString('utf8'))
    if (!Array.isArray(names) || !names.length || !names.every(name => typeof name === 'string' && /^\d{14}_[a-zA-Z0-9_]+$/.test(name))) throw new Error('Invalid Package migration inventory')
    const rows = await db.$queryRaw<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]>`
      SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations`
    const applied = new Set(rows.filter(row => row.finished_at && !row.rolled_back_at).map(row => row.migration_name))
    if (rows.some(row => !row.finished_at && !row.rolled_back_at) || applied.size !== names.length || !names.every(name => applied.has(name))) {
      throw new Error('Package deployment requires the already compatible migration set')
    }
    process.stdout.write(JSON.stringify({ compatible: true })); return
  }
  // Uses the existing queue and its atomic claims; no second executable queue.
  let stopped = false
  process.on('SIGTERM', () => { stopped = true }); process.on('SIGINT', () => { stopped = true })
  while (!stopped) { try { await reconcileEngineeringRuns(); await runQueue(1000, ['ai.engineering']) } catch { process.stderr.write('Engineering queue unavailable; preserved for retry\n') } if (!stopped) await new Promise(resolve => setTimeout(resolve, 5000)) }
}
main().then(() => process.exit(0)).catch(() => { process.stderr.write('Canonical engineering authority unavailable\n'); process.exit(1) })
