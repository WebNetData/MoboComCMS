'use client'

import { useMemo, useState } from 'react'
import JalaliDateInput from '@/components/date/JalaliDateInput'
import PopupDialog, { PopupBody } from '@/components/site/popups/PopupDialog'
import { EMPTY_PRESENTATION, POPUP_CAMPAIGNS, isCampaignDesign, type PopupPresentation, type CampaignDesign } from '@/modules/popups/domain/campaigns'
import CampaignGallery from './CampaignGallery'
import CustomDesignFields from './CustomDesignFields'
import PopupTriggerFields from './PopupTriggerFields'
import { DEFAULT_CUSTOM_STYLE, customPopupStyle } from '@/modules/popups/domain/custom'
import { POPUP_CLICK_ANCHOR_PATTERN, type PopupTrigger } from '@/modules/popups/domain/triggers'
import { POPUP_AUDIENCES, POPUP_DESIGNS, POPUP_EFFECTS, POPUP_KINDS, POPUP_POSITIONS, POPUP_REPEATS, POPUP_STATUS_LABEL, frequencyLabel } from '@/modules/popups/domain/popups'
import { SITE_GROUP_FAMILIES, type SiteGroup } from '@/modules/account/domain/site-groups'
import { ImageField } from '../ads/shared'
import { Notice, Pager, fa, send, useJson } from '../store/shared'
import './popups.css'

type Draft = {
  id?: number; title: string; body: string; kind: string; design: string; effect: string; position: string; image: string; templateId?: string
  actionLabel: string; actionUrl: string; closeLabel: string; mustConfirm: boolean; status: string; startsAt: string; endsAt: string
  audience: string; groupIds: string[]; sections: string[]; repeatHours: number; maxViews: number; delaySeconds: number; pages: string; priority: number
  presentation?: PopupPresentation
  trigger?: PopupTrigger
}
type Row = Draft & { id: number; startsAt: string | null; endsAt: string | null; guestViews: number; memberViews: number; people: number; clicks: number; timing: string }
type Data = { popups: Row[]; groups: SiteGroup[]; sections: { id: string; label: string }[]; templates?: { id: string; name: string }[]; page: number; pages: number; total: number }

const EMPTY: Draft = { title: '', body: '', kind: 'NOTICE', design: 'seal', effect: 'rise', position: 'center', image: '', actionLabel: '', actionUrl: '', closeLabel: '', mustConfirm: false, status: 'DRAFT', startsAt: '', endsAt: '', audience: 'ALL', groupIds: [], sections: [], repeatHours: 24, maxViews: 0, delaySeconds: 2, pages: '', priority: 0 }
const TONE: Record<string, string> = { ACTIVE: 'is-ok', PAUSED: 'is-info', DRAFT: '' }
const TIMING: Record<string, string> = { DRAFT: 'پیش‌نویس', PAUSED: 'متوقف', SCHEDULED: 'زمان‌بندی‌شده', LIVE: 'در بازهٔ نمایش', ENDED: 'پایان‌یافته' }

function Choice({ legend, options, value, onChange }: { legend: string; options: readonly { id: string; label: string; hint?: string }[]; value: string; onChange: (id: string) => void }) {
  return <fieldset className="pm-choice"><legend>{legend}</legend><div>{options.map((option) => <label key={option.id} className={value === option.id ? 'is-on' : ''} title={option.hint}><input type="radio" name={legend} checked={value === option.id} onChange={() => onChange(option.id)} /><span>{option.label}</span></label>)}</div></fieldset>
}

function Chips<T extends string | number>({ legend, options, value, onChange }: { legend: string; options: { id: T; label: string }[]; value: T[]; onChange: (next: T[]) => void }) {
  return <fieldset className="pm-choice"><legend>{legend}</legend><div>{options.map((option) => <label key={String(option.id)} className={value.includes(option.id) ? 'is-on' : ''}><input type="checkbox" checked={value.includes(option.id)} onChange={(event) => onChange(event.target.checked ? [...value, option.id] : value.filter((id) => id !== option.id))} /><span>{option.label}</span></label>)}</div></fieldset>
}

