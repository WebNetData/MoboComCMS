'use client'

import { useModuleEnabled } from '@/extensions/client/ExtensionProvider'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from '@/platform/routing/navigation'
import { PublicForm } from '@/components/site/OptionalSections'
import { isTranslationLocale, type TranslationLocale } from '@/i18n/publication-languages'
import { directionOfLanguage, languageTag } from '@/i18n/language-direction'
import type { FormDefinition, FormState } from '@/modules/forms/domain/forms'
import { editorialMedia, type EditorialMedia } from '@/shared/media/editorial'
import type EditorialPlayer from '@/components/media/EditorialPlayer'
import { useFormRequest } from './form-request'

type LoadedForm = { form: FormDefinition; state: FormState; translatedCopy?: Record<string, string>; translationLocale?: TranslationLocale }
type Mount = { id: number; node: Element } & (
  { slug: string; locale?: TranslationLocale; media?: never }
  | { media: EditorialMedia; Player: typeof EditorialPlayer }
)
let nextId = 0
/** The list without placeholders that left the page; the same list when none did (no needless render). */
const connected = (list: Mount[]) => (list.every((mount) => mount.node.isConnected) ? list : list.filter((mount) => mount.node.isConnected))
type PendingForm = { controller: AbortController; response: Promise<LoadedForm | null>; subscribers: number }
const loading = new Map<string, PendingForm>()

function fetchEmbed(path: string, signal: AbortSignal) {
  let pending = loading.get(path)
  if (!pending) {
    const controller = new AbortController()
    const request: PendingForm = {
      controller, subscribers: 0,
      response: fetch(path, { cache: 'no-store', signal: controller.signal })
        .then(response => response.ok ? response.json() : null).catch(() => null)
        .finally(() => { if (loading.get(path) === request) loading.delete(path) }),
    }
    loading.set(path, request)
    pending = request
  }
  const request = pending
  request.subscribers++
  const cancel = () => {
    if (--request.subscribers === 0 && loading.get(path) === request) {
      loading.delete(path)
      request.controller.abort()
    }
  }
  signal.addEventListener('abort', cancel, { once: true })
  return request.response.finally(() => signal.removeEventListener('abort', cancel))
}

function EmbeddedForm({ mount }: { mount: Extract<Mount, { slug: string }> }) {
  const path = `/api/forms/${encodeURIComponent(mount.slug)}${mount.locale ? `?locale=${mount.locale}` : ''}`
  const load = useMemo(() => (signal: AbortSignal) => fetchEmbed(path, signal), [path])
  const found = useFormRequest(load)
  useEffect(() => {
    if (!found || !mount.locale) return
    const lang = languageTag(found.translationLocale ?? 'fa')
    mount.node.setAttribute('lang', lang)
    mount.node.setAttribute('dir', directionOfLanguage(lang))
  }, [found, mount])
  return found ? <PublicForm form={found.form} state={found.state} translatedCopy={found.translatedCopy} translationLocale={found.translationLocale} /> : null
}

/**
 * A form placed in written content (a `[form slug="…"]` shortcode or the editor's «فرم» block) leaves an empty
 * `[data-mc-form]` placeholder; this mounts the live form into each one, inside the site's own providers (a portal),
 * and again when the page's content changes. A form that is not published leaves its place empty.
 */
export default function FormEmbeds() {
  const pathname = usePathname()
  const formsOn = useModuleEnabled('forms')
  const [mounts, setMounts] = useState<Mount[]>([])
  useEffect(() => {
    const scan = () => {
      const nodes = [...document.querySelectorAll('[data-mc-form],figure[data-mc-media]')].filter((node) => (formsOn || !node.hasAttribute('data-mc-form')) && !node.hasAttribute('data-mc-mounted') && !(node.hasAttribute('data-mc-media') && pathname?.startsWith('/admin')))
      if (!nodes.length) { setMounts(connected); return }
      const fresh: Mount[] = []
      const locale = window.location.pathname.split('/')[1]
      for (const node of nodes) {
        node.setAttribute('data-mc-mounted', '')
        if (node.hasAttribute('data-mc-media')) {
          const media = editorialMedia({ kind: node.getAttribute('data-mc-media'), src: node.getAttribute('data-mc-src'), title: node.getAttribute('data-mc-title'), poster: node.getAttribute('data-mc-poster') || '', audioKind: node.getAttribute('data-mc-audio-kind'), ratio: node.getAttribute('data-mc-ratio') })
          const slot = node.querySelector(':scope > [data-mc-player]')
          if (media && slot) {
            // Older Classic insertions could nest later figures in this slot. Rescue
            // them in document order before enhancement clears the native fallback.
            let after = node
            for (const nested of slot.querySelectorAll('figure[data-mc-media]')) { after.after(nested); after = nested }
            // Keep the native fallback usable if the optional player chunk cannot load.
            void import('@/components/media/EditorialPlayer').then(({ default: Player }) => {
              if (!slot.isConnected || !node.contains(slot)) return
              slot.querySelectorAll('video,audio').forEach(element => (element as HTMLMediaElement).pause())
              slot.replaceChildren()
              const mount = { id: ++nextId, node: slot, media, Player }
              setMounts(list => [...connected(list), mount])
            }).catch(() => { /* The native player remains in the document. */ })
          }
        } else {
          fresh.push({ id: ++nextId, node, slug: node.getAttribute('data-mc-form') || '', locale: isTranslationLocale(locale) ? locale : undefined })
        }
      }
      setMounts((list) => [...connected(list), ...fresh])
    }
    scan()
    // Written content is set as HTML and may be replaced (navigation, a preview): look again when it changes.
    let timer = 0
    const observer = new MutationObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(scan, 80) })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => { observer.disconnect(); window.clearTimeout(timer) }
  }, [pathname, formsOn])
  return <>{mounts.filter(mount => (mount.media || formsOn) && mount.node.isConnected).map(mount => createPortal(
    mount.media ? <mount.Player media={mount.media} /> : <EmbeddedForm mount={mount} />,
    mount.node, `content-${mount.id}`,
  ))}</>
}
