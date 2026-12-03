'use client'

import { useState, type FormEvent } from 'react'
import type { LinePrerequisiteView } from '@/modules/store/domain/line-prerequisite'
import s from './OrderLineDeliveryPanel.module.css'

export default function LinePrerequisiteEditor({ orderId, gate, onChanged }: {
  orderId: number
  gate: LinePrerequisiteView
  onChanged: () => void
}) {
  const [stepKey, setStepKey] = useState(gate.stepKey ?? '')
  const [dependency, setDependency] = useState(gate.dependsOn ? String(gate.dependsOn) : '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const step = gate.stepOptions.find(option => option.key === gate.stepKey)
  const line = gate.lineOptions.find(option => option.id === gate.dependsOn)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/store/orders/${orderId}/lines/${gate.lineId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save-prerequisite', version: gate.version, stepKey: stepKey || null, dependsOn: dependency ? Number(dependency) : null }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || 'پیش‌نیاز ذخیره نشد.')
      }
      setSaved(true)
      onChanged()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'ارتباط برقرار نشد.')
    } finally {
      setPending(false)
    }
  }

  return <div className={s.prerequisites}>
    {gate.blocked && <p className={s.immutable} role="status">{gate.blocked}</p>}
    {(gate.stepKey || gate.dependsOn) && <ul aria-label="پیش‌نیازهای تحویل">
      {gate.stepKey && <li>مرحلهٔ لازم · {step?.label ?? 'مرحلهٔ ثبت‌شده'}</li>}
      {gate.dependsOn && <li>تحویل لازم · {line?.label ?? 'ردیف پیش‌نیاز در دسترس نیست'}</li>}
    </ul>}
    {gate.editable && (gate.stepOptions.length > 0 || gate.lineOptions.length > 0 || gate.dependsOn || gate.stepKey) && <details>
      <summary>تنظیم پیش‌نیاز تحویل</summary>
      <form className={s.form} onSubmit={save} aria-busy={pending}>
        <label><span>مرحلهٔ لازم</span><select className="input" value={stepKey} onChange={event => setStepKey(event.target.value)} disabled={pending}>
          <option value="">بدون مرحلهٔ مشخص</option>
          {gate.stepOptions.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
          {gate.stepKey && !step && <option value={gate.stepKey}>مرحلهٔ ثبت‌شده در دسترس نیست</option>}
        </select></label>
        <label><span>ردیف لازم</span><select className="input" value={dependency} onChange={event => setDependency(event.target.value)} disabled={pending}>
          <option value="">بدون ردیف پیش‌نیاز</option>
          {gate.lineOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          {gate.dependsOn && !line && <option value={gate.dependsOn}>ردیف ثبت‌شده در دسترس نیست</option>}
        </select></label>
        <button type="submit" className="btn btn-secondary" disabled={pending || saved || stepKey === (gate.stepKey ?? '') && dependency === String(gate.dependsOn ?? '')}>ذخیرهٔ پیش‌نیاز</button>
        {error && <p className={s.feedback} role="alert">{error}</p>}
      </form>
    </details>}
  </div>
}
