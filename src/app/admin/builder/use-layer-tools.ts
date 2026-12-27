'use client'

import { useCallback, useRef, useState, type RefObject } from 'react'
import type { BuilderDoc, VisibilityRule } from '@/modules/site/domain/builder'
import { validateAdvancedStyle, type AdvancedStyle } from '@/modules/site/domain/builder-style'
import type { Sel } from './state'
import { MAX_STYLE_FAVORITES, type StyleFavorite } from './LayerTools'
import { duplicateLayer, pasteLayerStyle, readStyleClipboard, selectedLayer, setLayerVisibility, STYLE_CLIPBOARD_KEY, type LayerCommand } from './productivity'

type Options = {
  docRef: RefObject<BuilderDoc | null>
  selRef: RefObject<Sel | null>
  onChange: (doc: BuilderDoc, sel: Sel, history: true) => void
  notice: (message: string) => void
  L: (en: string, fa: string) => string
}

export function useLayerTools({ docRef, selRef, onChange, notice, L }: Options) {
  const clipboard = useRef<AdvancedStyle | undefined>(undefined)
  const [favorites, setFavorites] = useState<StyleFavorite[]>([])
  const target = useCallback(() => {
    const doc = docRef.current, sel = selRef.current, layer = selectedLayer(doc, sel)
    return doc && sel && layer ? { doc, sel, layer } : null
  }, [docRef, selRef])

  const applyStyle = useCallback((value: AdvancedStyle) => {
    const current = target()
    if (!current) return
    const next = pasteLayerStyle(current.doc, current.sel, value)
    if (next === current.doc) {
      notice(L('This layer already has that advanced style.', 'این استایل روی لایه اعمال شده است.'))
      return
    }
    onChange(next, current.sel, true)
    notice(L('Advanced style applied. Undo restores the previous style.', 'استایل پیشرفته اعمال شد. با بازگردانی می‌توانید استایل قبلی را برگردانید.'))
  }, [target, onChange, notice, L])

  const run = useCallback((command: LayerCommand) => {
    const current = target()
    if (!current) return false
    if (command === 'copy') {
      const value = validateAdvancedStyle(current.layer.advanced)
      if (!value) notice(L('This layer has no advanced style to copy.', 'این لایه استایل پیشرفته‌ای برای کپی ندارد.'))
      else {
        clipboard.current = value
        // Share the inspector clipboard across tabs; a blocked browser still works in this editor.
        try { window.localStorage.setItem(STYLE_CLIPBOARD_KEY, JSON.stringify(value)) } catch {}
        notice(L('Advanced style copied.', 'استایل پیشرفته کپی شد.'))
      }
    } else if (command === 'paste') {
      let value = clipboard.current
      try { value = readStyleClipboard(window.localStorage.getItem(STYLE_CLIPBOARD_KEY)) || value } catch {}
      if (value) applyStyle(value)
      else notice(L('Copy an advanced style first.', 'ابتدا یک استایل پیشرفته کپی کنید.'))
    } else {
      const copied = duplicateLayer(current.doc, current.sel)
      if (copied) onChange(copied.doc, copied.sel, true)
      else notice(L('The copy exceeds this page’s layer limits.', 'تکثیر از تعداد مجاز لایه‌ها بیشتر می‌شود.'))
    }
    return true
  }, [target, applyStyle, onChange, notice, L])

  const onVisibility = (value: VisibilityRule) => {
    const current = target()
    if (!current) return
    const next = setLayerVisibility(current.doc, current.sel, value)
    if (next !== current.doc) onChange(next, current.sel, true)
  }
  const saveFavorite = (name: string) => {
    const value = validateAdvancedStyle(target()?.layer.advanced)
    const clean = name.trim().slice(0, 50)
    if (!value || !clean || favorites.length >= MAX_STYLE_FAVORITES) return false
    if (favorites.some(item => item.name === clean)) {
      notice(L('A favorite already uses this name.', 'این نام برای استایل دیگری استفاده شده است.'))
      return false
    }
    setFavorites([...favorites, { name: clean, value }])
    notice(L('Style saved for this editor session.', 'استایل برای این نشست ویرایش ذخیره شد.'))
    return true
  }
  const removeFavorite = (name: string) => setFavorites(previous => previous.filter(item => item.name !== name))

  return { run, onVisibility, favorites, saveFavorite, applyFavorite: applyStyle, removeFavorite }
}
