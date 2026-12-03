'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from '@/platform/routing/navigation'
import { shopQueryString, type ShopQuery } from '@/modules/store/domain/store'
import { applyStoreSearchIntent, interpretStoreSearch, type SearchIntentOptions } from '@/modules/store/domain/search-intent'
import s from './SearchIntent.module.css'

const subscribeReady = () => () => {}
const clientReady = () => true
const serverReady = () => false

export default function SearchIntent({ query, options }: { query: ShopQuery; options: SearchIntentOptions }) {
  const router = useRouter()
  // Native controls stay inert until this server-rendered form has live handlers.
  const ready = useSyncExternalStore(subscribeReady, clientReady, serverReady)
  const [phrase, setPhrase] = useState(query.q)
  const [excluded, setExcluded] = useState<string[]>([])
  const intent = useMemo(() => interpretStoreSearch(phrase, options), [phrase, options])
  const excludedIds = new Set(excluded)
  const selected = intent.filters.filter(filter => !excludedIds.has(filter.id)).map(filter => filter.id)
  const selectedIds = new Set(selected)
  const next = applyStoreSearchIntent(query, intent, selected)
  return <details className={s.root} aria-busy={!ready}>
    <summary>محصول مورد نظرتان را توصیف کنید</summary>
    <form onSubmit={event => { event.preventDefault(); if (phrase.trim()) router.push(`/products${shopQueryString(next)}`) }}>
      <label className={s.label}><span>توضیح کوتاه برای جست‌وجو</span><input type="search" disabled={!ready} value={phrase} onChange={event => { setPhrase(event.target.value.slice(0, 80)); setExcluded([]) }} maxLength={80} placeholder="مثلاً محصول دیجیتال زیر ۱ میلیون تومان تحویل آنی" aria-describedby="store-intent-help" /></label>
      {!ready && <p role="status" className={s.help}>در حال آماده‌سازی جست‌وجو…</p>}
      <p id="store-intent-help" className={s.help}>فقط فیلترهای مشخص‌شده اعمال می‌شوند. بخش‌های دیگر عبارت، به‌صورت متن جست‌وجو می‌شوند.</p>
      {!!intent.filters.length && <fieldset className={s.filters}><legend>فیلترهای تشخیص‌داده‌شده</legend>{intent.filters.map(filter => <label key={filter.id}><input type="checkbox" checked={selectedIds.has(filter.id)} onChange={event => setExcluded(current => event.target.checked ? current.filter(id => id !== filter.id) : [...current, filter.id])} /><span>{filter.label}</span></label>)}</fieldset>}
      {phrase.trim() && <p className={s.remaining}>متن جست‌وجو: <bdi>{next.q || 'بدون محدودیت متنی'}</bdi></p>}
      <div className={s.actions}><button type="submit" disabled={!ready || !phrase.trim()}>جست‌وجو با این انتخاب‌ها</button><span>فیلترها در نتایج هم قابل تغییر و حذف هستند</span></div>
    </form>
  </details>
}
