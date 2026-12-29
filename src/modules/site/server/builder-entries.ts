import { isModuleEnabled } from '@/extensions/server/modules'
import { publicProductWhere } from '@/modules/catalog/domain/product-publication'
import { isStoreEnabled } from '@/modules/catalog/server/storefront'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { feedEntryIds } from '@/modules/site/domain/builder-entries'
import { db } from '@/platform/database/prisma'
import { containsLiteral } from '@/shared/text/search'
import { unrestrictedPostIds } from './builder-entry-access'
import { closedSectionPlugins } from './maintenance'

const take = 16
const empty = { entries: [], selected: [], next: null }
type Choice = { id: number; title: string }

/** Page by the last scanned ID so changes above the cursor cannot shift later pages. */
export async function feedEntries(type: 'posts' | 'products', params: URLSearchParams) {
  const journal = type === 'posts'
  if (!(journal ? await isModuleEnabled('journal') : await isStoreEnabled())) return empty
  if ((await closedSectionPlugins()).has(journal ? 'journal' : 'store')) return empty
  const selected = feedEntryIds(params.get('selected') || '')
  const after = feedEntryIds(params.get('after') || '')[0]
  const term = (params.get('q') || '').trim().slice(0, 80)
  const en = params.get('locale') === 'en'
  const search = { contains: containsLiteral(term),
    ...(/^postgres(?:ql)?:/.test(process.env.DATABASE_URL || '') ? { mode: 'insensitive' as const } : {}) }
  const page = { take: take + 1, orderBy: { id: 'desc' as const } }
  const cursor = after ? { id: { lt: after } } : {}
  const saved = { id: { in: selected } }
  if (journal) {
    const scope = { ...livePostWhere(), access: 'PUBLIC' as const }
    const select = { id: true, title: true, titleEn: true }
    const where = { ...scope, ...cursor, ...(term && { OR: [{ title: search }, { titleEn: search }, { slug: search }] }) }
    const [batch, chosen] = await Promise.all([
      db.post.findMany({ where, select, ...page }),
      selected.length ? db.post.findMany({ where: { ...scope, ...saved }, select }) : [],
    ])
    const visible = await unrestrictedPostIds([...new Set([...batch, ...chosen].map(row => row.id))])
    const title = (row: typeof batch[number]) => en && row.titleEn || row.title
    return choices(batch, chosen, selected, title, visible)
  }
  const scope = { ...publicProductWhere, access: 'PUBLIC' as const }
  const select = { id: true, name: true, nameEn: true }
  const where = { ...scope, ...cursor, ...(term && { OR: [{ name: search }, { nameEn: search }, { slug: search }] }) }
  const [batch, chosen] = await Promise.all([
    db.product.findMany({ where, select, ...page }),
    selected.length ? db.product.findMany({ where: { ...scope, ...saved }, select }) : [],
  ])
  return choices(batch, chosen, selected, row => en && row.nameEn || row.name)
}

function choices<T extends { id: number }>(
  batch: T[], chosen: T[], ids: number[], title: (row: T) => string, allowed?: Set<number>,
) {
  const pick = (row: T): Choice[] => !allowed || allowed.has(row.id) ? [{ id: row.id, title: title(row) }] : []
  const index = new Map(chosen.flatMap(pick).map(row => [row.id, row]))
  return {
    entries: batch.slice(0, take).flatMap(pick),
    selected: ids.flatMap(id => index.get(id) ?? []),
    next: batch.length > take ? batch[take - 1].id : null,
  }
}
