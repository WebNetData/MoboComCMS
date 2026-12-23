'use client'

import { useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import { useControlNavigation } from '@/components/admin/navigation/ControlNavigation'
import { ITEM_LABEL } from '@/modules/content/domain/items'
import { languageName } from '@/i18n/language-direction'
import { SEARCH_DEMAND_SECTIONS, type SearchDemandSignal } from '@/modules/analytics/domain/search-demand'
import type { demandPriority } from '@/modules/analytics/server/demand-priority'
import { normalizePersian } from '@/shared/text/persian'
import styles from '../Operations.module.css'
import DemandCalendar from './DemandCalendar'

type Recommendations = Awaited<ReturnType<typeof demandPriority>>['recommendations']
type Requests = Awaited<ReturnType<typeof demandPriority>>['requests']
const quantity = (value: number) => value.toLocaleString('fa-IR')

function searchUrl(row: SearchDemandSignal) {
  const params = new URLSearchParams({ q: row.value })
  if (row.type !== 'all') params.set('type', row.type)
  if (row.locale !== 'fa') params.set('lang', row.locale)
  return '/search?' + params
}

function RecommendationList({ id, title, rows, children }: {
  id: string; title: string; rows: SearchDemandSignal[]; children?: ReactNode
}) {
  return <section className={styles.panel} data-tone="sea" aria-labelledby={id}>
    <h3 id={id}>{title}</h3>
    {rows.length ? <ul className={styles.list}>{rows.map(row => <li key={JSON.stringify([row.type, row.locale, row.value])} className={styles.row}>
      <div>
        <strong dir="auto">{row.value}</strong>
        <small>{row.type === 'page' ? 'برگه' : row.type === 'all' ? 'همهٔ بخش‌ها' : ITEM_LABEL[row.type].one} · <bdi>{languageName(row.locale)}</bdi>
          {' · '}{quantity(row.empty)} بی‌نتیجه، {quantity(row.few)} کم‌نتیجه از {quantity(row.total)} جست‌وجو
        </small>
      </div>
      <Link href={searchUrl(row)}>آزمون جست‌وجو</Link>
      {row.type === 'product' && <Link href={'/admin/store/products?q=' + encodeURIComponent(row.value)}>بررسی کاتالوگ</Link>}
    </li>)}</ul> : <p className="muted">در این بازه پیشنهادی ثبت نشده است.</p>}
    {children}
  </section>
}

function ProductionPlan({ rows, requests }: { rows: SearchDemandSignal[]; requests: Requests }) {
  const { groups } = useControlNavigation()
  const [status, setStatus] = useState('')
  if (!groups.some(group => group.items.some(item => item.href === '/admin/ai/production'))) return null
  const topics = rows.map(row => {
    const section = row.type !== 'page' && row.type !== 'all' ? SEARCH_DEMAND_SECTIONS[row.type] : null
    const match = requests.find(request => request.section === section && normalizePersian(request.title) === row.value)
    return { value: row.value, count: row.empty + row.few, match }
  })
  return <>
    <DemandCalendar rows={topics} />
    <div className={styles.controls}>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText([...new Set(topics.map(topic => topic.value))].join('\n'))
          setStatus('موضوع‌های تولید کپی شدند.')
        } catch { setStatus('مرورگر اجازهٔ کپی نداد.') }
      }}>کپی موضوع‌های تولید</button>
      <Link href="/admin/ai/production">باز کردن مرکز تولید</Link>
      {status && <p role="status">{status}</p>}
    </div>
  </>
}

export default function SearchDemandRecommendations({ data, requests }: { data: Recommendations; requests: Requests }) {
  return <>
    <p>این پیشنهادها از عبارت‌هایی می‌آیند که دست‌کم سه بار صفر تا دو نتیجه داشته‌اند و بیشتر جست‌وجوهایشان کم‌نتیجه بوده است.</p>
    <div className={styles.demandGrid}>
      {data.canViewProduction && <RecommendationList id="search-production" title="پیشنهاد تولید محتوا" rows={data.production}>
        {!!data.production.length && <ProductionPlan rows={data.production} requests={requests} />}
      </RecommendationList>}
      {data.canViewSupply && <RecommendationList id="search-supply" title="پیشنهاد تأمین کالا" rows={data.supply} />}
      {!!data.review.length && <RecommendationList id="search-review" title="جست‌وجوهای سراسری برای بررسی" rows={data.review} />}
    </div>
  </>
}
