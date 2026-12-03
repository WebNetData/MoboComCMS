'use client'

import { useState } from 'react'
import Link from '@/components/AppLink'
import { CODE_RECALL_REASONS, type CodeRecallReason } from '@/modules/store/domain/code-batches'
import { Notice, fa, faDate } from '../../shared'

type Batch = {
  id: number
  variantId: number | null
  createdAt: string
  recalledAt: string | null
  recallReason: CodeRecallReason | null
  _count: { codes: number }
}
type AffectedCode = { codeId: number; orderId: number; line: number | null; returned: boolean; canReplace: boolean }
type BatchStatus = Pick<Batch, 'recalledAt' | 'recallReason'>
type RunAction = (body: Record<string, unknown>, done: (data: Record<string, unknown>) => string) => Promise<boolean>

export default function CodeBatchList({ batches, nextBatch, variants, endpoint, busy, onAction }: {
  batches: Batch[]; nextBatch: number | null; variants: { id: number; name: string }[]; endpoint: string; busy: boolean; onAction: RunAction
}) {
  const [history, setHistory] = useState<{ batches: Batch[]; nextBatch: number | null } | null>(null)
  const [loadingPage, setLoadingPage] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const cursor = history ? history.nextBatch : nextBatch
  const visible = new Map([...history?.batches ?? [], ...batches].map(batch => [batch.id, batch]))

  async function loadMore() {
    if (!cursor || loadingPage) return
    setLoadingPage(true)
    setHistoryError('')
    try {
      const response = await fetch(`${endpoint}?beforeBatch=${cursor}`, { cache: 'no-store' })
      if (!response.ok) throw new Error('سری‌های قدیمی‌تر دریافت نشدند.')
      const data = await response.json()
      if (!Array.isArray(data.batches)) throw new Error('سری‌های قدیمی‌تر دریافت نشدند.')
      setHistory(current => ({ batches: [...current?.batches ?? [], ...data.batches], nextBatch: data.nextBatch ?? null }))
    } catch (problem) {
      setHistoryError(problem instanceof Error ? problem.message : 'ارتباط با فروشگاه برقرار نشد.')
    } finally { setLoadingPage(false) }
  }

  if (!batches.length) return null
  return <section className="mq-item" aria-label="سری‌های کد">
    <h3>سری‌های کد</h3>
    <ul className="sa-rows">{[...visible.values()].sort((a, b) => b.id - a.id).map(batch => <li key={batch.id}>
      <BatchRow batch={batch} variant={variants.find(row => row.id === batch.variantId)?.name}
        endpoint={endpoint} busy={busy} onAction={onAction} />
    </li>)}</ul>
    {historyError && <Notice tone="error">{historyError}</Notice>}
    {cursor && <button className="btn btn-ghost" type="button" disabled={loadingPage || busy} onClick={() => void loadMore()}>سری‌های قدیمی‌تر</button>}
  </section>
}

function BatchRow({ batch, variant, endpoint, busy, onAction }: {
  batch: Batch; variant?: string; endpoint: string; busy: boolean; onAction: RunAction
}) {
  const [detail, setDetail] = useState<{ batch: BatchStatus; orders: AffectedCode[] } | null>(null)
  const [reason, setReason] = useState('')
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(false)
  const orders = detail?.orders
  const status = detail?.batch.recalledAt ? detail.batch : batch

  async function loadOrders() {
    setLoading(true)
    setLoadError('')
    try {
      const response = await fetch(`${endpoint}?batch=${batch.id}`, { cache: 'no-store' })
      if (!response.ok) throw new Error('سفارش‌های این سری دریافت نشد.')
      const body = await response.json()
      if (!Array.isArray(body.orders) || !body.batch) throw new Error('سفارش‌های این سری دریافت نشد.')
      setDetail(body)
    } catch (problem) {
      setLoadError(problem instanceof Error ? problem.message : 'ارتباط با فروشگاه برقرار نشد.')
    } finally { setLoading(false) }
  }

  return <details onToggle={event => {
    if (event.currentTarget.open && !orders && !loading && !loadError) void loadOrders()
  }}>
    <summary className="sa-link">سری {fa(batch.id)} · {fa(batch._count.codes)} کد · {faDate(batch.createdAt, true)}{variant ? ` · ${variant}` : ''}{status.recalledAt ? ' · فراخوان شد' : ''}</summary>
    <div className="mq-item">
      {status.recalledAt ? <p className="sa-sub">{status.recallReason ? CODE_RECALL_REASONS[status.recallReason] : 'فراخوان‌شده'}</p> :
        <div className="mq-foot">
          <label className="sa-field"><span>دلیل فراخوان سری {fa(batch.id)}</span>
            <select className="input" value={reason} onChange={event => setReason(event.target.value)} disabled={busy}>
              <option value="">انتخاب دلیل</option>
              {Object.entries(CODE_RECALL_REASONS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-secondary" disabled={!reason || busy || loading} onClick={async () => {
            if (await onAction({ action: 'recall-batch', batchId: batch.id, reason }, () => 'سری کد فراخوان شد. اعلان در سفارش‌های مربوط ثبت شد.')) await loadOrders()
          }}>ثبت فراخوان این سری</button>
        </div>}
      {loading && <p role="status">در حال دریافت سفارش‌ها…</p>}
      {loadError && <><Notice tone="error">{loadError}</Notice><button className="btn btn-ghost" type="button" disabled={loading} onClick={() => void loadOrders()}>تلاش دوباره</button></>}
      {orders?.length === 0 && <p className="sa-sub">تحویل ثبت‌شده‌ای برای این سری وجود ندارد.</p>}
      {!!orders?.length && <ul className="sa-rows" aria-label="سفارش‌های این سری">{orders.map(order => <li key={order.codeId}>
        <Link href={`/admin/store/orders/${order.orderId}`}>سفارش {fa(order.orderId)}{order.line !== null ? ` · ردیف ${fa(order.line + 1)}` : ''}</Link>
        {order.returned && <span> · پس گرفته شد</span>}
        {order.canReplace && <button type="button" className="btn btn-ghost" disabled={busy || loading} onClick={async () => {
          if (await onAction({ action: 'replace', codeId: order.codeId }, () => 'کد جایگزین شد و در سفارش خریدار قرار گرفت.')) await loadOrders()
        }}>جایگزینی کد سفارش {fa(order.orderId)}</button>}
      </li>)}</ul>}
    </div>
  </details>
}
