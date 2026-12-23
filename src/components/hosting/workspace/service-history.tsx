'use client'

import { useEffect, useState } from 'react'
import Icon from '@/components/site/Icon'
import { moment } from '@/app/dashboard/services/shared'
import { historyActionLabels, historyStatusLabels, type ServiceHistoryEntry, type ServiceHistoryPage } from '@/modules/hosting/domain/service-history'
import DnsRecordSummary from './dns-record-summary'
import OperationStages from './operation-stages'

export default function OperationHistory({ id, resource, createdAt }: { id: number; resource: 'services' | 'domains'; createdAt: string }) {
  const [rows, setRows] = useState<ServiceHistoryEntry[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [query, setQuery] = useState<{ cursor: string | null }>({ cursor: null })
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ view: 'history' })
    if (query.cursor) params.set('cursor', query.cursor)
    fetch('/api/hosting/' + resource + '/' + id + '?' + params, { cache: 'no-store', signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error('History unavailable')
        return response.json() as Promise<ServiceHistoryPage>
      })
      .then(page => {
        if (controller.signal.aborted) return
        setRows(current => query.cursor ? [...current, ...page.rows] : page.rows)
        setNext(page.next)
        setState('ready')
      })
      .catch(() => { if (!controller.signal.aborted) setState('failed') })
    return () => controller.abort()
  }, [id, resource, query])

  function load(cursor: string | null) {
    setState('loading')
    setQuery({ cursor })
  }

  return <section className="hs-panel hs-history" aria-labelledby="hs-history">
    <h2 id="hs-history"><Icon name="activity" size={18} />{resource === 'domains' ? 'رویدادها و عملیات دامنه' : 'رویدادها و عملیات سرویس'}</h2>
    <ol>
      {rows.map(row => {
        const style = row.status === 'FAILED' ? 'failed' : row.status === 'DONE' ? 'done' : 'waiting'
        return <li key={row.source + ':' + row.id} className={'is-' + style}>
          <span className="hs-dot" aria-hidden="true" />
          <b>{row.source === 'provider' ? (resource === 'domains' ? 'درخواست ثبت‌کننده · ' : 'درخواست میزبان · ') : ''}{historyActionLabels[row.kind] || row.kind}</b>
          <span>{historyStatusLabels[row.status] || 'در حال بررسی'}</span>
          {row.dnsRecordChange ? <DnsRecordSummary change={row.dnsRecordChange} note={row.dnsRecordNote} evidence={row.dnsRecordEvidence} /> : row.detail && <span>{row.detail}</span>}
          <time dateTime={row.createdAt}>{moment.format(new Date(row.createdAt))}</time>
          {row.updatedAt && row.updatedAt !== row.createdAt && <span>آخرین تغییر <time dateTime={row.updatedAt}>{moment.format(new Date(row.updatedAt))}</time></span>}
          {row.verificationStartedAt && <span>آخرین شروع بررسی نزد ارائه‌دهنده <time dateTime={row.verificationStartedAt}>{moment.format(new Date(row.verificationStartedAt))}</time></span>}
          {row.source === 'provider' && <OperationStages resource={resource} id={id} operation={row.id} />}
        </li>
      })}
      {state === 'ready' && !next && <li className="is-done"><span className="hs-dot" aria-hidden="true" /><b>ثبت سفارش</b><time dateTime={createdAt}>{moment.format(new Date(createdAt))}</time></li>}
    </ol>
    {state === 'loading' && <p role="status" className="sa-hint">در حال دریافت رویدادها…</p>}
    {state === 'failed' && <p role="alert" className="hs-error">دریافت تاریخچه ممکن نشد.</p>}
    {(next || query.cursor || state === 'failed') && <div className="hs-more">
      <button type="button" className="btn btn-ghost" aria-disabled={state === 'loading' || (state === 'ready' && !next)}
        onClick={() => {
          if (state === 'failed') load(query.cursor)
          else if (state === 'ready' && next) load(next)
        }}>
        {state === 'failed' ? 'تلاش دوباره' : state === 'ready' && !next ? 'همهٔ رویدادها نمایش داده شد' : 'رویدادهای قدیمی‌تر'}
      </button>
    </div>}
  </section>
}
