import type { BundleImage } from '@/modules/site/domain/builder-design-bundle'
import type { ImageChoice } from './DesignImages'

type L = (en: string, fa: string) => string

export async function uploadBundledImage(source: number, image: BundleImage, L: L): Promise<ImageChoice> {
  const binary = atob(image.data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const name = 'design-' + crypto.randomUUID() + '.' + image.mime.slice(6)
  const form = new FormData()
  form.set('designBundle', '1')
  form.set('file', new Blob([bytes], { type: image.mime }), name)
  const response = await fetch('/api/admin/media', { method: 'POST', body: form }).catch(() => null)
  const result = response?.ok ? await response.json().catch(() => null) : null
  if (typeof result?.assetId !== 'string' || !Number.isSafeInteger(result.revision)) {
    throw new Error(L(
      'Could not confirm upload of image ' + (source + 1) + '. Check the library before retrying. Confirmed uploads remain selected.',
      'بارگذاری تصویر ' + (source + 1) + ' تأیید نشد. پیش از تلاش دوباره کتابخانه را بررسی کنید. تصاویر تأییدشده انتخاب شده می‌مانند.',
    ))
  }
  return { source, assetId: result.assetId, revision: result.revision, name }
}
