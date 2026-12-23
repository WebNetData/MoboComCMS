'use client'

import NextLink from 'next/link'
import { forwardRef, useContext, type ComponentProps, type MouseEvent } from 'react'
import { useTranslationDocument } from '@/i18n/TranslationDocument'
import { translationDocumentNavigation } from '@/i18n/translation'
import { editionLink } from '@/i18n/site-navigation'
import { EntryLinks } from './entry-links'
import { entryLink, toPublicPath } from '@/platform/routing/aliases'

type Props = ComponentProps<typeof NextLink>

/**
 * next/link that follows the site's section addresses: href="/games/x"
 * renders as /game/x when the games section is published under /game.
 * Part of the public platform surface, so plugins and code themes use it too.
 */
const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, onClick, prefetch, ...rest }, ref) {
  const { target, edition, links } = useTranslationDocument()
  const entries = useContext(EntryLinks)
  const path = typeof href === 'string' ? href : !href.protocol && !href.host && !href.hostname ? href.pathname : null
  const entry = path && !rest.as ? entryLink(path, entries) : undefined
  let mapped = href
  const present = (value: string) => {
    const url = toPublicPath(value)
    return rest.download || rest.hrefLang || rest.as ? url : editionLink(edition, links, value, url)
  }
  if (typeof href === 'string') mapped = entry ?? present(href)
  else if (path) {
    if (entry) {
      const url = new URL(entry)
      mapped = { ...href, protocol: url.protocol, hostname: url.hostname, pathname: url.pathname }
    } else {
      const address = present(path)
      const queryAt = address.indexOf('?')
      if (queryAt < 0) mapped = { ...href, pathname: address }
      else {
        const original = new URLSearchParams(href.search || (typeof href.query === 'string' ? href.query : ''))
        if (!href.search && href.query && typeof href.query === 'object') {
          for (const [key, values] of Object.entries(href.query)) {
            for (const value of Array.isArray(values) ? values : [values]) if (value != null) original.append(key, String(value))
          }
        }
        for (const [key, value] of new URLSearchParams(address.slice(queryAt + 1))) {
          if (!original.has(key)) original.set(key, value)
        }
        mapped = { ...href, pathname: address.slice(0, queryAt), search: original.toString() }
      }
    }
  }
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
  return <NextLink ref={ref} href={mapped} {...rest} prefetch={entry || target ? false : prefetch} onClick={navigate} />
})

export default Link
