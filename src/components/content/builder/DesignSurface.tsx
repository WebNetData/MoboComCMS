import type { ReactNode } from 'react'
import { currentMediaOf } from '@/modules/media/domain/builder-relations'
import BuilderRenderer, { type BuilderSlots } from './BuilderRenderer'
import { resolveSurfaceTemplate } from '@/modules/site/server/builder-surfaces'
import { docHasSlotWidget } from '@/modules/site/domain/builder'
import { isBrowseSurface, isPersonalSurface, isPublicDetailSurface, ownerSurfaceDoc, type BuilderSurface, type BuilderValues } from '@/modules/site/domain/builder-surfaces'
import { editableFor, type BuilderPreview } from '@/modules/site/server/builder-preview'

export type SurfaceDesign = { surface: BuilderSurface; entryId: number; values?: BuilderValues; preview?: BuilderPreview }

/** Mounted by the owner only after its content/access decisions; never fetches private data. */
export default async function DesignSurface({ design, children, locale, slots }: {
  design: SurfaceDesign; children: ReactNode; locale: 'fa' | 'en'; slots?: BuilderSlots
}) {
  const template = await resolveSurfaceTemplate(design.surface, design.entryId, design.preview)
  if (!template) return children
  const browse = isBrowseSurface(design.surface)
  const preserveOwner = browse || isPublicDetailSurface(design.surface) || (isPersonalSurface(design.surface) && design.surface !== 'dashboard')
  const currentMedia = currentMediaOf(design.surface, design.entryId)
  const doc = preserveOwner ? template.doc : ownerSurfaceDoc(template.doc,
    currentMedia ? 'detail' : design.surface === 'content-page')
  return <div className={`br-surface br-surface-${design.surface}`}>
    <BuilderRenderer doc={doc} preserveListing={preserveOwner} locale={locale} preview={!!design.preview} values={design.values}
      entryValues={design.entryId > 0 && !browse ? design.values : undefined}
      context={{ currentMedia }}
      editable={editableFor(design.preview, template.meta.id)} slots={{ 'surface-content': children, ...slots }} />
    {!preserveOwner && design.surface !== 'dashboard' && !docHasSlotWidget(doc, 'surface-content') && children}
  </div>
}
