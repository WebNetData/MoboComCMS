import { useEffect, useMemo, useState, useSyncExternalStore, type SetStateAction } from 'react'
import type { Answer, FormField, PriceLine } from '@/modules/forms/domain/forms'

type Loader<T> = (signal: AbortSignal) => Promise<T>

/** Owns a request for the lifetime of the mounted consumer and its current input. */
export function useFormRequest<T>(load: Loader<T> | null, delay = 0) {
  const resource = useMemo(() => {
    let value: T | null = null
    return {
      snapshot: () => value,
      subscribe(notify: () => void) {
        if (!load || value !== null) return () => undefined
        const controller = new AbortController()
        const timer = window.setTimeout(() => {
          void load(controller.signal).then(result => {
            if (controller.signal.aborted) return
            value = result
            notify()
          }).catch(() => undefined)
        }, delay)
        return () => {
          window.clearTimeout(timer)
          controller.abort()
        }
      },
    }
  }, [delay, load])
  return useSyncExternalStore(resource.subscribe, resource.snapshot, () => null)
}

export type Bill = { lines: PriceLine[]; total: number }
type Quote = { bill: Bill | null; note: string }

/** Send priced values and the earlier answers that control whether those prices apply. */
function quoteFields(fields: FormField[]) {
  const needed = new Set<string>()
  for (const field of [...fields].reverse()) {
    if (field.type !== 'price' && field.type !== 'fxamount' && !field.prices?.length && !needed.has(field.id)) continue
    if (field.type !== 'price') needed.add(field.id)
    for (const condition of field.showIf || []) needed.add(condition.field)
  }
  return [...needed]
}

async function fetchQuote(slug: string, body: string, signal: AbortSignal): Promise<Quote> {
  try {
    const response = await fetch(`/api/forms/${encodeURIComponent(slug)}/quote`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal,
    })
    if (!response.ok) {
      const error = await response.json().catch(() => null)
      return { bill: null, note: typeof error?.error === 'string' ? error.error : '' }
    }
    const bill = await response.json() as Bill
    return { bill, note: '' }
  } catch {
    return { bill: null, note: 'ارتباط برقرار نشد' }
  }
}

export function useFormQuote(slug: string, fields: FormField[], answers: Record<string, Answer>, enabled: boolean) {
  const ids = useMemo(() => quoteFields(fields), [fields])
  const body = enabled ? JSON.stringify({ values: Object.fromEntries(ids.map(id => [id, answers[id]])) }) : null
  const load = useMemo(() => body === null ? null : (signal: AbortSignal) => fetchQuote(slug, body, signal), [body, slug])
  return useFormRequest(load, 400)
}

type Answers = Record<string, Answer>
const EMPTY_ANSWERS: Answers = {}
const DRAFT_EXCLUDED = new Set(['secret', 'devicelock', 'file', 'signature', 'slot'])

function draftSnapshot(key: string, allowed: Set<string>) {
  let snapshot: Answers | undefined
  return () => {
    if (snapshot) return snapshot
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) || 'null')
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        return snapshot = Object.fromEntries(Object.entries(saved).filter(([id]) => allowed.has(id))) as Answers
      }
    } catch { /* Storage is unavailable or the saved draft is invalid. */ }
    return snapshot = EMPTY_ANSWERS
  }
}

const noDraft = () => EMPTY_ANSWERS
// The draft is an initial snapshot. Another tab must not overwrite edits in this session.
const noDraftUpdates = () => () => undefined

export function useFormDraft(slug: string, fields: FormField[], enabled: boolean, sent: boolean) {
  const key = `mc.form.${slug}`
  const allowed = useMemo(() => new Set(fields.filter(field => !DRAFT_EXCLUDED.has(field.type)).map(field => field.id)), [fields])
  const read = useMemo(() => enabled ? draftSnapshot(key, allowed) : noDraft, [enabled, key, allowed])
  const draft = useSyncExternalStore(noDraftUpdates, read, noDraft)
  const [edits, setEdits] = useState<{ answers: Answers; restored: boolean } | null>(null)
  const answers = edits?.answers ?? draft
  const restored = edits?.restored ?? Object.keys(draft).length > 0
  const setAnswers = (update: SetStateAction<Answers>) => setEdits(current => ({
    answers: typeof update === 'function' ? update(current?.answers ?? draft) : update,
    restored: current?.restored ?? restored,
  }))
  const dropDraft = () => { try { window.localStorage.removeItem(key) } catch { /* Storage is unavailable. */ } }
  const restart = () => {
    dropDraft()
    setEdits({ answers: EMPTY_ANSWERS, restored: false })
  }
  useEffect(() => {
    if (!enabled || sent || !edits || (!edits.restored && edits.answers === EMPTY_ANSWERS)) return
    const body = JSON.stringify(Object.fromEntries(Object.entries(edits.answers).filter(([id]) => allowed.has(id))))
    const timer = window.setTimeout(() => {
      try { window.localStorage.setItem(key, body) } catch { /* Storage is full or unavailable. */ }
    }, 500)
    return () => window.clearTimeout(timer)
  }, [enabled, sent, edits, allowed, key])
  return { answers, setAnswers, restored, restart, dropDraft }
}
