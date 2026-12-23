'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useI18n } from '@/i18n/LocaleProvider'
import {
  cloudIncidentAreas, cloudIncidentAreaLabels, cloudIncidentStatuses, incidentStatuses,
  incidentStatusLabels, type CloudIncidentArea,
} from '@/modules/support/domain/incidents'

type IncidentStatus = typeof cloudIncidentStatuses[number]
type Draft = {
  panelId: number | null
  cloudArea: CloudIncidentArea | null
  status: IncidentStatus
  titleFa: string
  titleEn: string
  messageFa: string
  messageEn: string
}
type Incident = Draft & { id: number }
type Panel = { id: number; name: string }

const empty: Draft = {
  panelId: null, cloudArea: null, status: 'INVESTIGATING',
  titleFa: '', titleEn: '', messageFa: '', messageEn: '',
}

export default function IncidentEditor({ scope }: { scope: 'cloud' | 'subscriptions' }) {
  const { locale } = useI18n()
  const fa = locale === 'fa'
  const language = fa ? 0 : 1
  const cloud = scope === 'cloud'
  const endpoint = cloud ? '/api/admin/hosting/incidents' : '/api/admin/incidents'
  const initialDraft: Draft = cloud ? { ...empty, cloudArea: 'GENERAL' } : empty
  const [feed, setFeed] = useState<{ incidents: Incident[]; panels: Panel[] } | null>(null)
  const [form, setForm] = useState(initialDraft)
  const [id, setId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const statuses = form.cloudArea ? cloudIncidentStatuses : incidentStatuses

  const load = useCallback(async () => {
    try {
      const response = await fetch(endpoint, { cache: 'no-store' })
      if (!response.ok) throw Error()
      setFeed(await response.json())
      return true
    } catch {
      setMessage(fa ? 'دریافت اطلاعات ممکن نشد.' : 'Could not load incidents.')
      return false
    }
  }, [endpoint, fa])

  useEffect(() => { void load() }, [load])

  function reset() {
    setId(null)
    setForm(initialDraft)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(endpoint, {
        method: id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, id }),
      })
      if (!response.ok) throw Error((await response.json()).error || (fa ? 'ذخیره انجام نشد.' : 'Save failed.'))
      reset()
      if (await load()) setMessage(fa ? 'اعلان ذخیره شد.' : 'Incident saved.')
    } catch (error) {
      if (error instanceof Error) setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }

  return <div>
    <h1 className="h2 mb-3">{cloud
      ? (fa ? 'اطلاعیه‌های عمومی ابر' : 'Public Cloud notices')
      : (fa ? 'وضعیت و اختلال سرویس' : 'Service incidents')}</h1>
    {!feed && <button type="button" className="btn btn-ghost" onClick={() => void load()}>
      {fa ? 'دریافت اطلاعات' : 'Load incidents'}
    </button>}
    {feed && <form className="card mb-4" onSubmit={save}>
      <h2 className="font-bold mb-3">{id ? (fa ? 'ویرایش اعلان' : 'Edit incident') : (fa ? 'اعلان جدید' : 'New incident')}</h2>
      <fieldset disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
        {cloud && <label className="label mb-3">
          {fa ? 'سرویس ابر' : 'Cloud service'}
          <select className="input mt-2" disabled={id !== null} value={form.cloudArea ?? ''} onChange={event => {
            const cloudArea = cloudIncidentAreas.find(area => area === event.currentTarget.value)
            if (cloudArea) setForm({ ...form, cloudArea })
          }}>
            {cloudIncidentAreas.map(area => <option value={area} key={area}>{cloudIncidentAreaLabels[area][language]}</option>)}
          </select>
        </label>}
        {form.cloudArea && <p className="muted mb-3">
          {fa ? 'عنوان و توضیحات این اعلان برای همهٔ بازدیدکنندگان ابر قابل مشاهده است.' : 'All Cloud visitors can see this incident title and message.'}
        </p>}
        <div className="grid-2">
          {!form.cloudArea && <label className="label">
            {fa ? 'سرویس هدف' : 'Affected service'}
            <select className="input mt-2" value={form.panelId ?? ''} onChange={event => {
              setForm({ ...form, panelId: event.currentTarget.value ? Number(event.currentTarget.value) : null })
            }}>
              <option value="">{fa ? 'همهٔ اشتراک‌ها' : 'All subscriptions'}</option>
              {feed.panels.map(panel => <option key={panel.id} value={panel.id}>{panel.name}</option>)}
            </select>
          </label>}
          <label className="label">
            {fa ? 'وضعیت' : 'Status'}
            <select className="input mt-2" value={form.status} onChange={event => {
              const status = statuses.find(value => value === event.currentTarget.value)
              if (status) setForm({ ...form, status })
            }}>
              {statuses.map(status => <option key={status} value={status}>{incidentStatusLabels[status][language]}</option>)}
            </select>
          </label>
        </div>
        {(['Fa', 'En'] as const).map(lang => <div key={lang} className="mt-4" dir={lang === 'Fa' ? 'rtl' : 'ltr'}>
          <label className="label">
            {lang === 'Fa' ? 'عنوان فارسی' : 'English title'}
            <input required maxLength={160} className="input mt-2" value={form[`title${lang}`]} onChange={event => {
              setForm({ ...form, [`title${lang}`]: event.currentTarget.value })
            }} />
          </label>
          <label className="label mt-3">
            {lang === 'Fa' ? 'توضیحات فارسی' : 'English details'}
            <textarea required maxLength={3000} rows={4} className="input mt-2" value={form[`message${lang}`]} onChange={event => {
              setForm({ ...form, [`message${lang}`]: event.currentTarget.value })
            }} />
          </label>
        </div>)}
        <div className="flex gap-2 mt-4">
          <button type="submit" className="btn btn-primary">
            {busy ? (fa ? 'ذخیره…' : 'Saving…') : (fa ? 'ذخیرهٔ اعلان' : 'Save incident')}
          </button>
          {id && <button type="button" className="btn btn-ghost" onClick={reset}>{fa ? 'انصراف' : 'Cancel'}</button>}
        </div>
      </fieldset>
    </form>}
    {message && <p className="mb-4" role="status">{message}</p>}
    {feed && <div className="space-y-3">
      {feed.incidents.map(({ id: incidentId, ...incident }) => <article className="card" key={incidentId}>
        <span className="badge badge-gray">{incidentStatusLabels[incident.status]?.[language] ?? incident.status}</span>
        <h2 className="font-bold mt-2">{fa ? incident.titleFa : incident.titleEn}</h2>
        <p className="muted mt-2">{incident.cloudArea ? cloudIncidentAreaLabels[incident.cloudArea][language]
          : feed.panels.find(panel => panel.id === incident.panelId)?.name ?? (fa ? 'همهٔ اشتراک‌ها' : 'All subscriptions')}</p>
        <p className="guide-copy">{fa ? incident.messageFa : incident.messageEn}</p>
        <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => {
          setId(incidentId)
          setForm(incident)
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}>{fa ? 'ویرایش و تغییر وضعیت' : 'Edit and update status'}</button>
      </article>)}
    </div>}
  </div>
}
