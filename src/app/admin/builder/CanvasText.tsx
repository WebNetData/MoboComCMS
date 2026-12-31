'use client'

import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { BUILDER_DOC_LIMIT, type BuilderDoc, type BuilderWidget } from '@/modules/site/domain/builder'
import { canvasTextField, canvasEdit, canvasLink, validCanvasLink, hasCanvasText, type CanvasField } from '@/modules/site/domain/builder-canvas-text'
import { readCanvasItems } from '@/modules/site/domain/builder-canvas-items'
import { getWidget, locateWidget, patchWidget, type Sel, type WidgetRef } from './state'
import './canvas-text.css'

type L = (en: string, fa: string) => string
export type CanvasTextHandle = { open: (id: string, field?: string) => void }
type Target = {
  ref: WidgetRef; root: HTMLElement; anchor: HTMLElement; fields: CanvasField[]; key: string
  widget: BuilderWidget; links: Map<string, NonNullable<ReturnType<typeof canvasLink>>>
  sections: BuilderDoc['sections']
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
    case 'q': return L('Question', 'پرسش')
    case 'a': return L('Answer', 'پاسخ')
    case 'name': return L('Name', 'نام')
    case 'role': return L('Role', 'سمت')
    case 'date': return L('Date', 'تاریخ')
    case 'quote': return L('Quote', 'نقل‌قول')
    case 'label': return field.row ? L('Label', 'برچسب') : L('Button label', 'متن دکمه')
    case 'label2': case 'secondaryLabel': return L('Second button label', 'متن دکمهٔ دوم')
    default: return L('Text', 'متن')
  }
}

