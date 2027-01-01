'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { kitAppearance } from '@/modules/site/domain/builder-kit-transfer'
import { GRID_BREAKPOINT_DEFAULTS, viewportLimits } from '@/modules/site/domain/grid-breakpoints'
import { BreakpointEditor } from './GridBreakpointFields'
import KitTransfer from './KitTransfer'
import KitIntervals from './KitIntervals'
import { FONT_NAMES, SCALE_NAMES, RADIUS_NAMES, BUTTON_NAMES } from './kit-appearance-labels'
import { DEFAULT_KIT, KIT_BUTTONS, KIT_COLOR_IDS, KIT_FONTS, KIT_RADII, KIT_SCALES, KIT_WEIGHTS, kitCss, validateKit, type BuilderKit } from '@/modules/site/domain/builder-kit'

type L = (en: string, fa: string) => string

type EditorKit = BuilderKit & { canManage?: boolean; unavailable?: boolean }
let kitCache: Promise<EditorKit> | null = null

function readReturnedKit(payload: unknown): BuilderKit | undefined {
  if (!payload || typeof payload !== 'object' || !('kit' in payload)) return
  const { kit } = payload
  if (!kit || typeof kit !== 'object' || !('colors' in kit) || !Array.isArray(kit.colors)) return
  return validateKit(kit)
}

function notifyKit() {
  window.dispatchEvent(new Event('mc-builder-kit'))
}

export function acceptKit(kit: BuilderKit) {
  kitCache = Promise.resolve({ ...validateKit(kit), canManage: true })
  notifyKit()
}
export function loadKit(fresh = false) {
  if (!fresh && kitCache) return kitCache
  const unavailable: EditorKit = { ...DEFAULT_KIT, unavailable: true }
  const request: Promise<EditorKit> = fetch('/api/admin/builder/kit', { cache: 'no-store' })
    .then(async response => {
      if (!response.ok) return unavailable
      const payload = await response.json()
      const kit = readReturnedKit(payload)
      return kit ? { ...kit, canManage: payload.canManage === true } : unavailable
    })
    .catch(() => unavailable)
    // A previous read cannot replace a newer read or accepted save.
    .then(value => kitCache === request ? value : kitCache ?? value)
  kitCache = request
  return request
}
export function useKit() {
  const [kit, setKit] = useState<EditorKit | null>(null)
  useEffect(() => {
    let live = true
    let revision = 0
    const refresh = () => {
      const current = ++revision
      void loadKit().then(value => { if (live && current === revision) setKit(value) })
    }
    window.addEventListener('mc-builder-kit', refresh)
    refresh()
    return () => { live = false; window.removeEventListener('mc-builder-kit', refresh) }
  }, [])
  return kit
}


/**
 * The global kit: brand colours, type and shapes for every built page. Changing it changes every page made with the
 * builder, so saving takes the site settings permission (the server says so if it is missing). The sample below is
 * drawn with the same CSS the pages get.
 */
type PanelProps = { open: boolean; L: L; onClose: () => void; onSaved: (message: string) => void }

export default function KitPanel({ open, ...props }: PanelProps) {
  return open ? <KitPanelSession {...props} /> : null
}

