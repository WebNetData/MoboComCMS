'use client'

import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import s from './personal-shortcuts.module.css'

type Shortcut = { href: string; label: string; icon: string; hint?: string }
type Preference = { key: string; pins: string[]; temporary: boolean }

export default function PersonalShortcuts({ items }: { items: Shortcut[] }) {
  const { data } = useSession()
  const id = data?.user && 'id' in data.user ? data.user.id : null
  const key = (typeof id === 'string' && id || typeof id === 'number' && Number.isSafeInteger(id))
    ? 'mobocom.shortcuts.v1.' + id : ''
  const [preference, setPreference] = useState<Preference>()
  useEffect(() => {
    if (!key) return
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) || '[]')
      const pins = Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string').slice(0, 4) : []
      setPreference({ key, pins, temporary: false })
    } catch { setPreference({ key, pins: [], temporary: true }) }
  }, [key])
  const saved = preference?.key === key ? preference : undefined
  const pins = [...new Set(saved?.pins ?? [])].filter(path => items.some(item => item.href === path))
  // The menu owns all links. Browser storage only influences the order of available items.
  const positions = new Map(pins.map((path, index) => [path, index + 1]))
  const rank = (item: Shortcut) => positions.get(item.href) ?? 5
  const ordered = [...items].sort((a,b) => rank(a) - rank(b))
  function save(next: string[]) {
    let temporary = !key
    try { if (key) localStorage.setItem(key, JSON.stringify(next)) } catch { temporary = true }
    setPreference({ key, pins: next, temporary })
  }
  return <section className={s.panel} aria-label="میان‌برهای من">
    <details className={s.customize}>
      <summary>تنظیم دسترسی سریع <Icon name="arrow" size={16} /></summary>
      <p>تا چهار میان‌بر را به ترتیب دلخواه در ابتدای فهرست قرار دهید. این انتخاب در همین مرورگر ذخیره می‌شود.</p>
      <div className={s.options}>
        {items.map(item => {
          const pinned = positions.has(item.href)
          return <button type="button" key={item.href} aria-pressed={pinned} disabled={!pinned && pins.length >= 4}
            onClick={() => save(pinned ? pins.filter(path => path !== item.href) : [...pins, item.href])}>
            {pinned && <b>{positions.get(item.href)?.toLocaleString('fa-IR')}</b>}{item.label}
          </button>
        })}
        <button type="button" disabled={!pins.length} onClick={() => save([])}>بازنشانی</button>
      </div>
      {saved?.temporary && <p role="status">ذخیره در این مرورگر ممکن نیست. تغییرات تا بستن صفحه باقی می‌مانند.</p>}
    </details>
    <nav className={s.grid} aria-label="دسترسی سریع">
      {ordered.map(item => <Link key={item.href} href={item.href} data-pinned={positions.has(item.href)}>
        <span className={s.icon}><Icon name={item.icon} size={20} /></span>
        <span>{item.label}{item.hint && <small>{item.hint}</small>}</span>
        <Icon name="arrow" size={15} />
      </Link>)}
    </nav>
  </section>
}
