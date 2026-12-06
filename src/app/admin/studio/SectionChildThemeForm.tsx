import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Icon from '@/components/site/Icon'
import type { ThemeColors, ThemeManifest, ThemeSectionTarget } from '@/modules/site/config/types'
import { validateTheme } from '@/modules/site/config/validation'
import styles from './SectionChildThemeForm.module.css'

const colorFields = [
  ['background', 'زمینه'], ['surface', 'سطح'], ['accent', 'رنگ شاخص'],
  ['text', 'متن'], ['muted', 'متن فرعی'], ['border', 'حاشیه'],
] as const satisfies readonly [keyof ThemeColors, string][]
const hexColor = '#[0-9a-fA-F]{6}'
const packageId = '[a-z][a-z0-9]*(?:\\-[a-z0-9]+)*'

function colorOverrides(data: FormData, prefix: string): Partial<ThemeColors> {
  const overrides: Partial<ThemeColors> = {}
  for (const [key] of colorFields) {
    const color = data.get(`${prefix}-${key}`)
    if (typeof color === 'string' && color) overrides[key] = color
  }
  return overrides
}

function ColorOverrides({ prefix, title, colors }: { prefix: string; title: string; colors: ThemeColors }) {
  return <fieldset className={styles.palette}>
    <legend>{title}</legend>
    <div className={styles.fields}>
      {colorFields.map(([key, label]) => <label key={key} className="studio-field">
        <span>{label}</span>
        <input className="input" name={`${prefix}-${key}`} dir="ltr" aria-label={`${label} · ${title}`}
          pattern={hexColor} placeholder={colors[key]} maxLength={7} autoCapitalize="none" spellCheck={false} />
      </label>)}
    </div>
  </fieldset>
}

export default function SectionChildThemeForm({ target, parent, onCreated, onCancel, onPendingChange }: {
  target: ThemeSectionTarget
  parent: ThemeManifest
  onCreated: (theme: ThemeManifest) => void
  onCancel: () => void
  onPendingChange: (pending: boolean) => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  const helpId = useId()
  const errorId = useId()

  useEffect(() => () => active.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (active.current) return

    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const id = String(data.get('id') ?? '')
    if (!name) {
      setError('نام قالب فرزند را وارد کنید.')
      return
    }

    const colors = colorOverrides(data, 'dark')
    const lightColors = colorOverrides(data, 'light')
    const radius = data.get('radius')
    const overrides = {
      ...(radius === '' ? {} : { radius: Number(radius) }),
      ...(Object.keys(colors).length ? { colors } : {}),
      ...(Object.keys(lightColors).length ? { lightColors } : {}),
    }

    const request = new AbortController()
    active.current = request
    setError('')
    setPending(true)
    onPendingChange(true)
    let created: ThemeManifest | undefined
    try {
      const response = await fetch(`/api/admin/packages/${encodeURIComponent(parent.id)}/section-child`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target, parentId: parent.id, id, name, overrides }),
        signal: request.signal,
      })
      if (!response.ok) {
        const failure = await response.json().catch(() => null)
        if (!request.signal.aborted) setError(typeof failure?.error === 'string' ? failure.error : 'ساخت قالب انجام نشد. دوباره تلاش کنید.')
        return
      }
      const result = await response.json().catch(() => null)
      if (request.signal.aborted) return
      if (result?.target !== target || !validateTheme(result?.theme) || result.theme.id !== id) {
        setError('ساخت قالب تأیید نشد. فهرست قالب‌ها را بررسی کنید.')
      } else {
        created = result.theme
      }
    } catch {
      if (!request.signal.aborted) setError('ارتباط با سرور برقرار نشد. دوباره تلاش کنید.')
    } finally {
      if (!request.signal.aborted) {
        active.current = null
        setPending(false)
        onPendingChange(false)
      }
    }
    if (created && !request.signal.aborted) onCreated(created)
  }

  return <form className={styles.form} dir="rtl" aria-label="ساخت قالب فرزند بخش"
    aria-describedby={error ? `${helpId} ${errorId}` : helpId} onSubmit={submit}>
    <p className={styles.parent}><Icon name="palette" size={17} /> قالب پایه <bdi>{parent.name}</bdi></p>
    <p className={styles.help} id={helpId}>پس از ساخت، برای فعال کردن قالب «انتشار تغییرات» را بزنید.</p>
    <fieldset className={styles.controls} disabled={pending}>
      <div className={styles.fields}>
        <label className="studio-field">
          <span>نام قالب فرزند</span>
          <input required name="name" className="input" maxLength={80} />
        </label>
        <label className="studio-field">
          <span>شناسهٔ لاتین</span>
          <input required name="id" className="input" dir="ltr" minLength={2} maxLength={50} pattern={packageId}
            placeholder="journal-local" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </label>
      </div>
      <details className={styles.overrides} onInvalid={event => { event.currentTarget.open = true }}>
        <summary>رنگ‌ها و گردی گوشه‌ها</summary>
        <div className={styles.details}>
          <p className={styles.help}>فیلدهای خالی از قالب پایه به ارث می‌رسند. رنگ را به صورت کد شش‌رقمی مانند <bdi dir="ltr">#1258A8</bdi> وارد کنید.</p>
          <label className={`studio-field ${styles.radius}`}>
            <span>گردی گوشه‌ها</span>
            <input name="radius" className="input" dir="ltr" type="number" min={0} max={32} step={1} placeholder={String(parent.radius)} />
          </label>
          <ColorOverrides title="حالت روشن" prefix="light" colors={parent.lightColors ?? parent.colors} />
          <ColorOverrides title="حالت تیره" prefix="dark" colors={parent.colors} />
        </div>
      </details>
      <div className={styles.actions}>
        <button className="btn btn-primary btn-sm" type="submit">{pending ? 'در حال ساخت قالب…' : 'ایجاد قالب فرزند'}</button>
        <button className="btn btn-ghost btn-sm" type="button" onClick={onCancel}>انصراف</button>
      </div>
    </fieldset>
    {error && <p className={styles.error} id={errorId} role="alert">{error}</p>}
  </form>
}
