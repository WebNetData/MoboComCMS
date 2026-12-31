'use client'

import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import type { BuilderDoc } from '@/modules/site/domain/builder'
import { canvasTextField, changedCanvasProps, hasCanvasText, type CanvasField } from '@/modules/site/domain/builder-canvas-text'
import { getWidget, locateWidget, patchWidget, type Sel, type WidgetRef } from './state'
import './canvas-text.css'

type L = (en: string, fa: string) => string
export type CanvasTextHandle = { open: (id: string, field?: string) => void }
type Target = {
  ref: WidgetRef; root: HTMLElement; anchor: HTMLElement; fields: CanvasField[]; key: string
}
type Props = {
  ref: Ref<CanvasTextHandle>
  doc: BuilderDoc
  selection: Sel | null
  blocked: boolean
  rootFor: (id: string) => HTMLElement | undefined
  onChange: (doc: BuilderDoc, sel: Sel) => void
  notice: (text: string) => void
  L: L
}

function name(field: CanvasField, L: L) {
  switch (field.field) {
    case 'title': return L('Title', 'عنوان')
    case 'eyebrow': return L('Overline', 'روتیتر')
    case 'label': return L('Button label', 'متن دکمه')
    case 'secondaryLabel': return L('Second button label', 'متن دکمهٔ دوم')
    default: return L('Text', 'متن')
  }
}

function findTarget(doc: BuilderDoc, id: string, root: HTMLElement, key?: string): Target | undefined {
  const ref = locateWidget(doc, id)
  const widget = ref && getWidget(doc, ref)
  if (!ref || !widget) return
  const fields: CanvasField[] = []
  let anchor: HTMLElement | undefined
  for (const el of root.querySelectorAll<HTMLElement>('[data-bld-copy]')) {
    if (el.closest('[data-bid]') !== root || !el.getClientRects().length) continue
    const item = canvasTextField(widget, el.dataset.bldCopy ?? '')
    if (!item || el.textContent !== (item.value || item.fallback) || fields.some(f => f.key === item.key)) continue
    fields.push(item)
    if (!anchor && (key === undefined || key === item.key)) anchor = el
  }
  if (anchor) return { ref, root, anchor, fields, key: key ?? fields[0].key }
}

// The inner document is rendered at the preview device width and scaled to
// fit the stage. Keep the native dialog in the unscaled editor viewport.
function place(dialog: HTMLDialogElement, anchor: HTMLElement) {
  const frame = anchor.ownerDocument.defaultView?.frameElement
  if (!frame || !frame.clientWidth || !frame.clientHeight || !anchor.isConnected) return
  const outer = frame.getBoundingClientRect()
  const rect = anchor.getBoundingClientRect()
  const sx = outer.width / frame.clientWidth
  const sy = outer.height / frame.clientHeight
  const x = outer.left + (rect.left + rect.width / 2) * sx
  const y = outer.top + rect.bottom * sy + 8
  const above = outer.top + rect.top * sy - dialog.offsetHeight - 8
  const top = y + dialog.offsetHeight > window.innerHeight - 12 && above >= 12 ? above : y
  dialog.style.left = Math.max(12, Math.min(x - dialog.offsetWidth / 2, window.innerWidth - dialog.offsetWidth - 12)) + 'px'
  dialog.style.top = Math.max(12, Math.min(top, window.innerHeight - dialog.offsetHeight - 12)) + 'px'
}

