'use client'

import { ITEM_TYPES } from '@/modules/content/domain/items'
import { useEffect } from 'react'
import type { TranslationLocale } from '@/i18n/publication-languages'
import type { TranslationKind } from '@/modules/content/domain/publication-locales'
import { prepareLegacyTranslation } from './prepareLegacyTranslation'

type Item = { id: number; legacy: boolean; sourceVersion: string }
type Queue = { items: Item[]; nextAfter: number | null; freeReady: boolean }
const lock = 'mc-edition-drafts'
const interval = 70_000 // Share the existing ten-per-ten-minute server budget with manual translation.

export default function AutomaticTranslationDrafts({
  locales,
  posts,
  pages,
  catalog = false,
}: {
  locales: TranslationLocale[]
  posts: boolean
  pages: boolean
  catalog?: boolean
}) {
  const selection = locales.join(',')
  useEffect(() => {
    const kinds: TranslationKind[] = []
    if (posts) kinds.push('posts')
    if (pages) kinds.push('pages')
    if (!selection || !kinds.length) return
    const queues = selection.split(',').flatMap((locale) => kinds.map((kind) => ({ locale, kind, after: 0 })))
    const modules = selection
      .split(',')
      .flatMap((locale) => ITEM_TYPES.filter((type) => type !== 'post').map((type) => ({ locale, type, after: 0 })))
    let catalogPosition = 0
    let catalogTurn = false
    const controller = new AbortController()
    const { signal } = controller
    let position = 0
    let pending = false
    const report = (status: string) => {
      if (!signal.aborted) window.dispatchEvent(new CustomEvent(lock, { detail: status }))
    }
    async function step() {
      // Keep only a retry time across tabs. No IDs, content or credentials in storage.
      if (Number(localStorage.getItem(lock)) > Date.now()) return
      catalogTurn = !catalogTurn
      if (catalog && catalogTurn) {
        const queue = modules[catalogPosition++ % modules.length]
        const request = (data: Record<string, unknown>) =>
          fetch('/api/admin/content-translations/catalog', {
            method: 'POST',
            signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...queue, ...data }),
          })
        const response = await request({ action: 'queue' })
        if (response.ok) {
          const page = await response.json()
          if (!page.freeReady) {
            report('provider')
            return
          }
          queue.after = page.item?.id ?? page.nextAfter ?? 0
          if (page.item) {
            report('running')
            localStorage.setItem(lock, String(Date.now() + interval))
            const result = await request({ ...page.item, version: 0, action: 'automatic' })
            if (result.status === 429) localStorage.setItem(lock, String(Date.now() + 600_000))
            report(result.ok ? 'ready' : 'error')
            return
          }
        }
      }
      for (let i = 0; !signal.aborted && i < Math.min(4, queues.length); i++) {
        const queue = queues[position++ % queues.length]
        const { kind, locale, after } = queue
        const params = new URLSearchParams({ kind, locale, after: String(after), view: 'automatic' })
        const response = await fetch('/api/admin/content-translations/batch?' + params, { cache: 'no-store', signal })
        if (!response.ok) {
          report('error')
          continue
        }
        const page: Queue = await response.json()
        if (!page.freeReady) {
          report('provider')
          return
        }
        const item = page.items[0]
        queue.after = item?.id ?? page.nextAfter ?? 0
        if (!item) continue
        report('running')
        const legacy = item.legacy ? await prepareLegacyTranslation(kind, item.id, signal) : {}
        if (signal.aborted) return
        localStorage.setItem(lock, String(Date.now() + interval))
        const result = await fetch('/api/admin/content-translations/' + kind + '/' + item.id + '/' + locale, {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...legacy,
            automatic: true,
            freeBatch: true,
            sourceVersion: item.sourceVersion,
            updatedAt: null,
          }),
        })
        if (result.status === 429) localStorage.setItem(lock, String(Date.now() + 600_000))
        report(result.ok ? 'ready' : 'error')
        return
      }
    }
    async function tick() {
      if (pending || signal.aborted) return
      pending = true
      try {
        if (navigator.locks)
          await navigator.locks.request(lock, { ifAvailable: true }, (acquired) => (acquired ? step() : undefined))
        else await step()
      } catch {
        report('error')
      } finally {
        pending = false
      }
    }
    const first = setTimeout(tick, 1500)
    const timer = setInterval(tick, interval + 2000)
    return () => {
      controller.abort()
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [selection, posts, pages, catalog])
  return null
}
