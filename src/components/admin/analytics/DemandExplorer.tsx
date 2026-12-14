'use client'

import { useState } from 'react'
import DemandCalendar from './DemandCalendar'
import Link from '@/components/AppLink'
import { normalizePersian } from '@/shared/text/persian'
import { useControlNavigation } from '@/components/admin/navigation/ControlNavigation'
import styles from '../Operations.module.css'

type Search = { value: string; count: number }
type Request = { id: number; section: string; title: string; count: number }

export default function DemandExplorer({ searches, requests }: { searches: Search[]; requests: Request[] }) {
  const { groups: menuGroups } = useControlNavigation()
  const canCreate = menuGroups.some(group => group.items.some(item => item.href === '/admin/ai/production'))
  const [copyState, setCopyState] = useState('')
  const [needle, setNeedle] = useState('')
  const [matchedOnly, setMatchedOnly] = useState(false)
  const groups = new Map<string, Search>()
  for (const row of searches) {
    const key = normalizePersian(row.value)
    if (!key) continue
    const previous = groups.get(key)
    groups.set(key, { value: previous?.value ?? row.value, count: row.count + (previous?.count ?? 0) })
  }
  const ranked = [...groups].sort((a,b) => b[1].count - a[1].count)
  const normalized = normalizePersian(needle)
  const candidates = requests.map(request => ({ request, words: new Set(normalizePersian(request.title).split(' ')) }))
  const visible = ranked.flatMap(([key, row]) => {
    if (!key.includes(normalized)) return []
    const terms = key.split(' ').filter(word => word.length >= 2)
    const match = candidates.find(({ words }) => terms.length && terms.every(word => words.has(word)))?.request
    return matchedOnly && !match ? [] : [{ ...row, match }]
  })
  return <section className={styles.panel} data-tone="sea" aria-labelledby="demand-explorer">
    <h3 id="demand-explorer">جست‌وجوهای بی‌نتیجه</h3>
    <p>عبارت‌های با دست‌کم ۳ جست‌وجو در این بازه. نگارش‌های فارسی و عربی یک عبارت در همین فهرست با هم شمرده می‌شوند.</p>
    <div className={styles.controls}>
      <input type="search" aria-label="فیلتر جست‌وجوهای بی‌نتیجه" placeholder="فیلتر عبارت‌ها" value={needle} onChange={e => setNeedle(e.target.value)} />
      {!!requests.length && <button type="button" aria-pressed={matchedOnly} onClick={() => setMatchedOnly(!matchedOnly)}>دارای درخواست مشابه</button>}
    </div>
    <ul className={styles.list}>{visible.map(row => <li key={row.value} className={styles.row}>
      <div><strong dir="auto">{row.value}</strong>
        <small>{row.count.toLocaleString('fa-IR')} بار جست‌وجو</small>
        <meter min={0} max={ranked[0][1].count} value={row.count} aria-label="تعداد جست‌وجو نسبت به بیشترین تکرار" />
      </div>
      <Link href={'/search?q=' + encodeURIComponent(row.value)}>آزمون جست‌وجو</Link>
      {row.match && <Link href={'/admin/content-requests?section=' + encodeURIComponent(row.match.section) + '&id=' + row.match.id}>
        درخواست مشابه · {row.match.count.toLocaleString('fa-IR')} حامی</Link>}
    </li>)}</ul>
    {canCreate && visible.length>0 && <DemandCalendar rows={visible}/>}
    {canCreate && visible.length > 0 && <div className={styles.controls}>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(visible.map(row => row.value).join('\n'))
          setCopyState('موضوع‌های فهرست کپی شدند. پیش از تولید، عبارت‌ها را بازبینی کنید.')
        } catch { setCopyState('مرورگر اجازهٔ کپی نداد.') }
      }}>کپی موضوع‌های این فهرست</button>
      <Link href="/admin/ai/production">باز کردن مرکز تولید</Link>
      {copyState && <p role="status">{copyState}</p>}
    </div>}
    {!visible.length && <p role="status">عبارتی با این شرایط پیدا نشد.</p>}
  </section>
}
