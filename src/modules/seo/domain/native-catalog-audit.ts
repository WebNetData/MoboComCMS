export const nativeCatalogAuditKinds = ['software', 'game', 'studio', 'title', 'album', 'artist', 'person', 'product', 'business', 'prompt'] as const
export type NativeCatalogAuditKind = typeof nativeCatalogAuditKinds[number]

export function nativeCatalogAuditKind(value: unknown): value is NativeCatalogAuditKind {
  return nativeCatalogAuditKinds.some(kind => kind === value)
}
