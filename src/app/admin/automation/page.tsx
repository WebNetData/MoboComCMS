'use client'

import { tehranDay } from '@/shared/time/day'
import FlowLab from './FlowLab'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Action, ActionDef, Condition, Rule, TriggerDef } from '@/modules/automation/domain/automation'
import { subjectLabel } from '@/modules/automation/domain/automation'
import RecoveryList, { type Recovery } from './RecoveryList'

type Saved = Rule & { id: number; runCount: number; lastRunAt: string | null }
type Run = { id: number; ruleId: number; rule: string; subject: string; status: string; detail: string; at: string }
type Recipe = { id: string; name: string; description: string; rule: Omit<Rule, 'id'> }
type Data = { rules: Saved[]; runs: Run[]; recovery?: Recovery; triggers: TriggerDef[]; actions: ActionDef[]; ops: { id: string; label: string }[]; recipes: Recipe[] }
type Preview = { kind: string; found: number; sample: { subject: string; facts: Record<string, unknown> }[]; note: string }
type EditorRow<T> = { key: number; value: T }
type DraftRule = Omit<Rule, 'conditions' | 'actions'> & {
  conditions: EditorRow<Condition>[]
  actions: EditorRow<Action>[]
}
type NewRow = <T>(value: T) => EditorRow<T>

const fa = (n: number) => n.toLocaleString('fa-IR')
const dateFormat = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })
const when = (iso: string) => dateFormat.format(new Date(iso))
const STATUS: Record<string, string> = { DONE: 'انجام شد', PARTIAL: 'نیمه‌کاره', FAILED: 'ناموفق' }
const blank = (trigger: string): Rule => ({ name: '', description: '', enabled: false, trigger, wait: 0, conditions: [], logic: 'all', actions: [], cooldownHours: 0 })

function submittedRule(draft: DraftRule): Rule {
  return { ...draft, conditions: draft.conditions.map(row => row.value), actions: draft.actions.map(row => row.value) }
}

function offeredActions(actions: ActionDef[], trigger: TriggerDef | undefined, hasActions: boolean) {
  if (!trigger || (trigger.id === 'report.performance' && hasActions)) return []
  const performanceReport = trigger.id === 'report.performance'
  const hasUser = trigger.fields.some(field => field.key === 'user_name')
  return actions.filter(action => (action.id === 'telegram_performance') === performanceReport &&
    (!action.needs || action.needs.includes(trigger.subject)) && (!action.needsUser || hasUser))
}

async function call<T>(method: 'GET' | 'POST', body?: unknown, query = ''): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const response = await fetch(`/api/admin/automation${query}`, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined }).catch(() => null)
  const data = await response?.json().catch(() => null)
  if (!response) return { ok: false, error: 'ارتباط با سرور برقرار نشد' }
  return response.ok && data != null ? { ok: true, data: data as T } : { ok: false, error: String(data?.error || 'انجام نشد') }
}

/**
 * Automation: rules of the form "when this happens — if these hold — do these". Start from a ready-made rule
 * or build one in three steps; see what a rule would find right now before saving; every run is written down.
 */
