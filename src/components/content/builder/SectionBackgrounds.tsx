import type { CSSProperties } from 'react'
import { safeSrc } from '@/modules/site/domain/builder'
import { layerImage, layerVideo, type BackgroundLayer } from '@/modules/site/domain/builder-backgrounds'
import { maskStyle } from '@/modules/site/domain/builder-mask'
import SectionVideo from './SectionVideo'
import SectionSlideshow from './SectionSlideshow'
import { colorValue } from '@/modules/site/domain/builder-color'
import { gradientCss } from '@/modules/site/domain/builder-gradient'

/** Each layer blends only with the section and lower layers. Content and edges paint afterwards. */
export default function SectionBackgrounds({ layers, locale }: { layers: BackgroundLayer[]; locale: 'fa' | 'en' }) {
  return layers.slice().reverse().map(layer => {
    if (layer.device === 'hidden') return null
    const mask = maskStyle(layer.mask)
    const masked = mask ? ' br-masked' : ''
    const className = 'br-background br-background-' + layer.device + masked
    const style = {
      ...mask, mixBlendMode: layer.blend,
      '--br-layer-alpha': layer.opacity / 100,
      '--br-layer-hover': (layer.hover ?? layer.opacity) / 100,
    } as CSSProperties
    if (layer.kind === 'slideshow') {
      const slides = layer.slides.filter(item => layerImage(item.src, safeSrc))
      if (!slides.length) return null
      const key = JSON.stringify([layer.id, layer.autoplay, layer.loop, layer.shuffle, slides.map(item => [item.id, item.src])])
      return <SectionSlideshow key={key} layer={{ ...layer, slides }} className={className} style={style} locale={locale} />
    }
    if (layer.kind === 'video') {
      const src = layerVideo(layer.src, safeSrc)
      const poster = layerImage(layer.poster, safeSrc)
      Object.assign(style, { objectFit: layer.fit, '--br-position': layer.x + '% ' + layer.y + '%' })
      if (!src) return poster ? <img key={layer.id} alt="" aria-hidden="true" loading="lazy" className={className} style={style} src={poster} /> : null
      // A changed clip or play mode starts a fresh preview. Other styling
      // changes preserve the viewer's own pause and position.
      const key = JSON.stringify([layer.id, src, layer.autoplay, layer.loop, layer.start, layer.end])
      return <SectionVideo key={key} locale={locale} layer={{ ...layer, src, poster }} className={className} style={style} />
    }
    if (layer.kind === 'image') {
      const src = layerImage(layer.src, safeSrc)
      const phoneSrc = layerImage(layer.phone?.src, safeSrc)
      if (!src && (!phoneSrc || layer.device === 'wide')) return null
      const position = layer.x + '% ' + layer.y + '%'
      Object.assign(style, {
        objectFit: layer.fit, '--br-position': position,
        '--br-position-phone': layer.phone ? layer.phone.x + '% ' + layer.phone.y + '%' : position,
      })
      if (layer.pattern) {
        // Both addresses passed layerImage, including the CSS string delimiter checks.
        const { repeat, width, phoneWidth } = layer.pattern
        Object.assign(style, {
          backgroundRepeat: repeat,
          '--br-tile': src ? 'url("' + src + '")' : 'none',
          '--br-tile-phone': 'url("' + (phoneSrc || src) + '")',
          '--br-tile-size': width + 'px',
          '--br-tile-phone-size': (phoneWidth ?? width) + 'px',
        })
        return <div key={layer.id} aria-hidden="true" className={className + ' br-pattern'} style={style} />
      }
      if (phoneSrc && src && layer.device === 'all') return <picture key={layer.id} className={className} style={style}>
        <source media="(max-width:767px)" srcSet={phoneSrc.replaceAll(',', '%2C')} />
        <img aria-hidden="true" alt="" draggable={false} decoding="async" loading="lazy" src={src} />
      </picture>
      return <img key={layer.id} aria-hidden="true" alt="" draggable={false} decoding="async" loading="lazy"
        className={src ? className : 'br-background br-background-phone' + masked} style={style}
        src={layer.device === 'phone' || !src ? phoneSrc || src : src} />
    }
    if (layer.kind === 'solid') style.backgroundColor = colorValue(layer.bg)
    else style.backgroundImage = gradientCss(layer.bg, layer.bg2, layer.bgAngle, layer.gradient)
    return <div key={layer.id} aria-hidden="true" className={className} style={style} />
  })
}
