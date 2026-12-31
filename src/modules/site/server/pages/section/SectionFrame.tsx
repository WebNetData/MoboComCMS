import type { ReactNode } from 'react'
import { getServerLocale } from '@/i18n/server'
import BuilderRenderer from '@/components/content/builder/BuilderRenderer'
import { resolvePlacedPage } from '@/modules/site/server/theme-templates'

/** Only a deliberately assigned default may frame a native tool on its bare URL. */
export default async function SectionFrame({ slug, enabled, children }: {
  slug: string
  enabled: boolean
  children: ReactNode
}) {
  if (!enabled) return children
  const placed = await resolvePlacedPage('section', slug).catch(() => null)
  if (!placed?.meta.placement.frame || !placed.doc) return children
  const { doc } = placed
  // Repeated content widgets must never duplicate a live form, its IDs or its actions.
  const slots = doc.sections.flatMap(s => s.columns.flatMap(c => c.widgets.filter(w => w.type === 'surface-content')))
  const embedded = doc.mode === 'builder' && slots.length === 1
  return <div className="br-surface" data-section-frame={slug} data-solution={placed.meta.solution}>
    <BuilderRenderer doc={doc} locale={await getServerLocale()} preserveListing={embedded}
      slots={embedded ? { 'surface-content': children } : undefined} />
    {!embedded && children}
  </div>
}
