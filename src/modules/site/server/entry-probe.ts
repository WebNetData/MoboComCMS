import { db } from '@/platform/database/prisma'
import { postCategories } from '../domain/categories'
import type { EntryDesignChoice, EntryProbe } from '../domain/entry-probe'
import { productLayout } from '../domain/product-layout'
import type { RenderContext } from '../domain/theme-templates'
import { resolveBuilderDoc } from './builder-preview'
import { singleRuleSamples } from './single-preview-samples'
import { postContext, productContext, resolveStoredEntryDesign, resolveThemeTemplate } from './theme-templates'

async function entryContext(type: 'single-post' | 'single-product', id: number): Promise<RenderContext | null> {
  if (!(await singleRuleSamples(type, { ids: [id] })).length) return null
  if (type === 'single-post') {
    const category = { select: { id: true } } as const
    const post = await db.post.findUnique({
      where: { id }, select: { category, categories: { select: { category } } },
    })
    if (!post) return null
    return { ...await postContext(postCategories(post).map(item => item.id)), postId: id }
  }
  const product = await db.product.findUnique({ where: { id }, select: { kind: true, categoryId: true } })
  return product ? { ...await productContext(product.kind, product.categoryId), productId: id } : null
}

async function chrome(type: 'header' | 'footer', ctx: RenderContext, choice?: string): Promise<EntryDesignChoice> {
  if (choice === 'none') return { source: 'hidden' }
  const resolved = await resolveThemeTemplate(type, ctx, choice)
  if (!resolved) return { source: 'default' }
  return { source: resolved.meta.id === choice ? 'manual' : 'rule', id: resolved.meta.id }
}

export async function probeEntry(type: 'single-post' | 'single-product', id: number): Promise<EntryProbe | null> {
  const ctx = await entryContext(type, id)
  if (!ctx) return null
  const entity = type === 'single-post' ? 'post' : 'product'
  const [design, ownDoc] = await Promise.all([
    resolveStoredEntryDesign(entity, id, ctx),
    entity === 'product' ? resolveBuilderDoc(undefined, 'product-' + id) : null,
  ])
  let layout = design.choice
  let chromeDoc = design.doc
  if (entity === 'product') {
    const product = productLayout(ownDoc, design.doc, false)
    if (product.ownLayout) layout = { source: 'direct' }
    else if (!product.layoutDoc) layout = { source: 'default' }
    chromeDoc = product.chromeDoc
  }
  const [header, footer] = await Promise.all([
    chrome('header', ctx, chromeDoc?.layout?.header),
    chrome('footer', ctx, chromeDoc?.layout?.footer),
  ])
  return { ctx, layout, header, footer }
}
