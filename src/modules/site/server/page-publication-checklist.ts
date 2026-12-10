import { db } from '@/platform/database/prisma'
import { plainText } from '@/shared/text/plain'
import { validatePageLayout } from './page-layout'
import { publicationChecklist } from './publication-checklist'

const LIMIT = 30

export async function pagePublicationChecklist(now = new Date()) {
  const drafts = await db.page.findMany({ where: { status: 'DRAFT' }, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    take: LIMIT + 1, select: { id: true, slug: true, title: true, content: true } })
  const selected = drafts.slice(0, LIMIT)
  const layouts = await db.setting.findMany({ where: { key: { in: selected.map(page => `page.layout.${page.id}`) } }, select: { key: true, value: true } })
  const byKey = new Map(layouts.map(setting => [setting.key, setting.value]))
  const checks = await publicationChecklist(selected.map(page => {
    let cover = ''
    try { cover = validatePageLayout(JSON.parse(byKey.get(`page.layout.${page.id}`) ?? '{}')).cover } catch { /* use the public fallback */ }
    return { ...page, path: `/p/${page.slug}`, kind: 'page', cover, excerpt: plainText(page.content, 160), publishedAt: now }
  }))
  return { rows: selected.map(({ id, title }) => ({ id, title, issues: checks.get(id) ?? [] })), hasMore: drafts.length > LIMIT }
}
