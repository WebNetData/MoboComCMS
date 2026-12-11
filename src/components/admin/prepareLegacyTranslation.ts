import type { TranslationKind } from '@/modules/content/domain/publication-locales'

export async function prepareLegacyTranslation(kind: TranslationKind, id: number, signal?: AbortSignal) {
  const response = await fetch(`/api/admin/editor/${kind}/${id}`, { cache: 'no-store', signal })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  const [{ legacyToEngineBlocks }, { registryFromDescriptors }, { fromEngineBlocks }] = await Promise.all([
    import('@/components/editor/gutenberg/legacy'),
    import('@/modules/editor/domain/descriptors'),
    import('@/modules/editor/adapters/gutenberg/convert'),
  ])
  const registry = registryFromDescriptors(data.blockDefinitions)
  const { blocks, dropped } = legacyToEngineBlocks(data.legacyHtml, registry)
  if (dropped) throw new Error('بخشی از قالب‌بندی متن قدیمی قابل تبدیل نیست. ابتدا متن مرجع را در ویرایشگر بلوکی بازبینی و ذخیره کنید.')
  return { legacyDocument: fromEngineBlocks(blocks, registry), legacyUpdatedAt: data.updatedAt }
}
