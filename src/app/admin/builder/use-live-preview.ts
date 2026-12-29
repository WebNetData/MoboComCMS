'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'

type Snapshot = { baseRevision: string; doc: BuilderDoc; saved: string; pageId: string }
/** Serialize writes: aborting fetch does not cancel a server write already in progress. */
export function useBuilderLivePreview({ doc, saved, loading, pageId, draftPushed, draftVersion, revision, refresh, setTabConflict }: {
  doc: BuilderDoc | null; saved: string; loading: boolean; pageId: string
  setTabConflict: (value: boolean) => void
  revision?: string; draftVersion: RefObject<string>
  draftPushed: RefObject<boolean>; refresh: () => void
}) {
  const [state, setState] = useState<'ready' | 'syncing' | 'error'>('ready')
  const [synced, setSynced] = useState<{ doc: BuilderDoc; pageId: string; revision: string; version: string } | null>(null)
  const [error, setError] = useState(''), [retry, setRetry] = useState(0)
  const queued = useRef<Snapshot | null>(null), running = useRef(false), alive = useRef(true)
  const task = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef({ doc, pageId })
  useLayoutEffect(() => { latest.current = { doc, pageId } }, [doc, pageId])
  useEffect(() => { alive.current = true; return () => { alive.current = false; queued.current = null } }, [])
  const drain = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      while (queued.current && alive.current) {
        const next = queued.current; queued.current = null
        const clean = JSON.stringify(next.doc) === next.saved
        if (clean && !draftPushed.current) { setState('ready'); setError(''); continue }
        try {
          const response = await fetch(clean ? `/api/admin/builder/draft?pageId=${encodeURIComponent(next.pageId)}&draftVersion=${encodeURIComponent(draftVersion.current)}` : '/api/admin/builder/draft', clean
            ? { method: 'DELETE' }
            : { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pageId: next.pageId, doc: next.doc, baseRevision: next.baseRevision, draftVersion: draftVersion.current }) })
          if (response.status === 409) {
            queued.current = null
            setTabConflict(true)
            setState('error')
            return
          }
          if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error || 'پیش‌نمایش همگام نشد') }
          if (!alive.current || next.pageId !== latest.current.pageId) continue
          draftVersion.current = clean ? '' : (await response.json()).version
          draftPushed.current = !clean
          setSynced(clean ? null : { doc: next.doc, pageId: next.pageId, revision: next.baseRevision, version: draftVersion.current })
          if (JSON.stringify(next.doc) === JSON.stringify(latest.current.doc)) { refresh(); setError(''); setState('ready') }
        } catch (failure) {
          if (alive.current && next.pageId === latest.current.pageId) { setState('error'); setError(failure instanceof Error ? failure.message : 'ارتباط پیش‌نمایش برقرار نشد') }
        }
      }
    } finally { running.current = false }
  }, [draftPushed, draftVersion, refresh, setTabConflict])
  // A manual save supersedes queued previews, but must wait for an already-sent write.
  const beforeSave = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    queued.current = null
    await task.current
  }, [])
  useEffect(() => {
    if (loading || !doc || !revision) return
    setState('syncing')
    timer.current = setTimeout(() => {
      queued.current = { doc, saved, pageId, baseRevision: revision }
      if (!running.current) task.current = drain()
    }, 400)
    return () => { if (timer.current) clearTimeout(timer.current) }
  }, [doc, saved, loading, pageId, retry, drain, revision])
  const comparisonVersion = state === 'ready' && !loading && synced && synced.pageId === pageId
    && synced.doc === doc && synced.revision === revision ? synced.version : ''
  return { state, error, comparisonVersion, beforeSave, retry: () => setRetry(value => value + 1) }
}
