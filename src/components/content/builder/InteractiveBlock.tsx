import { photoOptions, type ArtworkMask } from '@/modules/site/domain/builder-artwork'
import type { ReactNode } from 'react'
import { BOX_ICONS, type JsonItem } from '@/modules/site/domain/builder'
import type { BuilderValues } from '@/modules/site/domain/builder-surfaces'
import { resolveBindings } from '@/modules/site/domain/builder-bindings'
import ImagePoints from './ImagePoints'
import { PhotoCollection, TemplatePanel, TemplateSwitch } from './InteractiveDesign'
import { PageContents, ReaderButton, ReadingProgress } from './ReadingTools'
import { markerFor, percentage } from '@/modules/site/domain/builder-hotspots'

export function renderInteractiveBlock({ type, props, fa, preview, images, editRows, values, safeHref, safeSrc, embedded, artwork }: {
  artwork?: ArtworkMask
  type: 'hotspots' | 'filter-gallery' | 'toc' | 'reading-progress' | 'share-tools' | 'back-top' | 'panel' | 'content-switch'
  props: JsonItem
  fa: boolean
  preview: boolean
  images: { item: JsonItem; at: number }[]
  editRows: boolean
  values?: BuilderValues
  safeHref: (value: string) => string
  safeSrc: (value: string) => string
  embedded: (id: string) => ReactNode
}) {
  const pick = (row: JsonItem, key: string) => (fa ? row[key] || row[key + 'En'] : row[key + 'En'] || row[key])?.trim() || ''
  const label = pick(props, 'label')
  switch (type) {
    case 'hotspots': {
      const src = safeSrc(props.src)
      const points = images.map(({ item }, i) => {
        const row = resolveBindings({ type: 'hotspot-point', props: item }, values, safeSrc)
        return {
          ...markerFor(row, BOX_ICONS, fa),
          title: pick(row, 'title') || (fa ? 'نقطهٔ ' : 'Point ') + (i + 1), text: pick(row, 'text'),
          href: safeHref(row.href), x: percentage(row.x), y: percentage(row.y),
        }
      })
      return src ? <ImagePoints src={src} alt={props.alt} points={points} fa={fa}
        previewCover={preview && props.srcSource === 'cover' && src === values?.cover?.trim()} /> : null
    }
    case 'filter-gallery': {
      const photos = images.map(({ item, at }) => ({
        ...photoOptions(item), src: safeSrc(item.src), alt: item.alt || '', title: pick(item, 'title'), group: pick(item, 'group'),
        ...(editRows && { canvasIndex: at }),
      })).filter(row => row.src)
      return photos.length ? <PhotoCollection artwork={artwork} photos={photos} columns={Number(props.columns)} shape={props.shape} fa={fa}
        compact={Number(props.compact) || 2} narrow={Number(props.narrow) || 1}
        gap={props.galleryGap && props.galleryGap !== 'auto' ? Number(props.galleryGap) : undefined}
        thumbnails={props.thumbnails === 'on'} swipe={props.swipe !== 'off'} /> : null
    }
    case 'content-switch': {
      const first = embedded(props.templateId), second = embedded(props.otherId)
      return first && second ? <TemplateSwitch labels={[label || (fa ? 'اول' : 'First'), pick(props, 'other') || (fa ? 'دوم' : 'Second')]} first={first} second={second} /> : null
    }
    case 'panel': {
      const content = embedded(props.templateId)
      return content ? <TemplatePanel label={label || (fa ? 'نمایش جزئیات' : 'Show details')} fa={fa} position={props.position} size={props.size}>{content}</TemplatePanel> : null
    }
    case 'toc': return <PageContents title={pick(props, 'title') || (fa ? 'در این صفحه' : 'On this page')} depth={Number(props.depth)} fa={fa} />
    case 'reading-progress': return <ReadingProgress edge={props.edge} fa={fa} />
    case 'share-tools': return <ReaderButton label={label || (fa ? 'اشتراک‌گذاری' : 'Share')} share fa={fa} preview={preview} />
    case 'back-top': return <ReaderButton label={label || (fa ? 'بازگشت به بالا' : 'Back to top')} share={false} fa={fa} preview={preview} />
  }
}
