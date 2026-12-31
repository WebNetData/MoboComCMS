import { LibraryError } from '@/modules/media/domain/library'
import { portableLibraryImages, type LibraryActor } from '@/modules/media/server/library'
import { DESIGN_BUNDLE_FORMAT, MAX_BUNDLE_BYTES, MAX_BUNDLE_FILE_BYTES, MAX_BUNDLE_IMAGES } from '@/modules/site/domain/builder-design-bundle'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import type { TransferKind } from '@/modules/site/domain/builder-transfer'
import { designSnapshot } from './design-file'
import { designImageSources } from './design-images'

export async function exportDesignBundle(actor: LibraryActor, doc: BuilderDoc, kind: TransferKind) {
  const snapshot = await designSnapshot(doc, kind)
  if (!snapshot) return null
  const sources = designImageSources(snapshot.design)
  const images = await portableLibraryImages(actor, sources.map(item => item.url), {
    maxImages: MAX_BUNDLE_IMAGES, maxBytes: MAX_BUNDLE_BYTES,
  })
  const bundle = { format: DESIGN_BUNDLE_FORMAT, version: 1, design: snapshot.file, images }
  if (Buffer.byteLength(JSON.stringify(bundle)) > MAX_BUNDLE_FILE_BYTES) {
    throw new LibraryError('حجم بستهٔ طرح بیشتر از حد مجاز است', 413)
  }
  return bundle
}
