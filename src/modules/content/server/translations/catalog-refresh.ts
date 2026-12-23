import type { TranslationLocale } from '../../domain/publication-locales'
import type { ItemCard } from '../registry'
import { CatalogRefreshConflict, type prepareCatalogRefresh } from './catalog-baseline'
import { CATALOG_FRAGMENT_MAX, catalogBodyInput, prepareCatalogBody, splitCatalogBody } from './catalog-body'
import { translateCatalogBody, translateCatalogMetadata } from './catalog-generation'
import { glossary } from './glossary'

type Plan = ReturnType<typeof prepareCatalogRefresh>
type Draft = { title: string; summary: string; body: string }

export async function generateCatalogRefresh(plan: Plan, source: ItemCard, draft: Draft, locale: TranslationLocale, signal: AbortSignal, ensureCurrent: () => Promise<void>) {
  const pieces = plan.body?.parts.map(part => {
    if (part.source === undefined) return { text: part.translated }
    const work = prepareCatalogBody(part.source, plan.body?.format)
    if (!work) throw new CatalogRefreshConflict()
    return { work }
  })
  const work = (pieces ?? []).flatMap(piece => piece.work ? [piece.work] : [])
  const fragmentCount = work.reduce((sum, piece) => sum + piece.fragments.length, 0)
  if (fragmentCount > CATALOG_FRAGMENT_MAX) throw new CatalogRefreshConflict()

  const terms = plan.metadata.length || fragmentCount ? await glossary(locale) : ''
  if (plan.metadata.length) await ensureCurrent()
  const metadata = await translateCatalogMetadata(source, locale, plan.metadata, terms, signal)
  if (!metadata) return null
  if (fragmentCount) {
    await ensureCurrent()
    if (!await translateCatalogBody(source.title, locale, work, terms, signal)) return null
  }
  if (!plan.body || !pieces) return { title: draft.title, summary: draft.summary, body: draft.body, ...metadata }

  const format = plan.body.format
  const joined = pieces.map(piece => piece.work?.read() ?? piece.text).join(format === 'html' ? '' : '\n')
  const body = catalogBodyInput(joined)
  const result = body === null ? null : splitCatalogBody(body)
  if (body === null || !result || (body && result.format !== format)) throw new CatalogRefreshConflict()
  return { title: draft.title, summary: draft.summary, ...metadata, body }
}
