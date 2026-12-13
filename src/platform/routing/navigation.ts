'use client'

import { usePathname as useNextPathname, useRouter as useNextRouter } from 'next/navigation'
import { useMemo } from 'react'
import { useTranslationDocument } from '@/i18n/TranslationDocument'
import { translationDocumentNavigation } from '@/i18n/translation'
import { editionLink } from '@/i18n/site-navigation'
import { toInternalPath, toPublicPath } from '@/platform/routing/aliases'

// Client navigation that understands section addresses: components keep
// comparing and pushing internal routes (/forum/…), the browser sees the
// public ones (/discourse/…).

export { notFound, redirect, useParams, useSearchParams, useSelectedLayoutSegment, useSelectedLayoutSegments } from 'next/navigation'

/** The current path as the app's internal route. */
export function usePathname(): string {
  const path = useNextPathname() || '/'
  const { edition } = useTranslationDocument()
  return toInternalPath(edition && (path === '/' + edition || path.startsWith('/' + edition + '/'))
    ? path.slice(edition.length + 1) || '/' : path)
}

export function useRouter() {
  const router = useNextRouter()
  const { target, edition, links } = useTranslationDocument()
  return useMemo(() => ({
    ...router,
    push(href: string, options?: Parameters<typeof router.push>[1]) {
      const path = editionLink(edition, links, href, toPublicPath(href))
      if (translationDocumentNavigation(target, window.location.href, path)) window.location.assign(path)
      else router.push(path, options)
    },
    replace(href: string, options?: Parameters<typeof router.replace>[1]) {
      const path = editionLink(edition, links, href, toPublicPath(href))
      if (translationDocumentNavigation(target, window.location.href, path)) window.location.replace(path)
      else router.replace(path, options)
    },
    refresh() {
      if (target) window.location.reload()
      else router.refresh()
    },
    prefetch(href: string, options?: Parameters<typeof router.prefetch>[1]) {
      if (!target) router.prefetch(editionLink(edition, links, href, toPublicPath(href)), options)
    },
  }), [router, target, edition, links])
}