export default function PopupsPage() {
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ q: '', timing: '', audience: '', sort: '', page: '1' })
  const { data, error, loading, reload } = useJson<Data>(`/api/admin/popups?${new URLSearchParams(filters)}`)
  const filter = (patch: Partial<typeof filters>) => setFilters(current => ({ ...current, page: '1', ...patch }))
  const [draft, setDraft] = useState<Draft | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [replay, setReplay] = useState(0)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [triggerInvalid, setTriggerInvalid] = useState(false)
  const startDraft = (value: Draft) => {
    setNotice(null)
    setTriggerInvalid(false)
    setDraft(value)
    setReplay(replay => replay + 1)
  }
  const chooseCampaign = (id: CampaignDesign) => {
    const preset = POPUP_CAMPAIGNS.find(item => item.id === id)!
    startDraft({ ...EMPTY, title: preset.title, body: preset.body, kind: 'OFFER', design: preset.id, effect: preset.effect, actionLabel: preset.actionLabel, actionUrl: preset.actionUrl, closeLabel: 'فعلاً نه', presentation: { ...preset.presentation } })
  }
  const createCustom = () => startDraft({ ...EMPTY, design: 'custom', closeLabel: 'متوجه شدم', presentation: { ...EMPTY_PRESENTATION, custom: { ...DEFAULT_CUSTOM_STYLE } } })
  const duplicate = (row: Row) => { edit(row); setDraft(current => current ? { ...current, id: undefined, status: 'DRAFT', startsAt: '', endsAt: '' } : current); setNotice({ tone: 'ok', text: 'یک نسخهٔ قابل ویرایش آماده شد؛ تا زمان ذخیره و انتشار نمایش داده نمی‌شود.' }) }

  const audienceName = useMemo(() => (row: Row) => {
    if (row.audience === 'GROUPS') return (data?.groups || []).filter((group) => row.groupIds.includes(group.key)).map((group) => group.label).join('، ') || 'گروه حذف‌شده'
    if (row.audience === 'SECTION_MANAGERS') return `مدیران ${(data?.sections || []).filter((section) => row.sections.includes(section.id)).map((section) => section.label).join('، ')}`
    return POPUP_AUDIENCES.find((item) => item.id === row.audience)?.label || row.audience
  }, [data])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => (current ? { ...current, [key]: value } : current))
  const fix = (next: Partial<Draft>) => { setDraft((current) => (current ? { ...current, ...next } : current)); setReplay((value) => value + 1) }

  async function run(body: Record<string, unknown>, done: string) {
    setBusy(true)
    const result = await send('/api/admin/popups', 'POST', body)
    setBusy(false)
    setNotice(result.ok ? { tone: 'ok', text: done } : { tone: 'error', text: result.error })
    if (result.ok) void reload()
    return result.ok
  }
  async function save(status?: string) {
    if (!draft) return
    const trigger = draft.trigger ?? { kind: 'page' }
    if (trigger.kind === 'click' && !POPUP_CLICK_ANCHOR_PATTERN.test(trigger.anchor.trim())) {
      setTriggerInvalid(true)
      setNotice({ tone: 'error', text: 'برای نمایش پس از کلیک، نشانی معتبر دکمه یا لینک را در بخش زمان شروع نمایش وارد کنید.' })
      return
    }
    if (trigger.kind === 'scroll' && (!Number.isInteger(trigger.percent) || trigger.percent < 5 || trigger.percent > 95)) {
      setTriggerInvalid(true)
      setNotice({ tone: 'error', text: 'درصد پیمایش باید یک عدد صحیح از ۵ تا ۹۵ باشد.' })
      return
    }
    setTriggerInvalid(false)
    const value = trigger.kind === 'click' ? { ...trigger, anchor: trigger.anchor.trim() } : trigger
    if (await run({ op: 'save', popup: { ...draft, trigger: value, status: status || draft.status } }, 'پاپ‌آپ ذخیره شد.')) setDraft(null)
  }
  const edit = (row: Row) => { startDraft({ ...row, startsAt: row.startsAt || '', endsAt: row.endsAt || '' }); window.scrollTo({ top: 0 }) }
  const remove = (row: Row) => { if (window.confirm(`پاپ‌آپ «${row.title}» حذف شود؟ آمار آن هم پاک می‌شود.`)) void run({ op: 'delete', id: row.id }, 'پاپ‌آپ حذف شد.') }
  const restart = (row: Row) => { if (window.confirm(`«${row.title}» دوباره به همه نشان داده شود؟ شمارش نمایش از صفر شروع می‌شود.`)) void run({ op: 'restart', id: row.id }, 'شمارش از نو شروع شد.') }

  const custom = draft && !POPUP_REPEATS.some((item) => item.hours === draft.repeatHours)
  const showing = draft && (draft.repeatHours > 0)

  return <div className="sa pm" dir="rtl">
    <header className="sa-head">
      <div><h1>پاپ‌آپ اطلاعیه</h1><p className="sa-hint">اطلاعیه، خبر یا هشدار مهم را برای گروهی که می‌خواهید و با تعداد نمایش دلخواه نشان دهید.</p></div>
      {!draft && <div className="sa-head-actions"><button type="button" className="btn btn-primary" onClick={createCustom}>طراحی دلخواه</button><button type="button" className="btn btn-ghost" onClick={() => startDraft({ ...EMPTY })}>پاپ‌آپ تازه</button></div>}
    </header>
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
    {!draft && <CampaignGallery onChoose={chooseCampaign} />}

    {draft && <div className="pm-editor">
      <div className="pm-form">
        <section className="sa-card" aria-label="متن">
          <header className="sa-card-head"><h2>{draft.id ? 'ویرایش پاپ‌آپ' : 'پاپ‌آپ تازه'}</h2></header>
          <label className="sa-field"><span>عنوان *</span><input className="input" value={draft.title} maxLength={120} onChange={(event) => set('title', event.target.value)} /></label>
          <label className="sa-field"><span>متن</span><textarea className="input" rows={4} value={draft.body} maxLength={1200} onChange={(event) => set('body', event.target.value)} /></label>
          <div className="pm-row">
            <label className="sa-field"><span>متن دکمه</span><input className="input" value={draft.actionLabel} maxLength={40} placeholder="مثلاً مشاهدهٔ جزئیات" onChange={(event) => set('actionLabel', event.target.value)} /></label>
            <label className="sa-field"><span>نشانی دکمه</span><input className="input" dir="ltr" value={draft.actionUrl} placeholder="/products یا https://…" onChange={(event) => set('actionUrl', event.target.value)} /></label>
          </div>
          <label className="sa-field"><span>متن دکمهٔ بستن (اختیاری)</span><input className="input" value={draft.closeLabel} maxLength={40} placeholder="بعداً" onChange={(event) => set('closeLabel', event.target.value)} /></label>
          <label className="sa-check"><input type="checkbox" checked={draft.mustConfirm} onChange={(event) => set('mustConfirm', event.target.checked)} />کاربر باید دکمه را بزند؛ با کلیک بیرون پنجره بسته نشود</label>
        </section>

        <section className="sa-card" aria-label="ظاهر">
          <header className="sa-card-head"><h2>ظاهر و افکت</h2></header>
          <Choice legend="نوع پیام" options={POPUP_KINDS} value={draft.kind} onChange={(kind) => fix({ kind })} />
          <Choice legend="طرح" options={POPUP_DESIGNS} value={draft.design} onChange={(design) => fix({ design })} />
          {draft.design === 'custom' && <CustomDesignFields value={customPopupStyle(draft.presentation?.custom)} onChange={custom => set('presentation', { ...EMPTY_PRESENTATION, ...draft.presentation, custom })} />}
          {(draft.design === 'custom' || isCampaignDesign(draft.design)) && <>
            <div className="pm-row">{([{ key: 'badge', label: 'برچسب بالای عنوان', max: 80 }, { key: 'highlight', label: 'عبارت یا عدد برجسته', max: 24 }, { key: 'highlightLabel', label: 'توضیح عدد برجسته', max: 40 }, { key: 'detail', label: 'مزیت یا شرایط کوتاه', max: 180 }, { key: 'code', label: 'کد پیشنهاد (اختیاری)', max: 40 }, { key: 'footnote', label: 'توضیح زیر دکمه (اختیاری)', max: 180 }] as const).map(field => <label key={field.key} className="sa-field"><span>{field.label}</span><input className="input" dir={field.key === 'code' ? 'auto' : undefined} maxLength={field.max} value={draft.presentation?.[field.key] ?? ''} onChange={event => set('presentation', { ...EMPTY_PRESENTATION, ...draft.presentation, [field.key]: event.target.value })} /></label>)}</div>
            <ImageField label="تصویر اختصاصی (اختیاری)" value={draft.image} onChange={image => fix({ image })} />
            <p className="sa-hint">{draft.design === 'custom' ? 'عکس خودتان را انتخاب کنید؛ بدون عکس، نشان نوع پیام نمایش داده می‌شود. متن و دکمه‌ها را در بخش متن وارد کنید؛ بخش‌های اختیاری خالی نمایش داده نمی‌شوند.' : 'بدون تصویر، طرح گرافیکی آماده نمایش داده می‌شود. عبارت برجسته مثلاً «تا ۷۸٪» است؛ صحت پیشنهاد و اعتبار کد را پیش از انتشار بررسی کنید.'}</p>
          </>}
          {(draft.design === 'cover' || draft.design === 'split') && <ImageField label="تصویر *" value={draft.image} onChange={(image) => fix({ image })} />}
          {draft.design === 'builder' && <label className="field"><span>قالب صفحه‌ساز *</span><select className="select" value={draft.templateId || ''} onChange={(event) => fix({ templateId: event.target.value })}><option value="">انتخاب کنید…</option>{(data?.templates || []).map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select><small className="muted">{(data?.templates || []).length ? 'هر طراحی‌ای را که در صفحه‌ساز «به‌عنوان قالب ذخیره» کرده‌اید می‌توانید داخل پنجره نشان دهید؛ عنوان پنجره فقط برای دسترس‌پذیری خوانده می‌شود.' : 'هنوز قالبی ذخیره نشده است؛ در صفحه‌ساز یک بخش یا صفحه را «به‌عنوان قالب ذخیره» کنید.'}</small></label>}
          <Choice legend="افکت ورود" options={POPUP_EFFECTS} value={draft.effect} onChange={(effect) => fix({ effect })} />
          <Choice legend="محل نمایش" options={POPUP_POSITIONS} value={draft.position} onChange={(position) => fix({ position })} />
        </section>

        <section className="sa-card" aria-label="مخاطب">
          <header className="sa-card-head"><h2>چه کسانی ببینند</h2></header>
          <Choice legend="مخاطب" options={POPUP_AUDIENCES} value={draft.audience} onChange={(audience) => set('audience', audience)} />
          {draft.audience === 'GROUPS' && SITE_GROUP_FAMILIES.map((family) => {
            const groups = (data?.groups || []).filter((group) => group.family === family.id)
            return groups.length > 0 && <Chips key={family.id} legend={family.label} options={groups.map((group) => ({ id: group.key, label: `${group.label} (${fa(group.count)})` }))} value={draft.groupIds} onChange={(groupIds) => set('groupIds', groupIds)} />
          })}
          {draft.audience === 'GROUPS' && draft.groupIds.length > 1 && <p className="sa-hint">هر کسی که دست‌کم در یکی از این گروه‌ها باشد پاپ‌آپ را می‌بیند.</p>}
          {draft.audience === 'SECTION_MANAGERS' && <Chips legend="بخش‌ها" options={data?.sections || []} value={draft.sections} onChange={(sections) => set('sections', sections)} />}
          <label className="sa-field"><span>فقط در این صفحه‌ها (هر نشانی در یک خط؛ خالی یعنی همهٔ سایت)</span><textarea className="input" dir="ltr" rows={2} value={draft.pages} placeholder={'/\n/products'} onChange={(event) => set('pages', event.target.value)} /></label>
        </section>

        <section className="sa-card" aria-label="تکرار">
          <header className="sa-card-head"><h2>تعداد و زمان نمایش</h2></header>
          <fieldset className="pm-choice"><legend>برای هر کاربر</legend><div>
            {POPUP_REPEATS.map((item) => <label key={item.hours} className={draft.repeatHours === item.hours ? 'is-on' : ''}><input type="radio" checked={draft.repeatHours === item.hours} onChange={() => set('repeatHours', item.hours)} /><span>{item.label}</span></label>)}
            <label className={custom ? 'is-on' : ''}><input type="radio" checked={Boolean(custom)} onChange={() => set('repeatHours', 12)} /><span>سفارشی</span></label>
          </div></fieldset>
          <div className="pm-row">
            {custom && <label className="sa-field"><span>هر چند ساعت</span><input className="input" type="number" dir="ltr" min={1} max={8760} value={draft.repeatHours} onChange={(event) => set('repeatHours', Number(event.target.value) || 1)} /></label>}
            {showing && <label className="sa-field"><span>حداکثر تعداد نمایش به هر کاربر (۰ یعنی بدون سقف)</span><input className="input" type="number" dir="ltr" min={0} value={draft.maxViews} onChange={(event) => set('maxViews', Number(event.target.value) || 0)} /></label>}
            <label className="sa-field"><span>اولویت (عدد بزرگ‌تر زودتر نمایش داده می‌شود)</span><input className="input" type="number" dir="ltr" min={0} max={1000} value={draft.priority} onChange={(event) => set('priority', Number(event.target.value) || 0)} /></label>
          </div>
          <PopupTriggerFields trigger={draft.trigger} delay={draft.delaySeconds} invalid={triggerInvalid}
            onTrigger={(trigger) => { setTriggerInvalid(false); set('trigger', trigger) }}
            onDelay={(delay) => set('delaySeconds', delay)} />
          <div className="pm-row">
            <label className="sa-field"><span>شروع (اختیاری)</span><JalaliDateInput withTime className="input" value={draft.startsAt} onChange={(startsAt) => set('startsAt', startsAt)} /></label>
            <label className="sa-field"><span>پایان (اختیاری)</span><JalaliDateInput withTime className="input" value={draft.endsAt} onChange={(endsAt) => set('endsAt', endsAt)} /></label>
          </div>
          <p className="sa-hint">{frequencyLabel(draft)}</p>
        </section>

        <div className="pm-save">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save('ACTIVE')}>ذخیره و انتشار</button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void save(draft.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT')}>{draft.status === 'ACTIVE' ? 'ذخیره' : 'ذخیرهٔ پیش‌نویس'}</button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDraft(null)}>انصراف</button>
        </div>
      </div>

      <aside className="pm-preview" aria-label="پیش‌نمایش">
        <div className="pm-preview-head"><h2>پیش‌نمایش</h2><div><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreviewOpen(true)}>نمایش در اندازهٔ واقعی</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setReplay((value) => value + 1)}>پخش دوبارهٔ افکت</button></div></div>
        <div className="pm-stage">
          <div key={replay} className={`spp spp-inline is-${draft.kind.toLowerCase()} look-${draft.design} at-center fx-${draft.effect}`} data-open="">
            <PopupBody popup={{ ...draft, title: draft.title || 'عنوان اطلاعیه', body: draft.body || 'متن اطلاعیه اینجا نمایش داده می‌شود.' }} onAction={event => event?.preventDefault()} />
          </div>
        </div>
      </aside>
      {previewOpen && <PopupDialog popup={{ ...draft, title: draft.title || 'عنوان اطلاعیه' }} onClose={() => setPreviewOpen(false)} onAction={event => event?.preventDefault()} />}
    </div>}

    {!draft && <section className="sa-card" aria-label="فهرست پاپ‌آپ‌ها">
      <form className="sa-toolbar" role="search" aria-label="فیلترهای پاپ‌آپ" onSubmit={(event) => { event.preventDefault(); filter({ q: search.trim() }) }}>
        <label className="sa-field"><span>عنوان پاپ‌آپ</span><input type="search" className="input" maxLength={120} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <button type="submit" className="btn btn-primary">جست‌وجو</button>
        <label className="sa-field"><span>وضعیت نمایش</span><select className="select" value={filters.timing} onChange={(event) => filter({ timing: event.target.value })}><option value="">همه</option>{Object.entries(TIMING).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="sa-field"><span>مخاطب پاپ‌آپ</span><select className="select" value={filters.audience} onChange={(event) => filter({ audience: event.target.value })}><option value="">همهٔ تنظیمات مخاطب</option>{POPUP_AUDIENCES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="sa-field"><span>ترتیب پاپ‌آپ‌ها</span><select className="select" value={filters.sort} onChange={(event) => filter({ sort: event.target.value })}><option value="">آخرین تغییر</option><option value="priority">اولویت نمایش</option></select></label>
        {data && <small className="sa-sub" role="status">{fa(data.total)} پاپ‌آپ</small>}
      </form>
      {loading && !data && <p className="sa-sub" role="status">در حال دریافت پاپ‌آپ‌ها…</p>}
      {data && !data.popups.length && <div className="pm-empty"><p className="sa-hint">پاپ‌آپی با این فیلترها پیدا نشد.</p></div>}
      {data && data.popups.length > 0 && <div className="sa-table-wrap"><table className="sa-table">
        <thead><tr><th>عنوان</th><th>مخاطب</th><th>تکرار</th><th>وضعیت</th><th>نمایش</th><th>افراد</th><th>کلیک</th><th><span className="sr-only">عملیات</span></th></tr></thead>
        <tbody>{data.popups.map((row) => <tr key={row.id}>
          <td><b>{row.title}</b></td>
          <td>{audienceName(row)}</td>
          <td>{frequencyLabel(row)}</td>
          <td><span className={`sa-state ${TONE[row.status] || ''}`}>{TIMING[row.timing] || POPUP_STATUS_LABEL[row.status] || row.status}</span></td>
          <td className="num">{fa(row.memberViews + row.guestViews)}</td>
          <td className="num">{fa(row.people)}</td>
          <td className="num">{fa(row.clicks)}</td>
          <td><div className="pm-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => edit(row)}>ویرایش</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => duplicate(row)}>ساخت نمونهٔ مشابه</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run({ op: 'status', id: row.id, status: row.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' }, row.status === 'ACTIVE' ? 'پاپ‌آپ متوقف شد.' : 'پاپ‌آپ فعال شد.')}>{row.status === 'ACTIVE' ? 'توقف' : 'فعال‌سازی'}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => restart(row)}>نمایش دوباره به همه</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove(row)}>حذف</button>
          </div></td>
        </tr>)}</tbody>
      </table></div>}
      {data && <Pager page={data.page} pages={data.pages} onPage={(page) => filter({ page: String(page) })} />}
    </section>}
  </div>
}
