'use client'

import { useState } from 'react'
import type { AdvancedStyle } from '@/modules/site/domain/builder-style'
import type { VisibilityRule } from '@/modules/site/domain/builder'
import type { LayerCommand } from './productivity'
import './layer-tools.css'

type L = (en: string, fa: string) => string
export type StyleFavorite = { name: string; value: AdvancedStyle }

export const MAX_STYLE_FAVORITES = 5

export default function LayerTools({
  L, layer, canCopy, canDuplicate, visibility, run, onVisibility, favorites, saveFavorite, applyFavorite, removeFavorite,
}: {
  L: L
  layer: string
  canCopy: boolean
  canDuplicate: boolean
  visibility?: VisibilityRule
  run: (command: LayerCommand) => void
  onVisibility: (visibility: VisibilityRule) => void
  favorites: StyleFavorite[]
  saveFavorite: (name: string) => boolean
  applyFavorite: (value: AdvancedStyle) => void
  removeFavorite: (name: string) => void
}) {
  const [name, setName] = useState('')
  const full = favorites.length >= MAX_STYLE_FAVORITES
  return <section className="bld-layer-tools" aria-label={L('Selected layer', 'لایهٔ انتخاب‌شده')}>
    <h3>{L('Selected layer', 'لایهٔ انتخاب‌شده')} <small>{layer}</small></h3>
    <div className="bld-layer-actions">
      <button type="button" className="btn btn-ghost btn-sm" aria-keyshortcuts="Alt+Shift+C"
        title="Alt+Shift+C" disabled={!canCopy} onClick={() => run('copy')}>
        {L('Copy advanced style', 'کپی استایل پیشرفته')}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" aria-keyshortcuts="Alt+Shift+V"
        title="Alt+Shift+V" onClick={() => run('paste')}>
        {L('Paste advanced style', 'چسباندن استایل پیشرفته')}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" aria-keyshortcuts="Alt+Shift+D"
        title="Alt+Shift+D" disabled={!canDuplicate} onClick={() => run('duplicate')}>
        {L('Duplicate layer', 'تکثیر لایه')}
      </button>
    </div>
    {visibility !== undefined && <label className="bld-layer-visibility">
      <span>{L('Visibility', 'نمایش')}</span>
      <select className="select" value={visibility} onChange={(event) => onVisibility(event.currentTarget.value as VisibilityRule)}>
        <option value="none">{L('All devices', 'همهٔ دستگاه‌ها')}</option>
        <option value="mobile">{L('Hide on mobile', 'مخفی در موبایل')}</option>
        <option value="desktop">{L('Hide on desktop', 'مخفی در دسکتاپ')}</option>
      </select>
    </label>}
    <details className="bld-layer-favorites">
      <summary>{L('Session style favorites', 'استایل‌های منتخب این نشست')}</summary>
      {favorites.length > 0 && <ul>
        {favorites.map(item => <li key={item.name}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => applyFavorite(item.value)}>
            <bdi>{item.name}</bdi>
          </button>
          <button type="button" className="btn btn-ghost btn-sm" aria-label={L(`Remove ${item.name}`, `حذف ${item.name}`)} onClick={() => removeFavorite(item.name)}>
            {L('Remove', 'حذف')}
          </button>
        </li>)}
      </ul>}
      <form className="bld-layer-favorite" onSubmit={(event) => {
        event.preventDefault()
        if (canCopy && !full && saveFavorite(name)) setName('')
      }}>
        <label><span>{L('Style name', 'نام استایل')}</span><input className="input" value={name} onChange={(e) => setName(e.currentTarget.value)} maxLength={50} /></label>
        <button type="submit" className="btn btn-ghost btn-sm" disabled={!canCopy || !name.trim() || full}>
          {L('Keep current style', 'نگه‌داشتن استایل فعلی')}
        </button>
      </form>
      {full && <small>{L('Remove a favorite to add another.', 'برای افزودن، یکی از استایل‌های منتخب را حذف کنید.')}</small>}
    </details>
  </section>
}
