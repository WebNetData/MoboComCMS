import type { ReactNode } from 'react'
import BuilderRenderer from './BuilderRenderer'
import type { BuilderValues } from '@/modules/site/domain/builder-surfaces'
import type { RenderContext } from '@/modules/site/domain/theme-templates'
import { previewTemplate, type BuilderPreview } from '@/modules/site/server/builder-preview'
import { resolveThemeTemplate } from '@/modules/site/server/theme-templates'

/**
 * Wraps an owner page (archive, search results, not found) in the published theme template whose rules match.
 * The owner keeps its data, access and actions: its rendered output is the template's «current content» block,
 * or follows the template when the template has no such block. Without a matching template nothing changes.
 */
export default async function ThemeFrame({ type, context, values, locale, children, preview }: {
  type: 'archive' | 'search' | 'not-found'
  context: RenderContext
  values?: BuilderValues
  locale: 'fa' | 'en'
  children: ReactNode
  preview?: BuilderPreview
}) {
  const draft = previewTemplate(preview, type)
  const template = draft ?? await resolveThemeTemplate(type, context).catch(() => null)
  if (!template?.doc) return children
  const { doc } = template
  // The renderer evaluates visibility after resolving shared styles. Code
  // templates have no visual slots and retain the native body below them.
  const visual = doc.mode === 'builder'
  return <div data-frame-preview={draft ? type : undefined} className={`br-surface br-theme-${type}`}>
    <BuilderRenderer preview={!!draft} doc={doc} locale={locale} values={values}
      preserveListing={visual} slots={{ 'surface-content': children }} />
    {!visual && children}
  </div>
}
