import { docHasSlotWidget, PRODUCT_SLOT_TYPES, type BuilderDoc } from './builder'

/** An extra product section supplies chrome only when no full layout wins. */
export function productLayout(builderDoc: BuilderDoc | null, templateDoc: BuilderDoc | null, editingTemplate: boolean) {
  const ownLayout = !editingTemplate && builderDoc?.mode === 'builder'
    && PRODUCT_SLOT_TYPES.some(type => docHasSlotWidget(builderDoc, type))
  const layoutDoc = ownLayout ? builderDoc : templateDoc?.mode === 'builder' ? templateDoc : null
  return { ownLayout, layoutDoc, chromeDoc: layoutDoc || builderDoc }
}