function findTarget(doc: BuilderDoc, id: string, root: HTMLElement, key?: string): Target | undefined {
  const ref = locateWidget(doc, id)
  const widget = ref && getWidget(doc, ref)
  if (!ref || !widget) return
  const items = readCanvasItems(widget)
  const fields: CanvasField[] = []
  const links: Target['links'] = new Map()
  let anchor: HTMLElement | undefined
  for (const el of root.querySelectorAll<HTMLElement>('[data-bld-copy]')) {
    if (el.closest('[data-bid]') !== root || el.closest('[inert],[aria-hidden="true"]')) continue
    const closedAnswer = widget.type === 'faq' && el.matches('.br-faq > details:not([open]) > p')
      && el.parentElement?.querySelector('summary')?.getClientRects().length
    if (!closedAnswer && !el.getClientRects().length) continue
    const marker = el.dataset.bldCopy ?? ''
    const item = items?.byKey.get(marker) ?? canvasTextField(widget, marker)
    if (!item || fields.some(f => f.key === item.key)) continue
    const source = item.value || item.fallback
    if (el.textContent !== (widget.type === 'filter-gallery' ? source.trim() : source)) continue
    const link = el.matches('a[href]') && canvasLink(widget, item)
    if (link) links.set(item.key, link)
    fields.push(item)
    if (!closedAnswer && !anchor && (key === undefined || key === item.key)) anchor = el
  }
  if (anchor) return { ref, root, anchor, fields, key: key ?? fields[0].key, widget, links, sections: doc.sections }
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

function FieldPicker({ fields, field, dirty, setKey, L }: {
  fields: CanvasField[]; field: CanvasField; dirty: Set<CanvasField>; setKey: (key: string) => void; L: L
}) {
  const row = field.row?.index ?? -1
  const groups = new Map<number, CanvasField[]>()
  for (const item of fields) {
    const index = item.row?.index ?? -1
    if (!groups.has(index)) groups.set(index, [])
    groups.get(index)!.push(item)
  }
  const visible = groups.get(row)!
  function chooseRow(index: number) {
    const group = groups.get(index)!
    setKey((group.find(item => item.field === field.field) ?? group[0]).key)
  }

  return <>
    {(row !== -1 || groups.size > 1) && <label>
      {L('Row', 'ردیف')}
      <select className="select" data-canvas-row="" value={row} onChange={e => chooseRow(Number(e.currentTarget.value))}>
        {Array.from(groups, ([index, group]) => {
          const title = group[0].value || group[0].fallback || L('Untitled', 'بدون عنوان')
          const label = index === -1 ? L('Block heading', 'عنوان بلوک')
            : (index + 1).toLocaleString(L('en-US', 'fa-IR')) + ' · ' + (title.length > 32 ? title.slice(0, 32) + '…' : title)
          return <option key={index} value={index}>{label}{group.some(item => dirty.has(item)) ? ' *' : ''}</option>
        })}
      </select>
    </label>}
    {visible.length > 1 && <label>
      {L('Field', 'فیلد')}
      <select className="select" data-canvas-field="" value={field.key} onChange={e => setKey(e.currentTarget.value)}>
        {visible.map(item => <option key={item.key} value={item.key}>{name(item, L)}{dirty.has(item) ? ' *' : ''}</option>)}
      </select>
    </label>}
  </>
}

type Problem = 'length' | 'stale' | 'link' | undefined

export function Destination({ sections, value, limit, change, L, problem }: {
  sections: Target['sections']; value: string; limit: number; change: (value: string) => void; L: L
  problem?: string
}) {
  const hint = useId()
  const counts = new Map<string, number>()
  for (const { anchor } of sections) if (anchor) counts.set(anchor, (counts.get(anchor) ?? 0) + 1)
  const anchors = sections.filter(section => counts.get(section.anchor) === 1)
  const invalid = !!problem || !validCanvasLink(value, limit)
  return <div className="bld-canvas-link">
    <label>{L('Link destination', 'مقصد پیوند')}
      <input className="input" data-canvas-link="" dir="ltr" inputMode="url" autoComplete="off" spellCheck={false}
        aria-invalid={invalid} aria-describedby={hint} value={value} maxLength={limit}
        placeholder="/blog" onChange={event => change(event.currentTarget.value)} />
    </label>
    <p id={hint} className="bld-canvas-meta">{problem || (invalid
      ? L('Use /path, #section or a full HTTP or HTTPS address.', 'مسیر را با / یا # شروع کنید یا نشانی کامل HTTP یا HTTPS بنویسید.')
      : L('Both languages use this link.', 'این پیوند در هر دو زبان مشترک است.'))}</p>
    {!!anchors.length && <select className="select" data-canvas-anchor="" aria-label={L('Choose a section on this page', 'انتخاب بخش همین صفحه')}
      value={anchors.some(s => '#' + s.anchor === value) ? value : ''}
      onChange={event => { if (event.currentTarget.value) change(event.currentTarget.value) }}>
      <option value="" disabled>{L('Choose a section on this page', 'انتخاب بخش همین صفحه')}</option>
      {anchors.map(s => <option key={s.id} value={'#' + s.anchor}>{s.layerName ? s.layerName + ' · ' : ''}#{s.anchor}</option>)}
    </select>}
  </div>
}

type Draft = Record<string, string>

function CopyDialog({ target, commit, cancel, L }: {
  target: Target; commit: (changes: Draft, links: Draft) => Problem; cancel: () => void; L: L
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [chosen, setKey] = useState<string>()
  const key = chosen ?? target.key
  const [changes, setChanges] = useState<Draft>({})
  const [links, setLinks] = useState<Draft>({})
  const [problem, setProblem] = useState<Problem>()
  const field = target.fields.find(item => item.key === key)!
  const value = changes[key] ?? field.value
  const link = target.links.get(key)
  const dirty = new Set(target.fields.filter(item =>
    (changes[item.key] !== undefined && changes[item.key].trim() !== item.value)
    || (links[item.key] !== undefined && links[item.key].trim() !== target.links.get(item.key)?.value)))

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
    if (!dirty.size || problem) return
    const invalid = Object.keys(links).find(k => !validCanvasLink(links[k], target.links.get(k)!.limit))
    if (invalid) {
      setKey(invalid)
      setProblem('link')
      return
    }
    setProblem(commit(changes, links))
  }

  return <dialog ref={dialog} data-canvas-dialog="" className="bld-canvas-text" aria-labelledby={id}
    onCancel={e => { e.preventDefault(); cancel() }}
    onKeyDown={e => {
      if (e.nativeEvent.isComposing || !(e.ctrlKey || e.metaKey)) return
      if (e.key === 'Enter' || e.key.toLowerCase() === 's') { e.preventDefault(); apply() }
    }}>
    <h2 id={id}>{target.links.size ? L('Edit text and links', 'ویرایش متن و پیوندها') : L('Edit text on canvas', 'ویرایش متن روی بوم')}</h2>
    <FieldPicker fields={target.fields} field={field} dirty={dirty} setKey={selected => {
      if (problem === 'link') setProblem(undefined)
      setKey(selected)
    }} L={L} />
    <label>{name(field, L)}
      <textarea ref={input} data-canvas-input={key} className="input" dir="auto" rows={3} value={value} maxLength={field.limit}
        aria-describedby={id + '-hint'} placeholder={field.fallback} onChange={e => {
          if (problem === 'length') setProblem(undefined)
          setChanges({ ...changes, [key]: e.currentTarget.value })
        }} />
    </label>
    <p className="bld-canvas-meta" id={id + '-hint'}>
      <bdi>{value.length} / {field.limit}</bdi> · {L('Ctrl + Enter to apply', 'اعمال با Ctrl + Enter')}
      {!value.trim() && field.fallback && <span> · {L('The other language supplies the placeholder.', 'متن راهنما از زبان دیگر است.')}</span>}
    </p>
    {link && <Destination sections={target.sections} value={links[key] ?? link.value} limit={link.limit} L={L}
      change={url => {
        if (problem === 'length' || problem === 'link') setProblem(undefined)
        setLinks({ ...links, [key]: url })
      }} />}
    {problem === 'link' && <p role="alert">{L('Correct the link before applying.', 'پیش از اعمال، پیوند را اصلاح کنید.')}</p>}
    {dirty.size > 1 && <p className="bld-canvas-meta" role="status">
      {dirty.size.toLocaleString(L('en-US', 'fa-IR'))} {L('fields will change together.', 'فیلد با هم تغییر می‌کنند.')}
    </p>}
    {problem === 'length' && <p role="alert">{L('The list or page is too large. Shorten your edits.', 'حجم فهرست یا صفحه زیاد است. متن را کوتاه‌تر کنید.')}</p>}
    {problem === 'stale' && <p role="alert">{L('The preview changed. Reopen this field before applying.', 'پیش‌نمایش تغییر کرده است. فیلد را دوباره باز کنید.')}</p>}
    <div className="bld-canvas-actions">
      <button type="button" className="btn btn-primary" disabled={!dirty.size || !!problem} data-canvas-apply="" onClick={apply}>{L('Apply', 'اعمال')}</button>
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
    if (next) {
      next.anchor.closest('.br-slides')?.dispatchEvent(new Event('bld-pause-edit'))
      setTarget(next)
    }
    else notice(L('Wait for the preview to sync or edit the block in settings.', 'منتظر همگام‌سازی پیش‌نمایش بمانید یا بلوک را از تنظیمات ویرایش کنید.'))
  }
  useImperativeHandle(ref, () => ({ open }))

  function commit(changes: Draft, links: Draft): Problem {
    if (!target || blocked || !target.anchor.isConnected || rootFor(target.ref.widgetId) !== target.root) return 'stale'
    const widget = getWidget(doc, target.ref)
    if (!widget || widget !== target.widget) return 'stale'
    if (widget.type === 'slides' || widget.type === 'filter-gallery' || Object.keys(links).length) {
      const visible = findTarget(doc, target.ref.widgetId, target.root, target.key)
      if (!visible || visible.anchor !== target.anchor ||
        Object.keys(links).some(key => !visible.links.has(key)) ||
        Object.keys(changes).some(key => !visible.fields.some(field => field.key === key))) return 'stale'
    }
    const result = canvasEdit(widget, target.fields, changes, links)
    if (!result.props) return result.error === 'length' || result.error === 'link' ? result.error : 'stale'
    const next = patchWidget(doc, target.ref, { props: result.props })
    if (JSON.stringify(next).length > BUILDER_DOC_LIMIT) return 'length'
    onChange(next, { kind: 'widget', ...target.ref })
    setTarget(undefined)
  }

  return <>
    {!blocked && selected && hasCanvasText(getWidget(doc, selected)) &&
      <button type="button" className="btn btn-ghost btn-sm" data-canvas-edit="" aria-haspopup="dialog"
        onClick={() => open(selected.widgetId)}>{L('Edit text', 'ویرایش متن')}</button>}
    {target && <CopyDialog target={target} L={L} commit={commit} cancel={() => setTarget(undefined)} />}
  </>
}
