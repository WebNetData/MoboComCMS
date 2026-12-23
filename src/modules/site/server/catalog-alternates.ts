import { type ItemRef } from '@/modules/content/domain/items'
import { publicationAlternates } from '@/modules/content/domain/publication-locales'
import { catalogLanguagePaths } from '@/modules/content/server/translations/catalog-language-paths'
import { toPublicPath } from '@/platform/routing/aliases'
import { loadRouteAliases } from './routes'

export async function catalogItemAlternates(ref: ItemRef, path: string, includeLanguages = true) {
  await loadRouteAliases()
  const canonical = toPublicPath(path)
  const languages = includeLanguages ? publicationAlternates(canonical, await catalogLanguagePaths(ref)) : undefined
  return languages ? { canonical, languages } : { canonical }
}
