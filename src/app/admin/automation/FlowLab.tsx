'use client'

import { useState } from 'react'
import { conditionsHold, type Rule, type TriggerDef, type ActionDef } from '@/modules/automation/domain/automation'
import s from '@/components/Growth.module.css'

type Props = { triggers: TriggerDef[]; rules: (Rule & { id: number })[]; actions: ActionDef[] }

export default function FlowLab({ triggers, rules, actions }: Props) {
  const [selection, setSelection] = useState('')
  const [facts, setFacts] = useState<Record<string, string>>({})
  const trigger =
    triggers.find((item) => item.id === selection) ??
    triggers.find((item) => rules.some((rule) => rule.trigger === item.id)) ??
    triggers[0]
  if (!trigger) return null
  const candidates = rules.filter((rule) => rule.trigger === trigger.id)
  const fields = trigger.fields.filter((field) =>
    candidates.some((rule) => rule.conditions.some((cond) => cond.field === field.key)),
  )
  const matches = candidates.map((rule) => {
    const missing = rule.conditions.some((condition) => !facts[condition.field]?.trim())
    return {
      rule,
      status: !rule.enabled
        ? 'خاموش'
        : missing
          ? 'ورودی ناقص'
          : conditionsHold(rule.conditions, rule.logic, facts, rule.trigger)
            ? 'مطابق'
            : 'نامطابق',
    }
  })
  const active = matches.filter((row) => row.status === 'مطابق')
  const actionsByType = new Map<string, number>()
  for (const { rule } of active)
    for (const { type } of rule.actions) actionsByType.set(type, (actionsByType.get(type) ?? 0) + 1)
  const title = (type: string) => actions.find((action) => action.id === type)?.label ?? type
  return (
    <details className={s.desk} data-hue="iris">
      <summary>موبوکام فلو · شبیه‌سازی هم‌زمان قوانین</summary>
      <p>
        فقط شرط‌ها را با دادهٔ ساختگی مقایسه کنید. زمان‌بندی، سابقهٔ اجرا و مجوز گیرنده در اجرای واقعی بررسی
        می‌شوند. اینجا هیچ اقدامی انجام نمی‌شود.
      </p>
      <div className={s.tools}>
        <label>
          رویداد
          <select
            value={trigger.id}
            onChange={(event) => {
              setSelection(event.target.value)
              setFacts({})
            }}
          >
            {triggers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {fields.map((field) => {
          const bind = {
            value: facts[field.key] ?? '',
            onChange: (e: { target: { value: string } }) => setFacts({ ...facts, [field.key]: e.target.value }),
          }
          return (
            <label key={field.key}>
              {field.label}
              {field.type === 'choice' ? (
                <select {...bind}>
                  <option value="">انتخاب کنید</option>
                  {field.options?.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              ) : (
                <input
                  {...bind}
                  autoComplete="off"
                  maxLength={180}
                  type={field.type === 'number' ? 'number' : 'text'}
                />
              )}
            </label>
          )
        })}
        {!!fields.length && (
          <button type="button" onClick={() => setFacts({})}>
            پاک کردن نمونه
          </button>
        )}
      </div>
      <div aria-live="polite">
        <strong>
          {active.length.toLocaleString('fa-IR')} قانون مطابق از {candidates.length.toLocaleString('fa-IR')} قانون
          این رویداد
        </strong>
        {[...actionsByType]
          .filter(([, count]) => count > 1)
          .map(([key, count]) => (
            <p key={key}>
              احتمال هم‌پوشانی در «{title(key)}» · {count.toLocaleString('fa-IR')} اقدام از یک نوع. مقصدها را قبل
              از فعال‌سازی بررسی کنید.
            </p>
          ))}
      </div>
      {matches.map(({ rule, status }) => (
        <div key={rule.id} className={s.row}>
          <div>
            <strong>{rule.name}</strong>
            <small>{rule.actions.map((action) => title(action.type)).join('، ')}</small>
          </div>
          <b>{status}</b>
        </div>
      ))}
    </details>
  )
}