export default function AutomationAdmin() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [draft, setDraft] = useState<DraftRule | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<{ ruleId: number; runs: Run[] } | null>(null)
  const nextRowKey = useRef(0)

  const load = useCallback(async () => {
    const result = await call<Data>('GET')
    if (result.ok) setData(result.data); else setError(result.error)
  }, [])
  useEffect(() => { void load() }, [load])

  if (error) return <div className="sa am" dir="rtl"><div role="alert" className="sa-notice is-error">{error}</div></div>
  if (!data) return <div className="sa am" dir="rtl"><div className="sa-skeleton" aria-busy="true" /></div>

  const triggerLabel = (id: string) => data.triggers.find((item) => item.id === id)?.label || id
  const actionLabel = (id: string) => data.actions.find((item) => item.id === id)?.label || id
  const set = (patch: Partial<DraftRule>) => { setDraft((current) => (current ? { ...current, ...patch } : current)); setPreview(null) }
  const newRow: NewRow = value => ({ key: ++nextRowKey.current, value })
  function edit(rule: Rule) {
    setDraft({ ...rule, conditions: rule.conditions.map(newRow), actions: rule.actions.map(newRow) })
    setPreview(null)
  }
  function closeDraft() {
    setDraft(null)
    setPreview(null)
  }
  const today = tehranDay()
  const runsToday = data.runs.filter((run) => tehranDay(new Date(run.at)) === today)

  async function save() {
    if (!draft) return
    setBusy(true)
    const result = await call<Saved>('POST', submittedRule(draft)).finally(() => setBusy(false))
    if (!result.ok) { setNotice({ tone: 'error', text: result.error }); return }
    setNotice({ tone: 'ok', text: !draft.enabled ? 'قانون در حالت خاموش ذخیره شد.' : draft.id ? 'قانون به‌روز شد.' : 'قانون فعال شد.' }); closeDraft(); void load()
  }
  async function tryIt() {
    if (!draft) return
    setBusy(true)
    const result = await call<Preview>('POST', { op: 'preview', rule: submittedRule(draft) }).finally(() => setBusy(false))
    if (result.ok) setPreview(result.data); else setNotice({ tone: 'error', text: result.error })
  }
  async function op(name: 'toggle' | 'delete', id: number) {
    if (name === 'delete' && !window.confirm('این قانون و گزارش اجراهایش حذف شود؟')) return
    const result = await call('POST', { op: name, id })
    setNotice(result.ok ? { tone: 'ok', text: name === 'delete' ? 'قانون حذف شد.' : 'وضعیت قانون عوض شد.' } : { tone: 'error', text: result.error })
    if (result.ok) void load()
  }
  async function openLog(ruleId: number) {
    if (log?.ruleId === ruleId) { setLog(null); return }
    const result = await call<{ runs: Run[] }>('GET', undefined, `?runs=${ruleId}`)
    if (result.ok) setLog({ ruleId, runs: result.data.runs })
  }

  return <div className="sa am" dir="rtl">
    <header className="sa-head"><div><h1>اتوماسیون</h1><p className="sa-hint">قانون‌هایی که خودشان کار می‌کنند: «وقتی این اتفاق افتاد — اگر این شرط‌ها برقرار بود — این کارها را بکن». هر دقیقه بررسی می‌شوند و هر اجرا ثبت می‌شود.</p></div>
      <div className="sa-head-actions"><button type="button" className="btn btn-primary" onClick={() => edit(blank(data.triggers[0].id))}>+ قانون تازه</button></div></header>
    {notice && <div role={notice.tone === 'error' ? 'alert' : 'status'} className={`sa-notice ${notice.tone === 'error' ? 'is-error' : 'is-ok'}`}>{notice.text}</div>}

    <div className="am-tiles">
      <div className="am-tile"><b className="num">{fa(data.rules.filter((rule) => rule.enabled).length)}</b><span>قانون فعال</span></div>
      <div className="am-tile"><b className="num">{fa(runsToday.length)}</b><span>اجرای امروز</span></div>
      <div className={`am-tile${runsToday.some((run) => run.status !== 'DONE') ? ' is-warn' : ''}`}><b className="num">{fa(runsToday.filter((run) => run.status !== 'DONE').length)}</b><span>اجرای ناقص امروز</span></div>
      <div className="am-tile"><b className="num">{fa(data.rules.reduce((sum, rule) => sum + rule.runCount, 0))}</b><span>کل اجراها</span></div>
    </div>

    <FlowLab triggers={data.triggers} rules={data.rules} actions={data.actions} />
    {data.recovery && <RecoveryList recovery={data.recovery} triggers={data.triggers} />}

    {draft && <RuleBuilder data={data} draft={draft} set={set} newRow={newRow} close={closeDraft} busy={busy} preview={preview} tryIt={tryIt} save={save} />}

    {!draft && <section className="am-section" aria-labelledby="am-recipes"><header><h2 id="am-recipes">قالب‌های آماده</h2><small>یکی را بزنید، اعداد و متن‌ها را به سلیقهٔ خودتان تغییر دهید و ذخیره کنید</small></header>
      <div className="am-recipes">{data.recipes.map((recipe) => <button key={recipe.id} type="button" className="am-recipe" onClick={() => { edit({ ...recipe.rule, enabled: false }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
        <span className="am-chip">{triggerLabel(recipe.rule.trigger)}</span><b>{recipe.name}</b><small>{recipe.description}</small>
      </button>)}</div></section>}

    <section className="am-section" aria-labelledby="am-rules"><header><h2 id="am-rules">قانون‌های شما</h2><small>{fa(data.rules.length)} قانون</small></header>
      {!data.rules.length ? <p className="am-empty">هنوز قانونی ندارید. از یکی از قالب‌های آماده شروع کنید یا «قانون تازه» را بزنید.</p>
        : <div className="am-rules">{data.rules.map((rule) => <article key={rule.id} className={`am-rule${rule.enabled ? '' : ' is-off'}`}>
          <div className="am-rule-head"><label className="am-switch" title={rule.enabled ? 'فعال' : 'خاموش'}><input type="checkbox" checked={rule.enabled} onChange={() => void op('toggle', rule.id)} aria-label={`فعال بودن «${rule.name}»`} /><i aria-hidden="true" /></label><div><h3>{rule.name}</h3><small>{rule.runCount ? `${fa(rule.runCount)} اجرا · آخرین: ${rule.lastRunAt ? when(rule.lastRunAt) : '—'}` : 'هنوز اجرا نشده'}</small></div></div>
          <p className="am-flow"><span className="am-chip">وقتی</span>{triggerLabel(rule.trigger)}{rule.conditions.length > 0 && <><span className="am-chip">اگر</span>{fa(rule.conditions.length)} شرط</>}<span className="am-chip">آنگاه</span>{rule.actions.map((action) => actionLabel(action.type)).join('، ')}</p>
          <div className="sa-row-actions"><button type="button" className="btn btn-ghost btn-sm" onClick={() => { edit(rule); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>ویرایش</button><button type="button" className="btn btn-ghost btn-sm" aria-expanded={log?.ruleId === rule.id} onClick={() => void openLog(rule.id)}>گزارش اجرا</button><button type="button" className="sa-link is-danger" onClick={() => void op('delete', rule.id)}>حذف</button></div>
          {log?.ruleId === rule.id && <RunList runs={log.runs} />}
        </article>)}</div>}
    </section>

    <section className="am-section" aria-labelledby="am-runs"><header><h2 id="am-runs">آخرین اجراها</h2></header>{data.runs.length ? <RunList runs={data.runs} withRule /> : <p className="am-empty">هنوز اجرایی ثبت نشده است.</p>}</section>
  </div>
}

function RuleBuilder({ data, draft, set, newRow, close, busy, preview, tryIt, save }: {
  data: Data; draft: DraftRule; set: (patch: Partial<DraftRule>) => void; newRow: NewRow
  close: () => void; busy: boolean; preview: Preview | null; tryIt: () => Promise<void>; save: () => Promise<void>
}) {
  const trigger = data.triggers.find(item => item.id === draft.trigger)
  const groups = [...new Set(data.triggers.map(item => item.group))]
  function pickTrigger(id: string) {
    const def = data.triggers.find(item => item.id === id)
    const actions = draft.actions.filter(({ value }) => {
      const action = data.actions.find(item => item.id === value.type)
      return action && (action.id === 'telegram_performance') === (id === 'report.performance') && (!action.needs || (def && action.needs.includes(def.subject)))
    })
    set({ trigger: id, wait: def?.wait?.default ?? 0, conditions: [], actions })
  }
  function updateCondition(key: number, patch: Partial<Condition>) {
    set({ conditions: draft.conditions.map(row => row.key === key ? { ...row, value: { ...row.value, ...patch } } : row) })
  }

  return <section className="sa-card am-builder" aria-label="سازندهٔ قانون">
      <header className="sa-card-head"><h2>{draft.id ? `ویرایش «${draft.name}»` : 'قانون تازه'}</h2><button type="button" className="btn btn-ghost btn-sm" onClick={close}>بستن</button></header>
      <div className="am-name">
        <label className="sa-field"><span>نام قانون</span><input className="input" value={draft.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder="مثلاً: یادآوری سبد رهاشده" /></label>
        <label className="sa-check"><input type="checkbox" checked={draft.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> فعال</label>
      </div>

      <div className="am-step"><span className="am-step-no">۱</span><div>
        <h3>وقتی…</h3>
        <select className="input" value={draft.trigger} onChange={(e) => pickTrigger(e.target.value)} aria-label="رویداد">{groups.map((group) => <optgroup key={group} label={group}>{data.triggers.filter((item) => item.group === group).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}</select>
        {trigger && <p className="sa-hint">{trigger.description}</p>}
        {trigger?.wait && <label className="sa-field am-wait"><span>{trigger.wait.label}</span><input className="input" type="number" dir="ltr" min={trigger.wait.min} max={trigger.wait.max} value={draft.wait} onChange={(e) => { const wait = e.currentTarget.valueAsNumber; if (Number.isFinite(wait)) set({ wait }) }} /></label>}
      </div></div>

      <div className="am-step"><span className="am-step-no">۲</span><div>
        <h3>اگر… <small>(اختیاری)</small></h3>
        {draft.conditions.length > 1 && <select className="input am-logic" value={draft.logic} onChange={(e) => set({ logic: e.target.value === 'any' ? 'any' : 'all' })} aria-label="منطق"><option value="all">همهٔ شرط‌ها برقرار باشد</option><option value="any">یکی از شرط‌ها برقرار باشد</option></select>}
        {draft.conditions.map(({ key, value }) => <ConditionRow key={key} condition={value} fields={trigger?.fields} ops={data.ops}
          update={patch => updateCondition(key, patch)} remove={() => set({ conditions: draft.conditions.filter(row => row.key !== key) })} />)}
        {trigger && draft.conditions.length < 8 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ conditions: [...draft.conditions, newRow<Condition>({ field: trigger.fields[0].key, op: 'eq', value: '' })] })}>+ شرط</button>}
        {!draft.conditions.length && <p className="sa-hint">بدون شرط، قانون برای هر بار این رویداد اجرا می‌شود.</p>}
      </div></div>

      <RuleActions trigger={trigger} definitions={data.actions} rows={draft.actions} update={actions => set({ actions })} newRow={newRow} />

      <div className="am-foot">
        <label className="sa-field am-cool"><span>برای یک مورد، دوباره اجرا شود پس از (ساعت)</span><input className="input" type="number" dir="ltr" min={0} value={draft.cooldownHours} onChange={(e) => set({ cooldownHours: Math.max(0, Number(e.target.value) || 0) })} /><small className="sa-hint">۰ یعنی برای هر رویداد یک بار؛ برای بررسی‌های زمان‌دار، برای هر مورد فقط یک بار.</small></label>
        <div className="sa-row-actions"><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void tryIt()}>امتحان (بدون اجرا)</button><button type="button" className="btn btn-primary" disabled={busy || !draft.name.trim() || !draft.actions.length} onClick={() => void save()}>{busy ? '…' : 'ذخیرهٔ قانون'}</button></div>
      </div>
      {preview && <RulePreview preview={preview} />}
    </section>
}

const OPTION_LABEL: Record<string, string> = { managers: 'مدیران', handlers: 'کارشناسان همان فرم', support: 'پشتیبان‌ها', least_loaded: 'کارمند با کمترین کار باز', OPEN: 'در انتظار کارشناس', IN_PROGRESS: 'در حال انجام', DONE: 'انجام شد', REJECTED: 'رد شد' }

function RulePreview({ preview }: { preview: Preview }) {
  return <div className="am-preview" role="status"><b>{preview.found ? `الان ${fa(preview.found)} مورد با این قانون جور است` : 'الان موردی با این قانون جور نیست'}</b>{preview.note && <small>{preview.note}</small>}
    {preview.sample.length > 0 && <ul>{preview.sample.map((item) => <li key={item.subject}><span className="am-chip" title={item.subject}>{subjectLabel(item.subject)}</span> {['user_name', 'form_title', 'product_name', 'plan', 'department'].map((key) => item.facts[key]).filter(Boolean).join(' · ')}</li>)}</ul>}</div>
}

function ConditionRow({ condition, fields, ops, update, remove }: {
  condition: Condition; fields?: TriggerDef['fields']; ops: Data['ops']; update: (patch: Partial<Condition>) => void; remove: () => void
}) {
  const options = fields?.find(item => item.key === condition.field)?.options
  return <div className="am-cond">
    <select className="input" value={condition.field} aria-label="ویژگی" onChange={e => update({ field: e.target.value })}>{fields?.map(field => <option key={field.key} value={field.key}>{field.label}</option>)}</select>
    <select className="input" value={condition.op} aria-label="مقایسه" onChange={e => update({ op: e.target.value as Condition['op'] })}>{ops.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
    {options ? <select className="input" value={condition.value} aria-label="مقدار" onChange={e => update({ value: e.target.value })}><option value="">—</option>{options.map(option => <option key={option}>{option}</option>)}</select>
      : <input className="input" value={condition.value} aria-label="مقدار" dir="auto" onChange={e => update({ value: e.target.value })} />}
    <button type="button" className="btn btn-ghost btn-sm" aria-label="حذف شرط" onClick={remove}>×</button>
  </div>
}

function RuleActions({ trigger, definitions, rows, update, newRow }: {
  trigger?: TriggerDef; definitions: ActionDef[]; rows: EditorRow<Action>[]; update: (rows: EditorRow<Action>[]) => void; newRow: NewRow
}) {
  const allowed = offeredActions(definitions, trigger, rows.length > 0)
  function updateAction(key: number, field: string, value: string) {
    update(rows.map(row => row.key === key ? { ...row, value: { ...row.value, params: { ...row.value.params, [field]: value } } } : row))
  }
  return <div className="am-step"><span className="am-step-no">۳</span><div>
    <h3>آنگاه…</h3>
    {trigger?.id === 'report.performance' && <p className="sa-hint">با فعال‌سازی، گزارش فقط به تلگرام خصوصی متصل به حساب مدیری که قانون را ذخیره می‌کند می‌رود. نتیجه را در تاریخچهٔ اجرا ببینید.</p>}
    {rows.map(({ key, value }) => <ActionRow key={key} action={value} definition={definitions.find(item => item.id === value.type)}
      update={(field, text) => updateAction(key, field, text)} remove={() => update(rows.filter(row => row.key !== key))} />)}
    {rows.length < 8 && allowed.length > 0 && <select className="input am-add" value="" aria-label="افزودن اقدام" onChange={e => { if (e.target.value) update([...rows, newRow<Action>({ type: e.target.value, params: {} })]) }}><option value="">+ افزودن اقدام…</option>{allowed.map(action => <option key={action.id} value={action.id}>{action.label}</option>)}</select>}
    {trigger && <p className="am-tags">در متن‌ها می‌توانید بنویسید: {[...trigger.fields.map(field => field.key), 'site'].map(key => <code key={key} dir="ltr">{`{${key}}`}</code>)}</p>}
  </div></div>
}

function ActionRow({ action, definition, update, remove }: {
  action: Action; definition?: ActionDef; update: (field: string, value: string) => void; remove: () => void
}) {
  return <div className="am-action">
    <header><b>{definition?.label || action.type}</b><button type="button" className="sa-link is-danger" onClick={remove}>حذف</button></header>
    <div className="am-params">{definition?.fields.map(field => <label key={field.key} className={`sa-field${field.key === 'text' ? ' is-wide' : ''}`}><span>{field.label}</span>
      {field.options ? <select className="input" value={action.params[field.key] || field.options[0]} onChange={e => update(field.key, e.target.value)}>{field.options.map(option => <option key={option} value={option}>{OPTION_LABEL[option] || option}</option>)}</select>
        : (field.key === 'text' || field.key === 'textEn') ? <textarea className="input" rows={3} dir="auto" value={action.params[field.key] || ''} onChange={e => update(field.key, e.target.value)} />
        : <input className="input" dir={['url', 'href', 'to', 'percent', 'days', 'secret'].includes(field.key) ? 'ltr' : 'auto'} value={action.params[field.key] || ''} onChange={e => update(field.key, e.target.value)} />}
    </label>)}</div>
  </div>
}

function RunList({ runs, withRule = false }: { runs: Run[]; withRule?: boolean }) {
  if (!runs.length) return <p className="am-empty">اجرایی ثبت نشده است.</p>
  return <ul className="am-runs">{runs.map((run) => <li key={run.id} className={`is-${run.status.toLowerCase()}`}>
    <span className="am-run-status">{STATUS[run.status] || run.status}</span>
    <span className="am-run-main">{withRule && <b>{run.rule}</b>}<span className="am-chip" title={run.subject}>{subjectLabel(run.subject)}</span><small>{run.detail}</small></span>
    <time>{when(run.at)}</time>
  </li>)}</ul>
}
