'use client'

import { ThemeIcon } from '@/themes/sdk/client'

export default function Image({ src, icon, eager = false }: { src?: string; icon: string; eager?: boolean }) {
  const ready = (node: HTMLImageElement) => { node.toggleAttribute('data-loaded', node.complete && node.naturalWidth > 0) }
  return <span className="nova-image" aria-hidden="true">
    <ThemeIcon name={icon} size={29} />
    {src && <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async"
      ref={node => { if (node) ready(node) }} onLoad={event => ready(event.currentTarget)} onError={event => ready(event.currentTarget)} />}
  </span>
}