function KitPanelSession({ L, onClose, onSaved }: Omit<PanelProps, 'open'>) {
  const [kit, setKit] = useState<BuilderKit>(DEFAULT_KIT)
  const [resetRevision, setResetRevision] = useState(0)
  const [loaded, setLoaded] = useState<EditorKit | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [conflict, setConflict] = useState(false)
  const live = useRef(false)
  const saving = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const panel = dialog.current
    panel?.showModal()
    return () => panel?.close()
  }, [])
  useEffect(() => {
    live.current = true
    let current = true
    void loadKit(true).then(value => {
      if (!current) return
      setLoaded(value)
      if (!value.unavailable) setKit(value)
      notifyKit()
    })
    return () => { current = false; live.current = false }
  }, [attempt])
  const css = useMemo(() => kitCss(kit).split(':is(.br-doc, .br-page)').join('html[data-design] .admin-shell .bld-kit-sample'), [kit])
  const ready = !!loaded && !loaded.unavailable
  const canManage = ready && loaded.canManage === true
  const locked = !canManage || busy
  const retry = () => {
    setConflict(false)
    setError('')
    setLoaded(null)
    setAttempt(current => current + 1)
  }
  const color = (id: string) => kit.colors.find((entry) => entry.id === id)
  const setColor = (id: typeof KIT_COLOR_IDS[number], change: { name?: string; hex?: string }) => {
    const rest = kit.colors.filter((entry) => entry.id !== id)
    const current = color(id) || { id, name: '', hex: '' }
    setKit(validateKit({ ...kit, colors: [...rest, { ...current, ...change }].sort((a, b) => a.id.localeCompare(b.id)) }))
  }
  const choice = <K extends 'headingFont' | 'bodyFont' | 'scale' | 'radius' | 'buttons'>(key: K, label: string, list: readonly string[], names: Record<string, [string, string]>) => <label className="bld-field"><span>{label}</span>
    <select className="select" disabled={locked} value={kit[key] as string} onChange={(event) => setKit(validateKit({ ...kit, [key]: event.target.value }))}>{list.map((entry) => <option key={entry} value={entry}>{L(names[entry][0], names[entry][1])}</option>)}</select>
  </label>
  async function save() {
    if (!canManage || !loaded || conflict || saving.current) return
    saving.current = true
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/admin/builder/kit', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kit: kitAppearance(kit), expectedAppearance: JSON.stringify(kitAppearance(loaded)) }) })
      if (response.status === 409) {
        if (live.current) setConflict(true)
        return
      }
      if (response.status === 403) {
        if (live.current) setLoaded(current => current && { ...current, canManage: false })
        return
      }
      if (!response.ok) throw new Error('Kit save failed')
      const result = readReturnedKit(await response.json().catch(() => null))
      if (!result) {
        const current = await loadKit(true)
        notifyKit()
        if (live.current) {
          setLoaded(current)
          if (!current.unavailable) setKit(current)
          setError(L('Could not confirm the save. Review the current kit before editing again.', 'ذخیره تأیید نشد. قبل از ویرایش دوباره، کیت فعلی را بررسی کنید.'))
        }
        return
      }
      acceptKit(result)
      if (live.current) {
        onSaved(L('Global kit saved. All pages built with the editor use it.', 'کیت سراسری ذخیره شد. همهٔ صفحه‌های ساخته‌شده از آن استفاده می‌کنند.'))
        onClose()
      }
    } catch {
      if (live.current) setError(L('Could not save.', 'ذخیره انجام نشد.'))
    } finally {
      saving.current = false
      if (live.current) setBusy(false)
    }
  }
  return <dialog ref={dialog} className="bld-modal bld-kit-dialog" aria-label={L('Global kit', 'کیت سراسری')}
    data-kit-state={!loaded ? 'loading' : loaded.unavailable ? 'unavailable' : canManage ? 'editable' : 'read-only'}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="bld-modal-box bld-kit">
      <header className="bld-kit-head"><div><h2>{L('Global kit', 'کیت سراسری')}</h2><p className="muted text-sm">{L('Brand colours, type and shapes shared by every page made with the builder.', 'رنگ‌های برند، تایپوگرافی و فرم‌هایی که همهٔ صفحه‌های ساخته‌شده با صفحه‌ساز از آن‌ها استفاده می‌کنند.')}</p></div><button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy} aria-label={L('Close', 'بستن')}>×</button></header>
      {!loaded && <p role="status">{L('Loading the global kit…', 'در حال بارگیری کیت سراسری…')}</p>}
      {loaded?.unavailable && <div>
        <p className="bld-kit-error" role="alert">{L('Could not load the current kit.', 'کیت فعلی بارگیری نشد.')}</p>
        <button type="button" className="btn btn-ghost" data-kit-retry onClick={retry}>{L('Retry', 'تلاش دوباره')}</button>
      </div>}
      {ready && !canManage && <p role="status">{L('Read only. Editing requires permission to manage site settings.', 'فقط خواندنی. ویرایش به مجوز مدیریت تنظیمات سایت نیاز دارد.')}</p>}
      {ready && <div className="bld-kit-body">
        <div className="bld-kit-form">
          {canManage && <KitTransfer kit={kit} busy={busy} onApply={setKit} L={L} />}
          <h3>{L('Colours', 'رنگ‌ها')}</h3>
          <p className="muted text-xs">{L('The first colour becomes the accent of every block. Pick any of them in a block\'s advanced style.', 'رنگ اول، رنگ اصلی همهٔ بلوک‌ها می‌شود. هر کدام را در استایل پیشرفتهٔ بلوک‌ها انتخاب کنید.')}</p>
          <div className="bld-kit-colors">
            {KIT_COLOR_IDS.map((id, index) => { const entry = color(id); return <div key={id} className="bld-kit-color">
              <input type="color" disabled={locked} aria-label={L(`Colour ${index + 1}`, `رنگ ${(index + 1).toLocaleString('fa-IR')}`)} value={entry?.hex || '#888888'} onChange={(event) => setColor(id, { hex: event.target.value })} />
              <input className="input" disabled={locked} placeholder={index === 0 ? L('Main', 'اصلی') : L(`Colour ${index + 1}`, `رنگ ${(index + 1).toLocaleString('fa-IR')}`)} value={entry?.name || ''} onChange={(event) => setColor(id, { name: event.target.value })} aria-label={L(`Name of colour ${index + 1}`, `نام رنگ ${(index + 1).toLocaleString('fa-IR')}`)} />
              {canManage && entry?.hex && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setColor(id, { hex: '' })} aria-label={L('Clear', 'حذف رنگ')}>×</button>}
            </div> })}
          </div>
          <h3>{L('Type', 'تایپوگرافی')}</h3>
          {choice('headingFont', L('Heading font', 'فونت تیترها'), KIT_FONTS, FONT_NAMES)}
          {choice('bodyFont', L('Text font', 'فونت متن'), KIT_FONTS, FONT_NAMES)}
          <label className="bld-field"><span>{L('Heading weight', 'ضخامت تیترها')}</span><select className="select" disabled={locked} value={kit.headingWeight} onChange={(event) => setKit(validateKit({ ...kit, headingWeight: Number(event.target.value) }))}>{KIT_WEIGHTS.map((weight) => <option key={weight} value={weight}>{weight || L('Like the site', 'مثل قالب سایت')}</option>)}</select></label>
          {choice('scale', L('Heading sizes', 'اندازهٔ تیترها'), KIT_SCALES, SCALE_NAMES)}
          <h3>{L('Shapes', 'فرم‌ها')}</h3>
          {choice('radius', L('Corners', 'گردی گوشه‌ها'), KIT_RADII, RADIUS_NAMES)}
          {choice('buttons', L('Main buttons', 'دکمه‌های اصلی'), KIT_BUTTONS, BUTTON_NAMES)}
          <KitIntervals key={JSON.stringify(kit.intervals)} value={kit.intervals} disabled={locked} L={L}
            onChange={intervals => setKit(validateKit({ ...kit, intervals }))} />
          <BreakpointEditor key={resetRevision} scope="kit" L={L} disabled={locked}
            current={{ ...GRID_BREAKPOINT_DEFAULTS, ...kit.styleBreakpoints }}
            change={limits => {
              if (!locked) setKit(current => validateKit({ ...current, styleBreakpoints: viewportLimits(limits) }))
            }} />
        </div>
        <div className="bld-kit-preview" aria-label={L('Sample', 'نمونه')}>
          <style>{css}</style>
          <div className="bld-kit-sample">
            <h1>{L('Main heading', 'تیتر اصلی صفحه')}</h1>
            <h3>{L('A smaller heading', 'یک تیتر کوچک‌تر')}</h3>
            <p>{L('Body text in the chosen font, as visitors will read it.', 'متن صفحه با فونت انتخابی، همان‌طور که بازدیدکننده می‌خواند.')}</p>
            <div className="bld-kit-buttons"><span className="btn btn-primary">{L('Main button', 'دکمهٔ اصلی')}</span><span className="btn btn-ghost">{L('Second button', 'دکمهٔ دوم')}</span></div>
            <div className="bld-kit-swatches">{kit.colors.filter((entry) => entry.hex).map((entry) => <span key={entry.id} style={{ background: entry.hex }} title={entry.name}>{entry.name}</span>)}</div>
            <div className="br-iconbox is-top"><span className="br-iconbox-copy"><strong>{L('A card', 'یک کارت')}</strong><span>{L('Corners follow the kit.', 'گوشه‌ها از کیت پیروی می‌کنند.')}</span></span></div>
          </div>
        </div>
      </div>}
      {error && <p className="bld-kit-error" role="alert">{error}</p>}
      {conflict && <div role="alert" className="bld-kit-error">
        <p>{L('The kit changed. Export your edits before reloading. Reloading discards this unsaved preview.',
          'کیت تغییر کرده است. برای نگه داشتن تغییراتتان ابتدا خروجی بگیرید. بارگیری نسخهٔ جدید، پیش‌نمایش ذخیره‌نشده را کنار می‌گذارد.')}</p>
        <button type="button" className="btn btn-ghost" data-kit-reload="" onClick={retry}>{L('Reload saved kit', 'بارگیری کیت ذخیره‌شده')}</button>
      </div>}
      {canManage && <footer className="bld-kit-foot"><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => {
        setKit(DEFAULT_KIT)
        setResetRevision(previous => previous + 1)
      }}>{L('Reset to defaults', 'بازگشت به پیش‌فرض')}</button><button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy || conflict}>{busy ? L('Saving…', 'در حال ذخیره…') : L('Save kit', 'ذخیرهٔ کیت')}</button></footer>}
    </div>
  </dialog>
}
