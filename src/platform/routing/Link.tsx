'use client'

import NextLink from 'next/link'
import { forwardRef, type ComponentProps, type MouseEvent } from 'react'
import { useTranslationDocument } from '@/i18n/TranslationDocument'
import { translationDocumentNavigation } from '@/i18n/translation'
import { toPublicPath } from '@/platform/routing/aliases'

type Props = ComponentProps<typeof NextLink>

/**
 * next/link that follows the site's section addresses: href="/games/x"
 * renders as /game/x when the games section is published under /game.
 * Part of the public platform surface, so plugins and code themes use it too.
 */
const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, onClick, prefetch, ...rest }, ref) {
  const { target } = useTranslationDocument()
  const mapped = typeof href === 'string' ? toPublicPath(href) : href && typeof href === 'object' && typeof href.pathname === 'string' ? { ...href, pathname: toPublicPath(href.pathname) } : href
  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event)
    const link = event.currentTarget
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      (link.target && link.target !== '_self') || link.hasAttribute('download')) return
    if (!translationDocumentNavigation(target, window.location.href, link.href)) return
    event.preventDefault()
    if (rest.replace) window.location.replace(link.href)
    else window.location.assign(link.href)
  }
  return <NextLink ref={ref} href={mapped} {...rest} prefetch={target ? false : prefetch} onClick={navigate} />
})

export default Link
