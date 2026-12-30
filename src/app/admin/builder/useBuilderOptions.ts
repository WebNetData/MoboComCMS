'use client'

import { useEffect, useState } from 'react'

/** Only show results for the current request. The caller owns the selection. */
export function useBuilderOptions<Row>(url: string | null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; rows: Row[] | null }>()
  const key = attempt + ':' + url
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(url, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error()
        const { options } = await response.json()
        if (!Array.isArray(options)) throw new Error()
        if (!controller.signal.aborted) setResult({ key, rows: options })
      } catch {
        if (!controller.signal.aborted) setResult({ key, rows: null })
      }
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [key, url])
  return {
    rows: result?.key === key ? result.rows : undefined,
    retry: () => setAttempt(n => n + 1),
  }
}