function CopyDialog({ target, commit, cancel, L }: {
  target: Target; commit: (changes: Record<string, string>) => boolean; cancel: () => void; L: L
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [chosen, setKey] = useState<string>()
  const key = chosen ?? target.key
  const [changes, setChanges] = useState<Record<string, string>>({})
  const [stale, setStale] = useState(false)
  const field = target.fields.find(item => item.key === key)!
  const value = changes[key] ?? field.value
  const dirty = target.fields.some(item => changes[item.key] !== undefined && changes[item.key].trim() !== item.value)

  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    input.current?.select()
    const reposition = () => place(el, target.anchor)
    reposition()
    const observer = new ResizeObserver(reposition)
    observer.observe(el)
    window.addEventListener('resize', reposition)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', reposition)
      el.close()
    }
  }, [target])

  function apply() {
    if (dirty && !stale && !commit(changes)) setStale(true)
  }

  return <dialog ref={dialog} data-canvas-dialog="" className="bld-canvas-text" aria-labelledby={id}
    onCancel={e => { e.preventDefault(); cancel() }}
    onKeyDown={e => {
      if (e.nativeEvent.isComposing || !(e.ctrlKey || e.metaKey)) return
      if (e.key === 'Enter' || e.key.toLowerCase() === 's') { e.preventDefault(); apply() }
    }}>
    <h2 id={id}>{L('Edit text on canvas', 'ویرایش متن روی بوم')}</h2>
    {target.fields.length > 1 && <label>
      {L('Field', 'فیلد')}
      <select className="select" data-canvas-field="" value={key} onChange={e => setKey(e.currentTarget.value)}>
        {target.fields.map(item => <option key={item.key} value={item.key}>{name(item, L)}</option>)}
      </select>
    </label>}
    <label>{name(field, L)}
      <textarea ref={input} data-canvas-input={key} className="input" dir="auto" rows={3} value={value} maxLength={field.limit}
        aria-describedby={id + '-hint'} placeholder={field.fallback} onChange={e => setChanges({ ...changes, [key]: e.currentTarget.value })} />
    </label>
    <p className="bld-canvas-meta" id={id + '-hint'}>
      <bdi>{value.length} / {field.limit}</bdi> · {L('Ctrl + Enter to apply', 'اعمال با Ctrl + Enter')}
      {!value.trim() && field.fallback && <span> · {L('The other language supplies the placeholder.', 'متن راهنما از زبان دیگر است.')}</span>}
    </p>
    {stale && <p role="alert">{L('The preview changed. Reopen this field before applying.', 'پیش‌نمایش تغییر کرده است. فیلد را دوباره باز کنید.')}</p>}
    <div className="bld-canvas-actions">
      <button type="button" className="btn btn-primary" disabled={!dirty || stale} data-canvas-apply="" onClick={apply}>{L('Apply', 'اعمال')}</button>
      <button type="button" className="btn btn-ghost" onClick={cancel}>{L('Cancel', 'انصراف')}</button>
    </div>
  </dialog>
}

export default function CanvasText({ ref, doc, selection, blocked, rootFor, onChange, notice, L }: Props) {
  const [target, setTarget] = useState<Target>()
  const selected = selection?.kind === 'widget' ? selection : null
  function open(id: string, key?: string) {
    if (blocked || target || document.querySelector('dialog[open]')) return
    const root = rootFor(id)
    const next = root && findTarget(doc, id, root, key)
    if (next) setTarget(next)
    else notice(L('Wait for the preview to sync or edit the block in settings.', 'منتظر همگام‌سازی پیش‌نمایش بمانید یا بلوک را از تنظیمات ویرایش کنید.'))
  }
  useImperativeHandle(ref, () => ({ open }))

  function commit(changes: Record<string, string>) {
    if (!target || blocked || rootFor(target.ref.widgetId) !== target.root) return false
    const widget = getWidget(doc, target.ref)
    const props = widget && changedCanvasProps(widget, target.fields, changes)
    if (!props) return false
    onChange(patchWidget(doc, target.ref, { props }), { kind: 'widget', ...target.ref })
    setTarget(undefined)
    return true
  }

  return <>
    {!blocked && selected && hasCanvasText(getWidget(doc, selected)) &&
      <button type="button" className="btn btn-ghost btn-sm" data-canvas-edit="" aria-haspopup="dialog"
        onClick={() => open(selected.widgetId)}>{L('Edit text', 'ویرایش متن')}</button>}
    {target && <CopyDialog target={target} L={L} commit={commit} cancel={() => setTarget(undefined)} />}
  </>
}
