import { db } from '@/platform/database/prisma'
import { currentAdminHasPermission, type AuthedUser } from '@/modules/identity/server/access'
import { BUILDER_PAGE_ID, parseBuilderDoc } from '../domain/builder'
import type { LinkedStyle } from '../domain/builder-linked-styles'
import { styleListVersion } from '../domain/builder-style-file'
import { KIT_KEY } from '../domain/builder-kit'
import { templatePermissions } from '../domain/page-destinations'
import { builderKey, draftKey, permFor, USER_TEMPLATES_KEY } from './builder'
import { readThemeIndex } from './theme-index'

const PAGE_SIZE = 12
type Usage = { pageId: string; name: string; nameEn: string; direct: number; inherited: number }

// Archived styles remain resolvable on existing layers. Include descendants
// even when local overrides happen to conceal every inherited property.
function family(styles: LinkedStyle[], id: string) {
  const ids = new Set([id])
  for (const parent of ids) {
    for (const item of styles) if (item.parentId === parent) ids.add(item.id)
  }
  return ids
}

function links(raw: string, id: string, ids: Set<string>) {
  let input: unknown
  try { input = JSON.parse(raw) } catch { return }
  const doc = parseBuilderDoc(input)
  if (doc.mode !== 'builder') return
  let direct = 0
  let inherited = 0
  function count(link?: string) {
    if (link === id) direct++
    else if (link && ids.has(link)) inherited++
  }
  for (const section of doc.sections) {
    count(section.adv?.linkedStyle)
    for (const column of section.columns) {
      count(column.adv?.linkedStyle)
      for (const widget of column.widgets) count(widget.adv?.linkedStyle)
    }
  }
  if (direct + inherited) return { direct, inherited }
}

// Page metadata is fetched in batches after checking access. Unknown IDs
// retain an editor link without a speculative lookup in another domain.
async function fillNames(rows: Usage[]) {
  const keys = (prefix: string) => rows.flatMap(({ pageId }) => {
    if (!pageId.startsWith(prefix)) return []
    const value = pageId.slice(prefix.length)
    return /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647 ? [Number(value)] : []
  })
  const pages = keys(''), posts = keys('post-'), products = keys('product-')
  const titles = { id: true, title: true, titleEn: true } as const
  const [pageList, postList, productList] = await Promise.all([
    pages.length ? db.page.findMany({ where: { id: { in: pages } }, select: titles }) : [],
    posts.length ? db.post.findMany({ where: { id: { in: posts } }, select: titles }) : [],
    products.length ? db.product.findMany({ where: { id: { in: products } }, select: { id: true, name: true, nameEn: true } }) : [],
  ])
  const assign = (key: string, name: string, nameEn: string | null) => {
    const row = rows.find(item => item.pageId === key)
    if (row) { row.name = name; row.nameEn = nameEn || name }
  }
  for (const row of pageList) assign(String(row.id), row.title, row.titleEn)
  for (const row of postList) assign('post-' + row.id, row.title, row.titleEn)
  for (const row of productList) assign('product-' + row.id, row.name, row.nameEn)
}

/** Only saved editor documents. Private drafts, history, the user template
 * library and transitive consumers of a template are outside this report. */
export async function styleUsage(admin: AuthedUser | null, styles: LinkedStyle[], id: string, after: string | null) {
  const allowed = (permission: string) => currentAdminHasPermission(admin, permission)
  if (!allowed('settings.manage') || !styles.some(item => item.id === id)) return null
  const ids = family(styles, id)
  const { list } = await readThemeIndex()
  const templates = new Map(list.map(item => [item.id, item]))
  const prefix = builderKey('')
  const rows: Usage[] = []
  let cursor = after ? builderKey(after) : prefix
  // Filter on the stored string only to find candidates. Validate each
  // document and count actual layer links, never occurrences in text or CSS.
  while (rows.length <= PAGE_SIZE) {
    const candidates = await db.setting.findMany({
      where: {
        key: { startsWith: prefix, gt: cursor, notIn: [USER_TEMPLATES_KEY, KIT_KEY] },
        NOT: { key: { startsWith: draftKey('') } },
        value: { contains: '"linkedStyle"' },
        OR: [...ids].map(item => ({ value: { contains: item } })),
      },
      select: { key: true }, orderBy: { key: 'asc' }, take: 48,
    })
    const keys = candidates.flatMap(({ key }) => {
      const pageId = key.slice(prefix.length)
      if (!BUILDER_PAGE_ID.test(pageId) || !allowed(permFor(pageId))) return []
      const template = templates.get(pageId)
      if (pageId.startsWith('tpl-') && !template) return []
      if (template?.status === 'published' && !templatePermissions(template).every(allowed)) return []
      return [key]
    })
    for (let i = 0; i < keys.length && rows.length <= PAGE_SIZE; i += PAGE_SIZE + 1) {
      const documents = await db.setting.findMany({
        where: { key: { in: keys.slice(i, i + PAGE_SIZE + 1) } },
        select: { key: true, value: true }, orderBy: { key: 'asc' },
      })
      for (const doc of documents) {
        const counts = links(doc.value, id, ids)
        if (!counts) continue
        const pageId = doc.key.slice(prefix.length)
        const template = templates.get(pageId)
        rows.push({ pageId, name: template?.name || '', nameEn: template?.nameEn || '', ...counts })
        if (rows.length > PAGE_SIZE) break
      }
    }
    if (candidates.length < 48) break
    cursor = candidates[candidates.length - 1].key
  }
  const next = rows.length > PAGE_SIZE ? rows[PAGE_SIZE - 1].pageId : null
  rows.splice(PAGE_SIZE)
  await fillNames(rows)
  return { version: styleListVersion(styles), rows, next }
}
