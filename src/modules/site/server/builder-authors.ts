import type { Prisma } from '@prisma/client'
import { db } from '@/platform/database/prisma'
import { isModuleEnabled } from '@/extensions/server/modules'
import { containsLiteral } from '@/shared/text/search'
import { livePostWhere } from '@/modules/journal/domain/journal'
import { postsWithRules } from '@/modules/membership/server/rules'
import { directlyPricedIds } from '@/modules/paywall/server/paywall'
import { feedAuthorIds } from '../domain/builder-authors'
import { closedSectionPlugins } from './maintenance'

const batch = 16
const none = { authors: [], selected: [], next: null }

/** Both search and saved selections require a public byline. Never project account details. */
export async function journalAuthors(params: URLSearchParams) {
  if (!await isModuleEnabled('journal') || (await closedSectionPlugins()).has('journal')) return none
  const selected = feedAuthorIds(params.get('selected') || '')
  const term = (params.get('q') || '').trim().slice(0, 80)
  const cursor = params.get('after') || ''
  const after = /^\d{1,6}$/.test(cursor) ? Math.min(100000, Number(cursor)) : 0
  const posts = { ...livePostWhere(), access: 'PUBLIC' as const }
  const eligible = { erasedAt: null, name: { not: '' }, posts: { some: posts } }
  const select = {
    id: true, name: true,
    posts: { where: posts, select: { id: true }, orderBy: { id: 'desc' }, take: batch },
  } satisfies Prisma.UserSelect
  const matching = term ? { name: { contains: containsLiteral(term),
    ...(/^postgres(?:ql)?:/.test(process.env.DATABASE_URL || '') ? { mode: 'insensitive' as const } : {}) } } : {}
  const [rows, saved] = await Promise.all([
    db.user.findMany({ where: { ...eligible, ...matching }, select, orderBy: { id: 'asc' }, skip: after, take: batch + 1 }),
    selected.length ? db.user.findMany({ where: { ...eligible, id: { in: selected } }, select, orderBy: { id: 'asc' } }) : [],
  ])
  const page = rows.slice(0, batch)
  const ids = [...new Set([...page, ...saved].flatMap(row => row.posts.map(post => post.id)))]
  const [paid, restricted] = await Promise.all([directlyPricedIds('post', ids), postsWithRules(ids)])
  const visible = (entries: typeof rows) => entries.flatMap(({ id, name, posts }) =>
    name.trim() && posts.some(post => !paid.has(post.id) && !restricted.has(post.id)) ? [{ id, name }] : [])
  return { authors: visible(page), selected: visible(saved), next: rows.length > batch && after < 100000 ? after + batch : null }
}
