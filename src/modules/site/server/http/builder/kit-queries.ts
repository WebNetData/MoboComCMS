import type { NextRequest } from 'next/server'
import { randomBytes } from 'node:crypto'
import { requirePerm } from '@/modules/identity/server/access'
import { updateJsonSetting } from '@/modules/settings/server'
import { listRevisions, recordRevision, revisionSnapshot, RevisionError } from '@/modules/content/server/revisions'
import { QUERY_ID } from '@/modules/site/domain/builder'
import { KIT_KEY, validateKit } from '@/modules/site/domain/builder-kit'
import { QUERY_LIMIT, readNamedQueries, readNamedQuery, type NamedQuery } from '@/modules/site/domain/builder-queries'
import { styleName } from '@/modules/site/domain/builder-linked-styles'
import { auditAdminStrict } from '@/platform/audit/server'
import { err, ok } from '@/platform/http/response'

class QueryConflict extends Error {}
const historyType = (id: string) => 'builder-query:' + id

async function previousQuery(id: string, version: unknown) {
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1 || version > 2147483647) return
  try {
    const saved = await revisionSnapshot(historyType(id), 1, version)
    if (typeof saved.values !== 'string') return
    return readNamedQuery({ id, type: saved.type, name: saved.name, version: saved.version,
      archived: saved.archived, values: JSON.parse(saved.values) })
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof RevisionError) return
    throw error
  }
}

export async function queryHistory(current: NamedQuery, revision: string | null) {
  if (revision !== null) {
    const query = await previousQuery(current.id, Number(revision))
    return query?.type === current.type ? ok({ query }) : err('Unknown revision', 404)
  }
  const history = await listRevisions(historyType(current.id), 1)
  return ok({ history: history.map(({ version, at, source }) => ({ version, at, source })) })
}

const snapshot = (query: NamedQuery) => ({
  type: query.type, name: query.name, version: query.version, archived: !!query.archived, values: JSON.stringify(query.values),
})

/** Called only after the kit route's origin, module and settings guards. */
export async function patchQuery(req: NextRequest, admin: NonNullable<Awaited<ReturnType<typeof requirePerm>>>, body: Record<string, unknown>) {
  const { action, type, version } = body
  if (type !== 'posts' && type !== 'products') return err('Invalid query type')
  if (typeof action !== 'string' || !['create', 'update', 'rename', 'archive', 'restore', 'revert'].includes(action)) return err('Invalid action')
  const creating = action === 'create'
  const id = creating ? 'fq_' + randomBytes(12).toString('hex') : body.id
  if (typeof id !== 'string' || !QUERY_ID.test(id)) return err('Invalid query')
  const previous = action === 'revert' ? await previousQuery(id, body.revision) : undefined
  if (action === 'revert' && previous?.type !== type) return err('Unknown revision', 404)
  const label = styleName(body.name)
  if ((creating || action === 'rename') && !label) return err('Invalid name')
  const input = readNamedQuery({ id, type, name: label || 'Query', version: 1, values: body.values })
  if ((creating || action === 'update') && !input) return err('Invalid query')
  try {
    const result = await updateJsonSetting(KIT_KEY, async (value, tx) => {
      if (!await requirePerm(req, 'settings.manage', tx)) throw new QueryConflict()
      const queries = readNamedQueries(value.queries)
      if (value.queries !== undefined && (!Array.isArray(value.queries) || value.queries.length !== queries.length)) throw new QueryConflict()
      const current = queries.find(query => query.id === id)
      const before = current ? snapshot(current) : null
      let query: NamedQuery
      if (creating) {
        if (current || queries.length >= QUERY_LIMIT || !input) throw new QueryConflict()
        query = input
        queries.push(query)
      } else {
        if (!current || current.type !== type || current.version !== version || !!current.archived !== (action === 'restore')) throw new QueryConflict()
        query = current
        if (previous) query.values = previous.values
        else if (action === 'update' && input) query.values = input.values
        else if (action === 'rename') query.name = label
        else if (action === 'archive') query.archived = true
        else delete query.archived
        query.version++
      }
      if (!query.archived && queries.some(other => other !== query && !other.archived && other.type === type &&
        other.name.toLowerCase() === query.name.toLowerCase())) throw new QueryConflict()
      value.queries = queries
      await recordRevision({ entityType: historyType(query.id), entityId: 1, before, after: snapshot(query),
        actor: admin, source: previous ? 'restore' : 'edit', client: tx, strict: true })
      await auditAdminStrict({ req, actor: admin, action: 'page.builder.kit.query.' + action, targetType: 'Setting', targetId: KIT_KEY,
        metadata: { id: query.id, version: query.version, type, ...(previous && { revision: body.revision }) } }, tx)
      return { kit: validateKit(value), query }
    })
    return ok(result)
  } catch (error) {
    if (error instanceof QueryConflict) return err('فهرست تغییر کرده، نام تکراری است یا ظرفیت الگوها تکمیل شده است.', 409)
    throw error
  }
}
