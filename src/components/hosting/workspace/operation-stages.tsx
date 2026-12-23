'use client'

import { useEffect, useState } from 'react'
import { moment } from '@/app/dashboard/services/shared'
import { operationStages, type OperationHistoryPage } from '@/modules/hosting/domain/service-history'

export default function OperationStages({ resource, id, operation }: { resource: 'services' | 'domains'; id: number; operation: string }) {
  const [query, setQuery] = useState<{ before: number | null } | null>(null)
  const [rows, setRows] = useState<OperationHistoryPage['rows']>([])
  const [next, setNext] = useState<number | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    if (!query) return
    const controller = new AbortController()
    const params = new URLSearchParams({ view: 'operation-history', operation })
    if (query.before) params.set('before', String(query.before))
    fetch('/api/hosting/' + resource + '/' + id + '?' + params, { cache: 'no-store', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error('Operation history unavailable')
        return response.json() as Promise<OperationHistoryPage>
      })
      .then(result => {
        if (controller.signal.aborted) return
        setRows(current => query.before ? [...current, ...result.rows] : result.rows)
        setNext(result.next)
        setState('ready')
      })
      .catch(() => { if (!controller.signal.aborted) setState('failed') })
    return () => controller.abort()
  }, [resource, id, operation, query])

  function load(before: number | null) {
    setState('loading')
    setQuery({ before })
  }

  return <details onToggle={event => {
    if (event.currentTarget.open && !query) load(null)
  }}>
    <summary>مراحل عملیات</summary>
    <dl>{rows.map(row => <div key={row.id}>
      <dt>{operationStages[row.stage]}</dt>
      <dd><time dateTime={row.at}>{moment.format(new Date(row.at))}</time></dd>
    </div>)}</dl>
    {state === 'loading' && <p role="status" className="sa-hint">در حال دریافت مراحل…</p>}
    {state === 'ready' && !rows.length && <p className="sa-hint">مرحله‌ای برای این درخواست ثبت نشده است.</p>}
    {state === 'failed' && <p role="alert" className="hs-error">دریافت مراحل ممکن نشد.</p>}
    {(next || query?.before || state === 'failed') && <button type="button" className="btn btn-ghost"
      aria-disabled={state === 'loading' || (state === 'ready' && !next)} onClick={() => {
        if (state === 'failed') load(query?.before ?? null)
        else if (state === 'ready' && next) load(next)
      }}>
      {state === 'failed' ? 'تلاش دوباره' : state === 'ready' && !next ? 'همهٔ مراحل نمایش داده شد' : 'مراحل قدیمی‌تر'}
    </button>}
  </details>
}
