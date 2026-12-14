'use client'

import { useState, type ReactNode } from 'react'
import s from '@/components/Growth.module.css'

type Entry = { key: string; kind: string; title: string; node: ReactNode }
export default function PersonalShelf({ entries, fa, preferred="" }: { entries: Entry[]; fa: boolean;preferred?:string }) {
  const [kind, setKind] = useState(entries.some(row=>row.kind===preferred)?preferred:'')
  const [saved,setSaved]=useState(preferred)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  async function remember(){
    setSaving(true)
    const response=await fetch('/api/account/library/shelf',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind})}).catch(()=>null)
    if(response?.ok) setSaved(kind)
    setMessage(response?.ok?(fa?'انتخاب شما در همهٔ دستگاه‌ها ذخیره شد.':'Saved on all devices.'):(fa?'ذخیره نشد. دوباره تلاش کنید.':'Could not save. Try again.'))
    setSaving(false)
  }
  const [hidden, setHidden] = useState<string[]>([])
  const reasons: Record<string, string> = fa
    ? {
        listen: 'شنیده‌ها',
        follow: 'دنبال‌شده‌ها',
        favorite: 'علاقه‌مندی‌ها',
        rated: 'امتیازهای بالا',
        view: 'بازدیدها',
      }
    : {
        listen: 'Listening',
        follow: 'Following',
        favorite: 'Favorites',
        rated: 'Highly rated',
        view: 'Recent views',
      }
  const excluded = new Set(hidden)
  const visible = entries.filter((entry) => (!kind || entry.kind === kind) && !excluded.has(entry.key))
  return (
    <div className={s.desk}>
      <div className={s.tools} role="group" aria-label={fa ? 'منبع پیشنهاد' : 'Suggestion source'}>
        <button type="button" aria-pressed={!kind} onClick={() => setKind('')}>
          {fa ? 'همه' : 'All'}
        </button>
        {[...new Set(entries.map((entry) => entry.kind))].map((id) => (
          <button type="button" key={id} aria-pressed={id === kind} onClick={() => setKind(id)}>
            {reasons[id] ?? (fa ? 'بازدیدها' : 'Recent views')}
          </button>
        ))}
        {kind!==saved && <button type="button" disabled={saving} onClick={()=>void remember()}>
          {fa?'ذخیرهٔ فیلتر برای همهٔ دستگاه‌ها':'Save filter on all devices'}
        </button>}
        {!!hidden.length && (
          <button type="button" onClick={() => setHidden([])}>
            {fa ? 'بازگردانی پنهان‌شده‌ها' : 'Restore hidden'}
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      <ul className="ulib-items">
        {visible.map((entry) => (
          <li key={entry.key}>
            {entry.node}
            <button
              type="button"
              aria-label={(fa ? 'پنهان کردن تا بارگذاری بعدی ' : 'Hide until reload ') + entry.title}
              onClick={() => setHidden((previous) => [...previous, entry.key])}
            >
              {fa ? 'فعلاً پنهان کن' : 'Hide for now'}
            </button>
          </li>
        ))}
      </ul>
      {!visible.length && (
        <p role="status">{fa ? 'در این گروه پیشنهاد دیگری ندارید.' : 'No more suggestions in this group.'}</p>
      )}
    </div>
  )
}
