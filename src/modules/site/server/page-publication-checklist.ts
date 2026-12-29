import { retiredTemplates } from '@/modules/site/domain/builder-embeds'
import { db } from '@/platform/database/prisma'
import { plainText } from '@/shared/text/plain'
import { validatePageLayout } from './page-layout'
import { publicationChecklist } from './publication-checklist'
import { builderPublicationHtml } from './builder-publication'
import { getBuilderDraft, listUserTemplates } from './builder'
import { resolveBuilderDoc } from './builder-preview'
import { pageDescription } from './page-description'
import { pageMeta } from './seo'
import { pageBlocksHtml } from '@/modules/editor/server/documents'
import { getModuleStates } from '@/extensions/server/modules'
import { BUNDLED_TEMPLATES } from '@/modules/site/domain/builder-templates'
import { containsLiteral } from '@/shared/text/search'
import { publicationPreviewImage } from '@/modules/site/domain/page-publication'

const LIMIT = 30

export async function pagePublicationChecklist(now = new Date(), filter = { query: '', page: 1 }, editorId?: number) {
  const search = { contains: containsLiteral(filter.query), mode: 'insensitive' as const }
  const drafts = await db.page.findMany({ where: { status: 'DRAFT', ...(filter.query ? { OR: [{ title: search }, { slug: search }] } : {}) },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], skip: (filter.page - 1) * LIMIT,
    take: LIMIT + 1, select: { id: true, slug: true, title: true, titleEn: true, content: true, contentEn: true, editorFormat: true, contentDocument: true } })
  const selected = drafts.slice(0, LIMIT)
  const layouts = await db.setting.findMany({ where: { key: { in: selected.map(page => `page.layout.${page.id}`) } }, select: { key: true, value: true } })
  const byKey = new Map(layouts.map(setting => [setting.key, setting.value]))
  const modules = await getModuleStates()
  const saved = modules['page-builder'] ? await listUserTemplates() : []
  const retired = retiredTemplates(saved)
  const templates = new Map([...BUNDLED_TEMPLATES, ...saved].map(entry => [entry.id, entry.doc]))
  const prepared = await Promise.all(selected.map(async page => {
    let layout = validatePageLayout({})
    try { layout = validatePageLayout(JSON.parse(byKey.get(`page.layout.${page.id}`) ?? '{}')) } catch { /* use the public fallback */ }
    const path = `/p/${page.slug}`
    const candidate = modules['page-builder'] ? await getBuilderDraft(String(page.id), editorId) : null
    const draft = editorId !== undefined && candidate?.legacy ? null : candidate
    const design = draft?.present ? draft.doc : await resolveBuilderDoc(undefined, String(page.id))
    const description = await pageDescription(page, 'fa', layout.companyPanel, layout.cover)
    const meta = await pageMeta({ title: page.title, description, path, locale: 'fa', image: layout.cover || undefined })
    const image = Array.isArray(meta.openGraph?.images) ? meta.openGraph.images[0] : undefined
    const canonical = String(meta.alternates?.canonical ?? '')
    const imageUrl = String(image && typeof image === 'object' && 'url' in image ? image.url : image ?? '')
    const content = [pageBlocksHtml(page) ?? page.content, design && builderPublicationHtml(design, modules, templates, retired)].filter(Boolean).join('\n')
    return { id: page.id, title: page.title, path, kind: 'page' as const, cover: layout.cover, excerpt: plainText(page.content, 160), content, publishedAt: now,
      builderDraft: !!draft?.present, share: { title: page.title, description: meta.description ?? '', canonical, image: imageUrl,
        previewImage: publicationPreviewImage(imageUrl, canonical) } }
  }))
  const checks = await publicationChecklist(prepared)
  return { rows: prepared.map(({ id, title, share, builderDraft }) => ({ id, title, share, builderDraft, issues: checks.get(id) ?? [] })),
    hasMore: drafts.length > LIMIT, page: filter.page }
}
