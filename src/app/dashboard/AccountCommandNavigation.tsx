'use client'

import { useId, useImperativeHandle, useRef, useState, type Ref } from 'react'
import Link from '@/components/AppLink'
import Icon from '@/components/site/Icon'
import type { ShellGroup } from '@/components/shell/ShellNav'

export type AccountSearchHandle = { show: () => void }

type Props = {
  groups: ShellGroup[]
  current?: string
  ltr: boolean
  menuOpen: boolean
  ref?: Ref<AccountSearchHandle>
}

const pinned = [
  ['/dashboard', 'خانه', 'Home', 'grid'],
  ['/dashboard/orders', 'سفارش', 'Orders', 'bag'],
  ['/dashboard/purchases', 'دیجیتال', 'Digital', 'key'],
  ['/dashboard/wallet', 'کیف پول', 'Wallet', 'wallet'],
  ['/dashboard/tickets', 'تیکت', 'Tickets', 'lifebuoy'],
] as const

export default function AccountCommandNavigation({ groups, current, ltr, menuOpen, ref }: Props) {
  const [query, setQuery] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const title = useId()
  const L = (fa: string, en: string) => ltr ? en : fa
  const links = groups.flatMap(group => group.items.map(item => ({ ...item, category: group.flat ? '' : group.title })))
  const shortcuts = pinned.flatMap(([href, fa, en, icon]) => {
    const item = links.find(link => link.href === href)
    return item ? [{ ...item, icon, dockLabel: L(fa, en) }] : []
  })
  const search = normalize(query)
  const results = (search ? links.filter(item => normalize(`${item.label} ${item.category}`).includes(search)) : shortcuts).slice(0, 10)
  function show() {
    if (!dialog.current || dialog.current.open) return
    setQuery('')
    dialog.current.showModal()
    searchField.current?.focus()
  }
  useImperativeHandle(ref, () => ({ show }))

  return <div className="acmd-navigation">
    <button className="acmd-find" type="button" aria-haspopup="dialog" onClick={show}><Icon name="search" size={18} /><span>{L('جست‌وجو در حساب', 'Find an account page')}</span></button>
    {!menuOpen && <nav className="acmd-dock" aria-label={L('میان‌برهای پیشخوان', 'Dashboard shortcuts')}>
      {shortcuts.map(item => <Link key={item.href} href={item.href} aria-current={current === item.href ? 'page' : undefined}>
        <Icon name={item.icon} size={19} /><span>{item.dockLabel}</span>
      </Link>)}
    </nav>}
    <dialog ref={dialog} className="acmd-dialog" aria-labelledby={title} onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
      event.preventDefault()
      event.stopPropagation()
      dialog.current?.close()
    }}>
      <header><h2 id={title}>{L('جست‌وجو در حساب', 'Find an account page')}</h2><form method="dialog"><button type="submit" className="icon-btn" aria-label={L('بستن جست‌وجو', 'Close search')}><Icon name="close" size={18} /></button></form></header>
      <input ref={searchField} type="search" className="input" maxLength={100} value={query} onChange={event => setQuery(event.target.value)} aria-label={L('نام صفحه', 'Page name')} placeholder={L('مثلاً کیف پول یا سفارش‌ها', 'For example, wallet or orders')} />
      {results.length ? <ul>{results.map(item => <li key={item.href}><Link href={item.href} onClick={() => dialog.current?.close()}>
        <span className="acmd-result-icon"><Icon name={item.icon || 'grid'} size={19} /></span>
        <span>{item.label}{item.category && <small>{item.category}</small>}</span><Icon name="arrow" size={17} />
      </Link></li>)}</ul> : <p role="status">{L('صفحه‌ای پیدا نشد.', 'No matching pages.')}</p>}
    </dialog>
  </div>
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c]+/g, ' ')
}
