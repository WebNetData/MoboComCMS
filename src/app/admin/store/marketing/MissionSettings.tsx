'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { missionIds, missionPointLimit, missionSlots, type MissionInput, type MissionSettings as Settings } from '@/modules/store/domain/club-missions'

const api = '/api/admin/store/marketing'
const slotTitle = {
  'daily-visit': 'حضور روزانه',
  'weekly-visit': 'حضور هفتگی',
  'daily-review': 'نقد کالای روزانه',
  'weekly-review': 'نقد کالای هفتگی',
  'daily-journal-comment': 'دیدگاه روزانهٔ مجله',
  'weekly-journal-comment': 'دیدگاه هفتگی مجله',
}
const defaultRule = (id: MissionInput['id']): MissionInput => ({
  id, enabled: false, title: slotTitle[id], target: id === 'weekly-visit' ? 3 : 1, points: 10,
})
const present = (settings: Settings): MissionInput[] => missionIds.map(id => settings.rules.find(rule => rule.id === id) ?? defaultRule(id))

export default function MissionSettings() {
  const [settings, setSettings] = useState<Settings>()
  const [rules, setRules] = useState<MissionInput[]>([])
  const [message, setMessage] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    fetch(api + '?view=missions', { cache: 'no-store', signal: controller.signal }).then(response => {
      if (response.status === 403) return null
      if (!response.ok) throw Error('Mission settings unavailable')
      return response.json() as Promise<Settings>
    }).then(data => {
      if (controller.signal.aborted) return
      setSettings(data ?? undefined)
      if (data) setRules(present(data))
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [attempt])

  const patch = (id: MissionInput['id'], change: Partial<MissionInput>) => {
    setRules(rows => rows.map(row => row.id === id ? { ...row, ...change } : row))
  }
  const numericValue = (input: HTMLInputElement) => Number.isSafeInteger(input.valueAsNumber) ? input.valueAsNumber : 0

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings || busy || loading) return
    setBusy(true)
    setMessage('')
    try {
      const edited = rules.filter(rule => {
        const initial = defaultRule(rule.id)
        return rule.enabled || rule.title !== initial.title || rule.target !== initial.target || rule.points !== initial.points
      })
      const response = await fetch(api, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: 'mission-settings', version: settings.version, rules: edited }),
      })
      if (!response.ok) {
        const error = await response.json().catch(() => null)
        setMessage(error?.error || 'مأموریت‌ها ذخیره نشدند.')
        return
      }
      const result: Settings = await response.json()
      setSettings(result)
      setRules(present(result))
      setMessage('مأموریت‌های باشگاه ذخیره شدند.')
    } catch {
      setMessage('پاسخ ثبت مشخص نیست. برای بررسی، تنظیمات را دوباره بخوانید.')
    } finally {
      setBusy(false)
    }
  }

  const refresh = () => {
    setMessage('')
    setLoadError(false)
    setLoading(true)
    setAttempt(value => value + 1)
  }
  if (!settings) return loadError ? <p role="alert">مأموریت‌ها بارگذاری نشدند. <button type="button" className="btn btn-ghost btn-sm" onClick={refresh}>تلاش دوباره</button></p> : null

  return <form className="sa-card sa-form" onSubmit={save}>
    <header className="sa-card-head"><h2>مأموریت‌های باشگاه</h2></header>
    <p className="sa-hint">هفته از شنبه به وقت تهران شروع می‌شود. دریافت هدیهٔ روزانه به‌عنوان حضور ثبت می‌شود. نقد کالا و دیدگاه مجله پس از تأیید برای محتوای عمومی شمرده می‌شوند. هر مقاله در یک دوره یک‌بار حساب می‌شود.</p>
    <p className="sa-hint">با تغییر هدف یا امتیاز، فعالیت‌های بعد از ذخیره شمرده می‌شوند. پاداش ثبت‌شدهٔ این دوره دوباره پرداخت نمی‌شود.</p>
    {rules.map(rule => <fieldset className="sa-fieldset" key={rule.id} disabled={busy || loading}>
      <legend>{slotTitle[rule.id]}</legend>
      <label className="sa-check"><input type="checkbox" checked={rule.enabled} onChange={event => patch(rule.id, { enabled: event.target.checked })} /> <span>فعال</span></label>
      <label className="sa-field"><span>عنوان مأموریت</span><input className="input" required maxLength={80} value={rule.title} onChange={event => patch(rule.id, { title: event.target.value })} /></label>
      <div className="sa-cols">
        <label className="sa-field"><span>تعداد فعالیت لازم</span><input className="input num" type="number" required min={1} max={missionSlots[rule.id].maxTarget} value={rule.target || ''} onChange={event => patch(rule.id, { target: numericValue(event.currentTarget) })} /></label>
        <label className="sa-field"><span>امتیاز پاداش</span><input className="input num" type="number" required min={1} max={missionPointLimit} value={rule.points || ''} onChange={event => patch(rule.id, { points: numericValue(event.currentTarget) })} /></label>
      </div>
    </fieldset>)}
    <div className="sa-cols">
      <button type="submit" className="btn btn-primary" disabled={busy || loading || loadError}>{busy ? 'در حال ذخیره…' : 'ذخیرهٔ مأموریت‌ها'}</button>
      <button type="button" className="btn btn-ghost" disabled={busy || loading} onClick={refresh}>بازخوانی تنظیمات</button>
    </div>
    {loadError && <p role="alert">بازخوانی تنظیمات ناموفق بود.</p>}
    {message && <p role="status">{message}</p>}
  </form>
}
