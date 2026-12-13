'use client'

import { usePathname } from 'next/navigation'
import { useMemo } from 'react'
import { toInternalPath, toPublicPath } from '@/platform/routing/aliases'
import { usePublicationLinks, useTranslationDocument } from './TranslationDocument'
import { englishInterfacePath } from './site-navigation'
import { editionPaths, isTranslationLocale } from './publication-languages'

/** The editorial URL (which can use a completely different slug) always wins. */
export function useLanguageLinks() {
  const { edition, codes } = useTranslationDocument()
  const pathname = usePathname()
  const article = usePublicationLinks()
  return useMemo(() => {
    const links: Record<string, string> = {}
    // The server can see the shared /en renderer before the browser sees /fr, /ar, etc.
    const prefix = edition && [edition, 'en'].find(code => pathname === '/' + code || pathname.startsWith('/' + code + '/'))
    const base = prefix ? pathname.slice(prefix.length + 1) || '/' : pathname
    const internal = toInternalPath(base)
    const detail = /^\/(blog|p)\/[^/]+$/.exec(internal)
    if (detail || article?.path === pathname || base === '/' || internal === '/blog' || englishInterfacePath(internal)) {
      links.fa = edition && detail ? (detail[1] === 'blog' ? toPublicPath('/blog') : '/') : base
      Object.assign(links, editionPaths(codes, internal === '/blog' || detail?.[1] === 'blog'))
    }
    if (base === '/' || englishInterfacePath(internal) || internal === '/blog') {
      links.fa = base === '/blog' ? toPublicPath('/blog') : base
      if (!codes.length || codes.includes('en')) links.en = '/en' + (base === '/' ? '' : internal === '/blog' ? '/blog' : base)
    }
    if (article?.path === pathname) {
      for (const [language, href] of Object.entries(article.links)) {
        const code = language.toLowerCase()
        if (codes.length && code !== 'fa' && code !== edition && !codes.some(selected => selected === code)) continue
        if (code === 'fa' || (isTranslationLocale(code) && (href === '/' + code || href.startsWith('/' + code + '/')))) links[code] = href
      }
      if (!edition) links.fa = pathname
    }
    if (edition) links[edition] = '/' + edition + (base === '/' ? '' : base)
    return links
  }, [pathname, article, edition, codes])
}

export function useIndexFallbacks(links: Record<string, string>) {
  const pathname = usePathname()
  const { edition } = useTranslationDocument()
  const path = edition ? pathname.replace(/^\/[^/]+/, '') || '/' : pathname
  if (path === '/' || toInternalPath(path) === '/blog') return []
  return Object.keys(links).filter(code => code !== 'fa' && (links[code] === '/' + code || links[code] === '/' + code + '/blog'))
}

export function writeTranslation(target: string) {
  const value = target ? `/fa/${target}` : ''
  const expires = target ? '' : ';expires=Thu, 01 Jan 1970 00:00:00 GMT'
  const host = window.location.hostname
  // Google reads the cookie on the host and on the parent domain; clear/set both.
  for (const domain of ['', `;domain=${host}`, host.includes('.') ? `;domain=.${host.split('.').slice(-2).join('.')}` : '']) document.cookie = `googtrans=${value};path=/${domain}${expires}`
}

export function goToLanguage(path: string) {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return
  const url = new URL(path, location.origin)
  if (url.origin !== location.origin) return
  url.search = location.search
  url.hash = location.hash
  location.assign(url.href)
}
