'use client'

import { useRef, useState } from 'react'
import { readFeedQuery, type BuilderWidget } from '@/modules/site/domain/builder'
import { copyQuery, detachQuery, linkQuery, QUERY_LIMIT, resetQueryOverrides, resolveQuery, type NamedQuery } from '@/modules/site/domain/builder-queries'
import { styleName } from '@/modules/site/domain/builder-linked-styles'
import { Summary } from './FeedPresets'
import { acceptKit, loadKit, useKit } from './kit-panel'
import NamedQueryHistory from './NamedQueryHistory'
import QueryOverrideFields from './QueryOverrideFields'
import './named-feed-queries.css'

type Props = {
  widget: BuilderWidget
  onApply: (props: BuilderWidget['props']) => void
  L: (en: string, fa: string) => string
}

type Action = 'create' | 'update' | 'rename' | 'archive' | 'restore' | 'revert'
type FeedType = NamedQuery['type']

async function refreshQueries() {
  await loadKit(true)
  window.dispatchEvent(new Event('mc-builder-kit'))
}

function confirmImpact(action: Action, L: Props['L']) {
  switch (action) {
    case 'update': return window.confirm(L(
      'Replace the shared query with this block’s current settings? Linked blocks will receive the new defaults and keep their local overrides.',
      'تنظیمات فعلی این بلوک جایگزین تنظیمات مشترک شود؟ بلوک‌های متصل پیش‌فرض جدید را می‌گیرند و تغییرات محلی خود را حفظ می‌کنند.',
    ))
    case 'archive': return window.confirm(L(
      'Archive this query? Existing links keep using it. To link it to another block, restore it first.',
      'این تنظیمات بایگانی شود؟ اتصال‌های موجود برقرار می‌مانند. برای اتصال به بلوکی دیگر، ابتدا آن را بازگردانید.',
    ))
    case 'restore': return window.confirm(L(
      'Restore this query to the list so it can be linked to other blocks?',
      'این تنظیمات به فهرست بازگردد تا بتوان آن را به بلوک‌های دیگر متصل کرد؟',
    ))
    case 'revert': return window.confirm(L(
      'Restore the earlier query settings? The current name and each linked block’s local overrides are kept.',
      'تنظیمات نسخهٔ قبلی بازگردد؟ نام فعلی و تغییرات محلی هر بلوک متصل حفظ می‌شود.',
    ))
    default: return true
  }
}

type NameDraft = { id?: string; text: string } | null

function queryNameState(draft: NameDraft, selected: NamedQuery | undefined, active: NamedQuery[]) {
  const name = draft && draft.id === selected?.id ? draft.text : selected?.name ?? ''
  const label = styleName(name)
  const match = active.find(query => query.name.toLowerCase() === label.toLowerCase())
  const duplicate = !!match && match.id !== selected?.id
  const canRename = !!selected && !!label && label !== selected.name && !duplicate
  return { name, label, duplicate, canRename, canCreate: !!label && !match }
}

