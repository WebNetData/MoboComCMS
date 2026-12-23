'use client'

import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import Link from '@/components/AppLink'
import { normalizePersian } from '@/shared/text/persian'
import styles from './SearchPage.module.css'

const STORE = 'mobocom.search.history.v1'
const CHANGE = 'mobocom-search-history-change'
const LIMIT = 8
const EMPTY: string[] = []
type History = { scope: string; terms: string[] }

function snapshot() {
  // Browsers can copy a same-origin opener's sessionStorage into a new tab.
  if (window.opener) return false as const
  try { return sessionStorage.getItem(STORE) }
  catch { return false as const }
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGE, listener)
  return () => window.removeEventListener(CHANGE, listener)
}

function readHistory(raw: string | null, scope: string): History | null {
  if (!raw || raw.length > 5_000) return null
  try {
    const saved = JSON.parse(raw) as Partial<History> | null
    if (!saved || saved.scope !== scope || !Array.isArray(saved.terms)) return null
    return { scope, terms: saved.terms.filter(term => typeof term === 'string' && term.length > 0 && term.length <= 100).slice(0, LIMIT) }
  } catch { return null }
}

function writeHistory(value: History | null) {
  if (window.opener) return false
  try {
    if (value) sessionStorage.setItem(STORE, JSON.stringify(value))
    else sessionStorage.removeItem(STORE)
    window.dispatchEvent(new Event(CHANGE))
    return true
  } catch { return false }
}

export default function SearchHistory({ query, scope }: { query: string; scope: string }) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => undefined)
  const [blocked, setBlocked] = useState(false)
  const help = useId()
  const saved = readHistory(typeof raw === 'string' ? raw : null, scope)
  const terms = saved?.terms ?? EMPTY

  useEffect(() => {
    const currentRaw = snapshot()
    if (currentRaw === false) {
      if (window.opener) {
        try { sessionStorage.removeItem(STORE) } catch { /* Storage is blocked. */ }
      }
      return
    }
    const current = readHistory(currentRaw, scope)
    if (currentRaw && !current) writeHistory(null)
    if (!current || !query) return
    const key = normalizePersian(query)
    if (!key || current.terms[0] === query) return
    writeHistory({ scope, terms: [query, ...current.terms.filter(term => normalizePersian(term) !== key)].slice(0, LIMIT) })
  }, [query, scope])

  const save = (value: History | null) => setBlocked(!writeHistory(value))

  return <details className={styles.history}>
    <summary>تاریخچهٔ جست‌وجو</summary>
    <p id={help} className={styles.help}>با روشن‌کردن، تا هشت عبارت بعدی برای استفادهٔ دوباره در همین زبانه ذخیره می‌شود.</p>
    <div className={styles.historyControls}>
      <label>
        <input type="checkbox" checked={!!saved} disabled={raw === undefined || raw === false} aria-describedby={help}
          onChange={event => save(event.currentTarget.checked ? { scope, terms: [] } : null)} />
        نگه‌داشتن تاریخچه در این زبانه
      </label>
      {saved && <button type="button" className="btn btn-ghost btn-sm" aria-disabled={!terms.length}
        onClick={() => { if (terms.length) save({ scope, terms: [] }) }}>پاک‌کردن تاریخچه</button>}
    </div>
    {raw === false && <p className={styles.help} role="status">تاریخچه در این زبانه در دسترس نیست.</p>}
    {blocked && <p role="alert">تغییر تاریخچه ذخیره نشد.</p>}
    {saved && (terms.length ? (
      <ul className={styles.chips} aria-label="جست‌وجوهای اخیر">
        {terms.map(term => <li key={term}><Link href={'/search?q=' + encodeURIComponent(term)} prefetch={false} rel="nofollow"><bdi>{term}</bdi></Link></li>)}
      </ul>
    ) : <p className={styles.help} role="status">تاریخچه خالی است.</p>)}
  </details>
}
