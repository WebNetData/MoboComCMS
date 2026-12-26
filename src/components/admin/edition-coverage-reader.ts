import type { TranslationLocale } from '@/i18n/publication-languages'
import type { ItemType } from '@/modules/content/domain/items'
import type { TranslationKind } from '@/modules/content/domain/publication-locales'
import type { MenuTranslationScope } from '@/modules/navigation/domain/menu-translation'
import type { NotificationCoverageModule } from '@/modules/notifications/domain/translation-coverage'

export type ContentCoverageScope = { kind: TranslationKind; locale: TranslationLocale; query: string }
  | { kind: 'forms' } | { type: Exclude<ItemType, 'post'> }
export type CoverageScope = ContentCoverageScope | { kind: 'menu'; scope: MenuTranslationScope } | { kind: 'notifications' } | { kind: 'form-validation' }

export type CoveragePage = {
  total: number
  nextAfter: number | null
  until?: number
  modules?: NotificationCoverageModule[]
  counts: {
    code: TranslationLocale; live: number; unpublished: number; missing: number; incomplete: number
    stale?: number; withoutBody?: number
  }[]
}

export class EditionCoverageError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

export async function readCoveragePage(scope: CoverageScope, after: number, signal: AbortSignal, until?: number): Promise<CoveragePage> {
  const params = new URLSearchParams({ after: String(after) })
  let endpoint: string
  if ('type' in scope) {
    params.set('type', scope.type)
    endpoint = '/api/admin/content-translations/catalog'
  } else {
    params.set('view', 'coverage')
    if (scope.kind === 'forms' || scope.kind === 'form-validation') {
      endpoint = '/api/admin/forms/localization'
      if (scope.kind === 'form-validation') params.set('scope', 'validation')
    }
    else if (scope.kind === 'notifications') {
      endpoint = '/api/admin/notifications'
      params.set('view', 'translation-coverage')
      if (until !== undefined) params.set('until', String(until))
    }
    else if (scope.kind === 'menu') {
      params.set('view', 'coverage-all')
      params.set('scope', scope.scope)
      endpoint = '/api/admin/menu-translation'
    }
    else {
      params.set('kind', scope.kind)
      params.set('locale', scope.locale)
      params.set('q', scope.query)
      endpoint = '/api/admin/content-translations/batch'
    }
  }
  const response = await fetch(endpoint + '?' + params, { cache: 'no-store', signal })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new EditionCoverageError(response.status, typeof data?.error === 'string' ? data.error : '')
  }
  const page: CoveragePage = await response.json()
  if (!page.counts?.length || !Number.isSafeInteger(page.total) || page.total < 0
    || (page.nextAfter !== null && (!Number.isSafeInteger(page.nextAfter) || page.nextAfter <= after))) throw Error()
  if ('kind' in scope && scope.kind === 'notifications' && (!Number.isSafeInteger(page.until) || !Array.isArray(page.modules)
    || (until !== undefined && page.until !== until))) throw Error()
  return page
}