function QueryManager({ widget, type, selected, active, archived, atLimit, onSelect, L }: Pick<Props, 'widget' | 'L'> & {
  type: FeedType
  selected?: NamedQuery
  active: NamedQuery[]
  archived: NamedQuery[]
  atLimit: boolean
  onSelect: (id: string) => void
}) {
  const [nameDraft, setNameDraft] = useState<NameDraft>(null)
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState(false)
  const [message, setMessage] = useState<{ kind: 'status' | 'alert'; text: string } | null>(null)
  const saving = useRef(false)
  const { name, label, duplicate, canRename, canCreate } = queryNameState(nameDraft, selected, active)
  const locked = busy || review

  async function save(action: Action, query?: NamedQuery, revision?: number) {
    if (saving.current || locked || !confirmImpact(action, L)) return
    saving.current = true
    setBusy(true)
    setMessage(null)
    try {
      const writesValues = action === 'create' || action === 'update'
      const response = await fetch('/api/admin/builder/kit', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'query', action, type, id: query?.id, version: query?.version, revision,
          ...(action === 'create' || action === 'rename' ? { name: label } : {}),
          ...(writesValues ? { values: readFeedQuery(type, widget.props, true) } : {}),
        }),
      })
      if (response.status === 409) {
        setReview(true)
        await refreshQueries()
        setMessage({ kind: 'alert', text: L(
          'The query may have changed, the name may already be in use, or the library may be full. Review the refreshed list before retrying.',
          'ممکن است تنظیمات تغییر کرده، نام از قبل استفاده شده یا ظرفیت فهرست تکمیل شده باشد. پیش از تلاش دوباره، فهرست تازه را بررسی کنید.',
        ) })
        return
      }
      if (!response.ok) throw new Error('Named query write failed')
      const result = await response.json()
      if (!Array.isArray(result?.kit?.colors)) throw new Error('Cannot confirm named query write')
      acceptKit(result.kit)
      setNameDraft(null)
      if (action === 'create' && typeof result.query?.id === 'string') onSelect(result.query.id)
      setMessage({ kind: 'status', text: action === 'revert'
        ? L('Earlier settings restored.', 'تنظیمات نسخهٔ قبلی بازگردانده شد.')
        : L('Saved queries updated.', 'تنظیمات ذخیره‌شده به‌روز شد.') })
    } catch {
      setMessage({ kind: 'alert', text: L('Could not confirm the change. Review the saved settings and try again.', 'تغییر تأیید نشد. تنظیمات ذخیره‌شده را بررسی کنید و دوباره تلاش کنید.') })
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return <fieldset className="bld-query-manager">
    <legend>{L('Manage saved queries', 'مدیریت تنظیمات ذخیره‌شده')}</legend>
    <label className="bld-field">
      <span>{L('Query name', 'نام تنظیمات')}</span>
      <input className="input" type="text" dir="auto" data-query="name" maxLength={60}
        disabled={locked} value={name} onChange={event => setNameDraft({ id: selected?.id, text: event.currentTarget.value })} />
    </label>
    <div className="bld-query-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-query="create"
        disabled={locked || atLimit || !canCreate} onClick={() => void save('create')}>
        {L('Save current settings as new', 'ذخیرهٔ تنظیمات فعلی با نام جدید')}
      </button>
      {selected && <>
        <button type="button" className="btn btn-ghost btn-sm" data-query="rename"
          disabled={locked || !canRename} onClick={() => void save('rename', selected)}>
          {L('Rename', 'تغییر نام')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-query="update"
          disabled={locked} onClick={() => void save('update', selected)}>
          {L('Update from this block', 'به‌روزرسانی با تنظیمات این بلوک')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" data-query="archive"
          disabled={locked} onClick={() => void save('archive', selected)}>
          {L('Archive', 'بایگانی')}
        </button>
      </>}
      {review && <button type="button" className="btn btn-ghost btn-sm" data-query="review" disabled={busy}
        onClick={() => { setNameDraft(null); setReview(false); setMessage(null) }}>
        {L('Use latest version', 'استفاده از آخرین نسخه')}
      </button>}
    </div>
    {atLimit && <p className="muted">{L('The query library is full. You can update an existing query.', 'ظرفیت فهرست تکمیل شده است. می‌توانید یکی از تنظیمات موجود را به‌روز کنید.')}</p>}
    {duplicate && <p className="muted">
      {L('This name is already in use for this block type.', 'این نام برای همین نوع بلوک استفاده شده است.')}
    </p>}
    {selected && <NamedQueryHistory key={`${selected.id}:${selected.version}`} source={selected} disabled={locked}
      onRevert={revision => void save('revert', selected, revision)} L={L} />}
    {archived.length > 0 && <details className="bld-query-archive">
      <summary>{L('Archived queries', 'تنظیمات بایگانی‌شده')}</summary>
      <ul>{archived.map(query => <li key={query.id}>
        <bdi>{query.name}</bdi>
        <button type="button" className="btn btn-ghost btn-sm" data-query="restore" data-query-id={query.id}
          aria-label={L('Restore', 'بازگردانی') + ' ' + query.name} disabled={locked}
          onClick={() => void save('restore', query)}>
          {L('Restore', 'بازگردانی')}
        </button>
      </li>)}</ul>
    </details>}
    {busy && <p role="status">{L('Saving…', 'در حال ذخیره…')}</p>}
    {message && <p role={message.kind}>{message.text}</p>}
  </fieldset>
}

function LinkedQuery({ widget, linked, onApply, L }: Props & { linked?: NamedQuery }) {
  const overridden = !!widget.props.queryOverrides
  return <div className="bld-query-link">
    {linked ? <p>{L('Linked query', 'تنظیمات متصل')} · <bdi>{linked.name}</bdi>
      {linked.archived && <span className="muted"> · {L('Archived', 'بایگانی‌شده')}</span>}
    </p> : <p role="status">{L('Linked query is missing. This block uses its saved settings.', 'تنظیمات متصل پیدا نشد. این بلوک از تنظیمات ذخیره‌شدهٔ خودش استفاده می‌کند.')}</p>}
    {linked && overridden && <p className="muted">{L('Local edits take priority for this block.', 'ویرایش محلی در این بلوک اولویت دارد.')}</p>}
    {linked && overridden && <QueryOverrideFields widget={widget} query={linked} onApply={onApply} L={L} />}
    <div className="bld-query-actions">
      <button type="button" className="btn btn-ghost btn-sm" data-query="detach" onClick={() => onApply(detachQuery(widget, linked))}>
        {L('Detach and keep settings', 'قطع اتصال و حفظ تنظیمات')}
      </button>
      {linked && overridden && <button type="button" className="btn btn-ghost btn-sm" data-query="reset"
        onClick={() => onApply(resetQueryOverrides(widget, linked))}>
        {L('Reset local overrides', 'بازنشانی تغییرات محلی')}
      </button>}
    </div>
  </div>
}

function QueryPanel({ widget, type, onApply, L }: Props & { type: FeedType }) {
  const kit = useKit()
  const [selection, setSelection] = useState<string | null>(null)
  const queries = (kit?.queries ?? []).filter(query => query.type === type)
  const active = queries.filter(query => !query.archived)
  const linkedId = widget.props.queryId
  const linked = queries.find(query => query.id === linkedId)
  const selected = active.find(query => query.id === (selection ?? linkedId))
  const ready = !!kit && !kit.unavailable
  const label = type === 'posts'
    ? L('Saved post queries', 'تنظیمات ذخیره‌شدهٔ انتخاب مطالب')
    : L('Saved product queries', 'تنظیمات ذخیره‌شدهٔ انتخاب محصولات')

  return <details className="bld-style bld-named-feed-queries">
    <summary data-query="toggle">{label}</summary>
    <div className="bld-query-body">
      {!kit && <p role="status">{L('Loading saved queries…', 'در حال بارگیری تنظیمات ذخیره‌شده…')}</p>}
      {kit?.unavailable && <div>
        <p role="alert">{L('Could not load saved queries.', 'تنظیمات ذخیره‌شده بارگیری نشد.')}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void refreshQueries()}>
          {L('Retry', 'تلاش دوباره')}
        </button>
      </div>}
      {ready && <>
        {linkedId && <LinkedQuery widget={widget} linked={linked} onApply={onApply} L={L} />}
        {active.length > 0 ? <label className="bld-field">
          <span>{L('Choose a saved query', 'انتخاب تنظیمات ذخیره‌شده')}</span>
          <select className="select" dir="auto" data-query="select" value={selected?.id ?? ''}
            onChange={event => setSelection(event.currentTarget.value)}>
            <option value="">{L('Choose…', 'انتخاب…')}</option>
            {active.map(query => <option value={query.id} key={query.id}>{query.name}</option>)}
          </select>
        </label> : <p>{L('There are no active saved queries for this block type.', 'برای این نوع بلوک تنظیمات ذخیره‌شدهٔ فعالی وجود ندارد.')}</p>}
        {selected && <>
          <Summary preset={{ id: selected.id, type, title: selected.name, titleEn: '', props: selected.values }}
            source={selected.name} includeNavigation server={selected.values.paging === 'server'} L={L} />
          <div className="bld-query-actions">
            <button type="button" className="btn btn-primary btn-sm" data-query="link" disabled={linkedId === selected.id}
              onClick={() => onApply(linkQuery(widget, selected))}>{L('Link to this query', 'اتصال به این تنظیمات')}</button>
            <button type="button" className="btn btn-ghost btn-sm" data-query="copy" disabled={linkedId === selected.id}
              onClick={() => onApply(copyQuery(widget, selected))}>{L('Copy once', 'کپی یک‌باره')}</button>
          </div>
          <p className="muted">{L('Linked settings follow updates. A copy can be edited independently.',
            'تنظیمات متصل به‌روزرسانی‌ها را می‌گیرند. تنظیمات کپی‌شده را می‌توانید مستقل ویرایش کنید.')}</p>
        </>}
        {kit.canManage && <QueryManager widget={resolveQuery(widget, linked)} type={type} selected={selected} active={active}
          archived={queries.filter(query => query.archived)} atLimit={(kit.queries?.length ?? 0) >= QUERY_LIMIT}
          onSelect={setSelection} L={L} />}
      </>}
    </div>
  </details>
}

export default function NamedFeedQueries(props: Props) {
  const type = props.widget.type
  return type === 'posts' || type === 'products' ? <QueryPanel {...props} type={type} /> : null
}
