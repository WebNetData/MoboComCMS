'use client'

import { useState, type ReactNode } from 'react'
import s from '@/components/Growth.module.css'

type Entry = { key: string; kind: string; title: string; node: ReactNode }
export default function PersonalShelf({ entries, fa }: { entries: Entry[]; fa: boolean }) {
  const [kind, setKind] = useState('')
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
        {!!hidden.length && (
          <button type="button" onClick={() => setHidden([])}>
            {fa ? 'بازگردانی پنهان‌شده‌ها' : 'Restore hidden'}
          </button>
        )}
      </div>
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
